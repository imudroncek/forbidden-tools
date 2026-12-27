import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { generateTables } from "../src/common/generatorEngine.ts";
import { validateGenerator } from "../src/common/generatorValidator.ts";

const legacy = JSON.parse(readFileSync(new URL("../external/ruins.json", import.meta.url), "utf8"));
const migrated = JSON.parse(readFileSync(new URL("../external/ruins.v1.json", import.meta.url), "utf8"));

// Keep this mapping explicit so the migration remains traceable to saved ruin IDs.
const tableIds = [
    "ruin-discovery", "time-since-discovery", "original-purpose", "inhabitants",
    "ruin-peculiarities", "ruin-size", "building-type", "building-entrances",
    "building-threats", "building-traps", "treasure-hunter-deaths", "ritual-age",
    "blood-symbol-authors", "monster-remains", "inhabitant-disposition",
    "skeleton-condition", "former-residents", "goods-type"
];
const missingResult = "No result defined in the source table (31–33).";
const tablesById = new Map(migrated.tables.map(table => [table.id, table]));

test("validates the migrated data, reporting only the known unused table and legal recursion", () => {
    const result = validateGenerator(migrated);
    assert.deepEqual(result.errors, []);
    assert.equal(result.warnings.filter(item => item.code === "RECURSIVE_REFERENCE").length, 6);
    const unreachable = result.warnings.filter(item => item.code === "UNREACHABLE_TABLE");
    assert.equal(unreachable.length, 1);
    assert.match(unreachable[0].message, /inhabitant-disposition/);
    assert.equal(result.warnings.length, 7);
});

test("retains every source table, roll range, text and reference", () => {
    assert.equal(migrated.tables.length, legacy.length + 1);
    for (const original of legacy) {
        const table = tablesById.get(tableIds[original.id]);
        assert.ok(table);
        assert.equal(table.type, original.type);
        assert.equal(table.dice, original.dice);
        assert.equal(table.description, original.description ?? undefined);

        const entries = table.entries.filter(item => item.text !== missingResult);
        assert.equal(entries.length, original.data.length);
        for (let index = 0; index < entries.length; index++) {
            const source = original.data[index];
            const target = entries[index];
            assert.deepEqual(target.roll, source.roll);
            assert.equal(target.text, source.info ?? undefined);
            if (!source.additionalRoll) {
                assert.equal(target.additionalRolls, undefined);
            } else if (original.id === 5) {
                const count = source.additionalRoll.number;
                assert.deepEqual(target.additionalRolls, [{tableId: "building", count: count === 1 ? "D6" : `${count}D6`}]);
            } else {
                assert.deepEqual(target.additionalRolls, [{tableId: tableIds[source.additionalRoll.id], count: source.additionalRoll.number}]);
            }
        }
    }

    assert.deepEqual(migrated.tables.filter(table => table.type === "MAIN").map(table => table.id),
        legacy.filter(table => table.type === "MAIN").map(table => tableIds[table.id]));
});

test("explicitly marks the only missing source results and defines the original building sequence in data", () => {
    assert.deepEqual(tablesById.get("ruin-discovery").entries.find(item => item.text === missingResult), {
        roll: {from: 31, to: 33}, text: missingResult
    });
    assert.deepEqual(tablesById.get("building"), {
        id: "building",
        type: "GROUP",
        description: "Building {index}",
        additionalRolls: [
            {tableId: "building-type", count: 1},
            {tableId: "building-entrances", count: 1, showDescription: true},
            {tableId: "building-threats", count: 1, showDescription: true}
        ]
    });
});

/** Reproducible dice source with a count of the consumed random values. */
function seededRandom(seed) {
    let state = seed;
    let calls = 0;
    return {
        random: () => {
            calls++;
            state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
            return state / 4294967296;
        },
        calls: () => calls
    };
}

/**
 * Reference implementation of the old ruin algorithm, limited to tests.
 * The old UI handled building generation specially instead of using a group.
 */
function generateLegacy(random) {
    const sections = [];
    const die = () => Math.floor(random() * 6) + 1;
    const roll = dice => dice === "D66" ? die() * 10 + die() : die();
    const entryFor = table => {
        const result = roll(table.dice);
        return table.data.find(entry => entry.roll.from <= result && result <= entry.roll.to);
    };
    const inline = (section, id, count, label) => {
        const table = legacy.find(item => item.id === id);
        for (let repetition = 0; repetition < count; repetition++) {
            const entry = entryFor(table);
            if (!entry) continue;
            if (entry.info !== null) {
                // Normalize the legacy "null:" prefix: the new engine suppresses absent labels.
                section.detail.push(label && table.description !== null ? `${table.description}: ${entry.info}` : entry.info);
            }
            if (entry.additionalRoll) inline(section, entry.additionalRoll.id, entry.additionalRoll.number, label);
        }
    };

    for (const table of legacy.filter(item => item.type === "MAIN")) {
        const section = {tableId: tableIds[table.id], title: table.description, detail: []};
        sections.push(section);
        const entry = entryFor(table);
        if (!entry) continue;
        if (entry.info !== null) section.detail.push(entry.info);
        if (!entry.additionalRoll) continue;
        if (table.id !== 5) {
            inline(section, entry.additionalRoll.id, entry.additionalRoll.number, false);
            continue;
        }
        let count = 0;
        for (let index = 0; index < entry.additionalRoll.number; index++) count += die();
        for (let index = 1; index <= count; index++) {
            const building = {tableId: "building", title: `Building ${index}`, detail: []};
            sections.push(building);
            inline(building, 6, 1, false);
            inline(building, 7, 1, true);
            inline(building, 8, 1, true);
        }
    }
    return sections;
}

test("matches the legacy output and number of dice rolls across 250 deterministic generations", () => {
    const sizes = new Set();
    let missing = 0;
    for (let seed = 1; seed <= 250; seed++) {
        // Spread the seeds so the first pseudo-random value covers all D66 tens.
        const oldRandom = seededRandom(Math.imul(seed, 2654435761));
        const newRandom = seededRandom(Math.imul(seed, 2654435761));
        const expected = generateLegacy(oldRandom.random);
        const actual = generateTables(migrated, {random: newRandom.random}).sections;
        const size = actual.find(section => section.tableId === "ruin-size");
        sizes.add(size.detail[0]);
        if (actual[0].detail.includes(missingResult)) missing++;
        const comparable = actual.map(section => ({
            tableId: section.tableId, title: section.title, detail: section.detail.filter(text => text !== missingResult)
        }));
        assert.deepEqual(comparable, expected, `Seed ${seed}`);
        assert.equal(newRandom.calls(), oldRandom.calls(), `Dice count for seed ${seed}`);
    }
    assert.equal(sizes.size, 3);
    assert.ok(missing > 0, "The parity test must exercise the missing source range.");
});
