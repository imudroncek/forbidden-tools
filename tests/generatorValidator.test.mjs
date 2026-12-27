import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validateGenerator } from "../src/common/generatorValidator.ts";

function entry(from, to, additionalRolls) {
    return {roll: {from, to}, text: "Result", ...(additionalRolls ? {additionalRolls} : {})};
}

function table(id, type = "MAIN", dice = "D6", entries = [entry(1, 6)]) {
    return {id, type, dice, description: id, entries};
}

function group(id, additionalRolls) {
    return {id, type: "GROUP", description: id, additionalRolls};
}

function generator(...tables) {
    return {schemaVersion: 1, id: "test", name: "Test", tables};
}

function issues(result, code) {
    return [...result.errors, ...result.warnings].filter(issue => issue.code === code);
}

test("validates the documented example with only its intentional recursion warning", () => {
    const example = JSON.parse(readFileSync(new URL("../external/examples/generator.example.json", import.meta.url), "utf8"));
    const result = validateGenerator(example);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings.map(issue => issue.code), ["RECURSIVE_REFERENCE"]);
    assert.match(result.warnings[0].message, /room-feature → room-feature/);
});

test("accepts unsorted ranges without modifying input data", () => {
    const data = generator(table("main", "MAIN", "D6", [entry(4, 6), entry(1, 3)]));
    const original = JSON.stringify(data);
    assert.deepEqual(validateGenerator(data), {errors: [], warnings: []});
    assert.equal(JSON.stringify(data), original);
});

test("reports missing early, internal and late results", () => {
    const result = validateGenerator(generator(table("main", "MAIN", "D6", [entry(2, 2), entry(4, 5)])));
    assert.equal(issues(result, "MISSING_RESULTS").length, 3);
    assert.deepEqual(issues(result, "MISSING_RESULTS").map(issue => issue.path), Array(3).fill("/tables/0/entries"));
});

test("reports overlapping and nested ranges without inventing gaps", () => {
    const result = validateGenerator(generator(table("main", "MAIN", "D6", [entry(1, 6), entry(2, 3), entry(4, 5)])));
    assert.equal(issues(result, "OVERLAPPING_RESULTS").length, 2);
    assert.equal(issues(result, "MISSING_RESULTS").length, 0);
});

test("rejects reversed, out-of-bounds, unsafe and impossible D66 endpoints", () => {
    const result = validateGenerator(generator(table("main", "MAIN", "D66", [
        entry(21, 11), entry(1, 6), entry(17, 26), entry(11, Number.MAX_SAFE_INTEGER + 1), entry(11.5, 16)
    ])));
    assert.equal(issues(result, "INVALID_RANGE").length, 5);
    assert.equal(issues(result, "INVALID_RANGE")[2].path, "/tables/0/entries/2/roll");
});

test("recognizes adjacency across D66 gaps, including modified dice", () => {
    for (const [dice, ranges] of [
        ["D66", [entry(11, 16), entry(21, 66)]],
        ["D66+2", [entry(13, 18), entry(23, 68)]],
        ["D66-20", [entry(-9, -4), entry(1, 46)]]
    ]) {
        assert.deepEqual(validateGenerator(generator(table("main", "MAIN", dice, ranges))).errors, []);
    }
});

test("reports missing and overlapping actual D66 outcomes", () => {
    const missing = validateGenerator(generator(table("main", "MAIN", "D66", [entry(11, 16), entry(22, 66)])));
    assert.match(issues(missing, "MISSING_RESULTS")[0].message, /21\.$/);
    const overlap = validateGenerator(generator(table("main", "MAIN", "D66", [entry(11, 21), entry(16, 66)])));
    assert.match(issues(overlap, "OVERLAPPING_RESULTS")[0].message, /16–21/);
});

test("handles extremely large continuous ranges without enumeration", () => {
    const max = Number.MAX_SAFE_INTEGER;
    const result = validateGenerator(generator(table("main", "MAIN", `D${max}`, [entry(1, max - 1), entry(max, max)])));
    assert.deepEqual(result.errors, []);
    const missing = validateGenerator(generator(table("main", "MAIN", `D${max}`, [entry(1, max - 1)])));
    assert.match(issues(missing, "MISSING_RESULTS")[0].message, new RegExp(String(max)));
});

test("validates negative ordinary dice results and rejects invalid expressions", () => {
    assert.deepEqual(validateGenerator(generator(table("main", "MAIN", "D6-3", [entry(-2, 3)]))).errors, []);
    for (const dice of ["2D66", "10001D6", "D9007199254740992"]) {
        assert.equal(issues(validateGenerator(generator(table("main", "MAIN", dice))), "INVALID_DICE").length, 1);
    }
});

test("reports duplicate IDs and a missing MAIN table", () => {
    const result = validateGenerator(generator(table("sub", "SUB"), table("sub", "SUB")));
    assert.equal(issues(result, "DUPLICATE_ID")[0].path, "/tables/1/id");
    assert.equal(issues(result, "NO_MAIN_TABLE").length, 1);
});

test("accepts forward references and checks unknown references even when count is zero", () => {
    const main = table("main", "MAIN", "D6", [entry(1, 6, [{tableId: "group", count: 1}])]);
    const result = validateGenerator(generator(main, group("group", [
        {tableId: "later", count: 1}, {tableId: "missing", count: 0}
    ]), table("later", "SUB")));
    assert.equal(result.errors.length, 1);
    assert.equal(issues(result, "MISSING_TABLE")[0].path, "/tables/1/additionalRolls/1/tableId");
    assert.deepEqual(result.warnings, []);
});

test("checks counts in both ordinary and group tables even when target is missing", () => {
    const main = table("main", "MAIN", "D6", [entry(1, 6, [
        {tableId: "group", count: 1}, {tableId: "missing", count: "D6-2"}
    ])]);
    const result = validateGenerator(generator(main, group("group", [
        {tableId: "main", count: -1}, {tableId: "main", count: 1.5},
        {tableId: "main", count: Number.MAX_SAFE_INTEGER + 1}, {tableId: "main", count: "2D66"}
    ])));
    assert.equal(issues(result, "INVALID_COUNT").length, 5);
    assert.equal(issues(result, "MISSING_TABLE").length, 1);
    assert.equal(issues(result, "RECURSIVE_REFERENCE").length, 0);
});

test("treats a permanent zero as unreachable, but a possibly positive count as reachable", () => {
    const result = validateGenerator(generator(table("main", "MAIN", "D6", [entry(1, 6, [
        {tableId: "zero", count: 0}, {tableId: "maybe", count: "D6-1"}, {tableId: "main", count: 0}
    ])]), table("zero", "SUB"), table("maybe", "SUB")));
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings.map(issue => [issue.code, issue.path]), [["UNREACHABLE_TABLE", "/tables/1/id"]]);
});

test("allows a cycle involving multiple table types and identifies its path", () => {
    const result = validateGenerator(generator(table("main", "MAIN", "D6", [entry(1, 6, [{tableId: "group", count: 1}])]),
        group("group", [{tableId: "sub", count: 1}]),
        table("sub", "SUB", "D6", [entry(1, 6, [{tableId: "main", count: 1}])])));
    assert.deepEqual(result.errors, []);
    assert.match(issues(result, "RECURSIVE_REFERENCE")[0].message, /main → group → sub → main/);
});

test("does not mistake shared descendants for cycles and reports disconnected cycles", () => {
    const result = validateGenerator(generator(
        table("main", "MAIN", "D6", [entry(1, 6, [{tableId: "a", count: 1}, {tableId: "b", count: 1}])]),
        group("a", [{tableId: "shared", count: 1}]),
        group("b", [{tableId: "shared", count: 1}]),
        table("shared", "SUB"),
        group("unreachable", [{tableId: "unreachable", count: 1}])
    ));
    assert.deepEqual(result.errors, []);
    assert.equal(issues(result, "RECURSIVE_REFERENCE").length, 1);
    assert.match(issues(result, "RECURSIVE_REFERENCE")[0].message, /unreachable → unreachable/);
    assert.equal(issues(result, "UNREACHABLE_TABLE").length, 1);
});

test("validates deep reference chains without recursive call-stack growth", () => {
    const tables = [table("main", "MAIN", "D6", [entry(1, 6, [{tableId: "node-0", count: 1}])])];
    for (let index = 0; index < 12000; index++) {
        tables.push(group(`node-${index}`, [{tableId: index === 11999 ? "leaf" : `node-${index + 1}`, count: 1}]));
    }
    tables.push(table("leaf", "SUB"));
    assert.deepEqual(validateGenerator(generator(...tables)), {errors: [], warnings: []});
});
