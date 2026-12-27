import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
    generateTables,
    generateTableSection,
    GeneratorValidationError,
    GeneratorLimitError,
    MAX_GENERATION_DEPTH,
    MAX_TABLE_EVALUATIONS
} from "../src/common/generatorEngine.ts";

function entry(from, to, text, additionalRolls) {
    return {roll: {from, to}, ...(text !== undefined ? {text} : {}), ...(additionalRolls ? {additionalRolls} : {})};
}

function table(id, type, dice, entries, description = id) {
    return {id, type, dice, entries, description};
}

function group(id, additionalRolls, description = id + " {index}") {
    return {id, type: "GROUP", description, additionalRolls};
}

function generator(...tables) {
    return {schemaVersion: 1, id: "test", name: "Test", tables};
}

/** Provides exactly the listed random values, in order. */
function sequence(...values) {
    let index = 0;
    return {
        random: () => {
            assert.ok(index < values.length, "Unexpected extra die roll.");
            return values[index++];
        },
        assertUsed: () => assert.equal(index, values.length, "Not all expected dice were rolled.")
    };
}

test("generates MAIN tables in file order; skips unreferenced SUB and GROUP tables", () => {
    const data = generator(
        table("sub", "SUB", "D6", [entry(1, 6, "Hidden")]),
        table("first", "MAIN", "D6", [entry(1, 3, "Low"), entry(4, 6, "High")]),
        group("unused", [{tableId: "sub", count: 1}]),
        table("second", "MAIN", "D6", [entry(1, 3, "Low"), entry(4, 6, "High")])
    );
    const rolls = sequence(0, 0.99);
    const result = generateTables(data, rolls);
    assert.deepEqual(result.sections, [
        {tableId: "first", type: "MAIN", title: "first", detail: ["Low"]},
        {tableId: "second", type: "MAIN", title: "second", detail: ["High"]}
    ]);
    assert.equal(result.warnings.filter(item => item.code === "UNREACHABLE_TABLE").length, 2);
    rolls.assertUsed();
});

test("executes multiple and nested references after text, in order, preserving label overrides", () => {
    const noLabel = table("plain", "SUB", "D6", [entry(1, 6, "Plain")]);
    delete noLabel.description;
    const data = generator(
        table("main", "MAIN", "D6", [entry(1, 6, "Root", [
            {tableId: "sub", count: 1, showDescription: true},
            {tableId: "plain", count: 1, showDescription: true}
        ])]),
        table("sub", "SUB", "D6", [entry(1, 6, "Child", [
            {tableId: "nested", count: 1},
            {tableId: "nested", count: 1, showDescription: false}
        ])], "Label"),
        table("nested", "SUB", "D6", [entry(1, 6, "Nested")], "Inner"),
        noLabel
    );
    const rolls = sequence(0, 0, 0, 0, 0);
    assert.deepEqual(generateTables(data, rolls).sections[0].detail, ["Root", "Label: Child", "Inner: Nested", "Nested", "Plain"]);
    rolls.assertUsed();
});

test("rolls a count expression once; each repetition selects an independent result", () => {
    const data = generator(
        table("main", "MAIN", "D6", [entry(1, 6, undefined, [{tableId: "sub", count: "D3+1"}])]),
        table("sub", "SUB", "D66", [entry(11, 36, "Low"), entry(41, 66, "High")])
    );
    const rolls = sequence(0, 0, 0, 0.99, 0.99, 0);
    assert.deepEqual(generateTables(data, rolls).sections[0].detail, ["Low", "High"]);
    rolls.assertUsed();
});

test("skips fixed zero and random zero without evaluating the target", () => {
    const data = generator(
        table("main", "MAIN", "D6", [entry(1, 6, "Root", [
            {tableId: "sub", count: 0}, {tableId: "sub", count: "D6-1"}
        ])]),
        table("sub", "SUB", "D6", [entry(1, 6, "Not rolled")])
    );
    const rolls = sequence(0, 0);
    assert.deepEqual(generateTables(data, rolls).sections[0].detail, ["Root"]);
    rolls.assertUsed();
});

test("creates separate GROUP sections, replaces every index token and resets indexing per reference", () => {
    const data = generator(
        table("main", "MAIN", "D6", [entry(1, 6, "Root", [
            {tableId: "group", count: 2}, {tableId: "group", count: 1}
        ])]),
        group("group", [{tableId: "sub", count: 1}], "Room {index} / {index}"),
        table("sub", "SUB", "D6", [entry(1, 3, "A"), entry(4, 6, "B")])
    );
    const rolls = sequence(0, 0, 0.99, 0);
    assert.deepEqual(generateTables(data, rolls).sections, [
        {tableId: "main", type: "MAIN", title: "main", detail: ["Root"]},
        {tableId: "group", type: "GROUP", title: "Room 1 / 1", detail: ["A"], groupIndex: 1, showDescription: false, parentSectionIndex: 0},
        {tableId: "group", type: "GROUP", title: "Room 2 / 2", detail: ["B"], groupIndex: 2, showDescription: false, parentSectionIndex: 0},
        {tableId: "group", type: "GROUP", title: "Room 1 / 1", detail: ["A"], groupIndex: 1, showDescription: false, parentSectionIndex: 0}
    ]);
    rolls.assertUsed();
});

test("supports nested GROUPs and keeps parent section metadata and inherited labels", () => {
    const data = generator(
        table("main", "MAIN", "D6", [entry(1, 6, "Root", [{tableId: "outer", count: 2, showDescription: true}])]),
        group("outer", [{tableId: "inner", count: 1}, {tableId: "sub", count: 1, showDescription: false}]),
        group("inner", [{tableId: "sub", count: 1}]),
        table("sub", "SUB", "D6", [entry(1, 6, "Text")], "Label")
    );
    const result = generateTables(data, {random: () => 0});
    assert.deepEqual(result.sections.map(section => [section.title, section.parentSectionIndex, section.detail]), [
        ["main", undefined, ["Root"]],
        ["outer 1", 0, ["Text"]],
        ["inner 1", 1, ["Label: Text"]],
        ["outer 2", 0, ["Text"]],
        ["inner 1", 3, ["Label: Text"]]
    ]);
});

test("a referenced MAIN is evaluated inline, but also runs automatically in file order", () => {
    const data = generator(
        table("one", "MAIN", "D6", [entry(1, 6, "First", [{tableId: "two", count: 1, showDescription: true}])]),
        table("two", "MAIN", "D6", [entry(1, 3, "Low"), entry(4, 6, "High")])
    );
    const rolls = sequence(0, 0, 0.99);
    assert.deepEqual(generateTables(data, rolls).sections.map(section => section.detail), [["First", "two: Low"], ["High"]]);
    rolls.assertUsed();
});

test("allows a recursive branch that terminates, with a warning", () => {
    const data = generator(table("main", "MAIN", "D6", [
        entry(1, 3, undefined, [{tableId: "main", count: 2}]), entry(4, 6, "Done")
    ]));
    const rolls = sequence(0, 0.99, 0.99);
    const result = generateTables(data, rolls);
    assert.deepEqual(result.sections[0].detail, ["Done", "Done"]);
    assert.equal(result.warnings[0].code, "RECURSIVE_REFERENCE");
    rolls.assertUsed();
});

test("stops non-terminating recursion at the depth limit", () => {
    const data = generator(table("main", "MAIN", "D6", [
        entry(1, 6, undefined, [{tableId: "main", count: 1}])
    ]));
    const rolls = sequence(0, 0, 0);
    assert.throws(() => generateTables(data, {...rolls, maxDepth: 3}), error =>
        error instanceof GeneratorLimitError && error.limit === "depth");
    rolls.assertUsed();
});

test("rejects huge fixed or random counts before executing their repetitions", () => {
    for (const count of [Number.MAX_SAFE_INTEGER, "D6+1000000"]) {
        const data = generator(table("main", "MAIN", "D6", [entry(1, 6, "Root", [{tableId: "sub", count}])]),
            table("sub", "SUB", "D6", [entry(1, 6, "Child")]));
        const rolls = typeof count === "number" ? sequence(0) : sequence(0, 0);
        assert.throws(() => generateTables(data, {...rolls, maxEvaluations: 5}), error =>
            error instanceof GeneratorLimitError && error.limit === "evaluations");
        rolls.assertUsed();
    }
});

test("counts MAIN, GROUP and inline table invocations against the total budget", () => {
    const data = generator(table("main", "MAIN", "D6", [entry(1, 6, "Root", [{tableId: "group", count: 2}])]),
        group("group", [{tableId: "sub", count: 1}]),
        table("sub", "SUB", "D6", [entry(1, 6, "Child")]));
    assert.equal(generateTables(data, {random: () => 0, maxEvaluations: 5}).sections.length, 3);
    assert.throws(() => generateTables(data, {random: () => 0, maxEvaluations: 4}), error =>
        error instanceof GeneratorLimitError && error.limit === "evaluations");
});

test("validates the entire generator before consuming randomness", () => {
    const data = generator(table("main", "MAIN", "D6", [entry(1, 5, "Gap")]));
    assert.throws(() => generateTables(data, {random: () => assert.fail("Invalid data must not roll.")}), error =>
        error instanceof GeneratorValidationError && error.validation.errors[0].code === "MISSING_RESULTS");
});

test("rerolls a single MAIN and its dependencies without running other MAINs", () => {
    const data = generator(
        table("first", "MAIN", "D6", [entry(1, 6, "Other")]),
        table("second", "MAIN", "D6", [entry(1, 6, "Selected", [{tableId: "group", count: 1}])]),
        group("group", [{tableId: "sub", count: 1}]),
        table("sub", "SUB", "D6", [entry(1, 6, "Child")])
    );
    const rolls = sequence(0, 0);
    assert.deepEqual(generateTableSection(data, "second", rolls).sections.map(section => section.title), ["second", "group 1"]);
    rolls.assertUsed();
});

test("rerolls an independent GROUP using its original index and inherited label setting", () => {
    const data = generator(
        table("main", "MAIN", "D6", [entry(1, 6, "Root", [{tableId: "group", count: 2, showDescription: true}])]),
        group("group", [{tableId: "sub", count: 1}]),
        table("sub", "SUB", "D6", [entry(1, 6, "Child")], "Label")
    );
    const original = generateTables(data, {random: () => 0}).sections[2];
    const rolls = sequence(0);
    const result = generateTableSection(data, original.tableId, {
        ...rolls, groupIndex: original.groupIndex, showDescription: original.showDescription
    });
    assert.deepEqual(result.sections, [{
        tableId: "group", type: "GROUP", title: "group 2", detail: ["Label: Child"], groupIndex: 2, showDescription: true
    }]);
    rolls.assertUsed();
    assert.throws(() => generateTableSection(data, "sub"), /cannot create an independent section/);
    assert.throws(() => generateTableSection(data, "missing"), /Unknown table/);
    assert.throws(() => generateTableSection(data, "group", {groupIndex: 0}), /groupIndex/);
});

test("rejects invalid limits and prevents callers from disabling safety caps", () => {
    const data = generator(table("main", "MAIN", "D6", [entry(1, 6, "Root")]));
    for (const options of [{maxDepth: 0}, {maxDepth: MAX_GENERATION_DEPTH + 1}, {maxEvaluations: 1.5}, {maxEvaluations: MAX_TABLE_EVALUATIONS + 1}]) {
        assert.throws(() => generateTables(data, options), /must be an integer/);
    }
});

test("runs the documented example without mutating input or sharing output between runs", () => {
    const data = JSON.parse(readFileSync(new URL("../external/examples/generator.example.json", import.meta.url), "utf8"));
    const original = JSON.stringify(data);
    const first = generateTables(data, {random: () => 0});
    const second = generateTables(data, {random: () => 0});
    assert.deepEqual(first, second);
    assert.deepEqual(first.sections.map(section => [section.title, section.detail]), [
        ["Size of the outpost", ["Small"]], ["Room 1", ["Storage room"]]
    ]);
    first.sections[0].detail.push("Changed");
    assert.deepEqual(second.sections[0].detail, ["Small"]);
    assert.equal(JSON.stringify(data), original);
});
