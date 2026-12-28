import assert from "node:assert/strict";
import test from "node:test";
import { readGeneratorData } from "../src/common/generatorData.ts";
import { GeneratorValidationError } from "../src/common/generatorEngine.ts";
import { bundledRuinData, generateRuinResults, loadRuinData, readRuinData, rerollRuinResult, RUIN_DATA_URL } from "../src/common/ruinGenerator.ts";
import { copyResults, queueRuinForEditing, takeRuinForEditing } from "../src/common/ruinModel.ts";
import { createRuinPrompt } from "../src/common/ruinPrompt.ts";

const clone = () => structuredClone(bundledRuinData);
const findTable = (data, id) => data.tables.find(table => table.id === id);
const respond = data => new Response(JSON.stringify(data), {status: 200});
const firstRollThenZero = value => {
    let first = true;
    return () => {
        if (first) {
            first = false;
            return value;
        }
        return 0;
    };
};

test("validates the bundled version 1 data with the actual JSON Schema", () => {
    assert.equal(readGeneratorData(bundledRuinData), bundledRuinData);
    for (const change of [
        data => { data.schemaVersion = 2; },
        data => { data.tables[0].entries[0].roll.from = "11"; },
        data => { data.tables[0].extra = true; },
        data => { delete data.tables[0].entries[0].text; },
        data => { data.tables[0].entries[0].text = null; },
        data => { data.tables[0].dice = "2D66"; }
    ]) {
        const data = clone();
        change(data);
        assert.throws(() => readGeneratorData(data), /Invalid generator data/);
    }
    assert.throws(() => readGeneratorData(null), /Invalid generator data/);
    assert.throws(() => readGeneratorData([]), /Invalid generator data/);
});

test("rejects structurally valid but semantically invalid remote data", () => {
    const data = clone();
    findTable(data, "ruin-discovery").entries.shift();
    assert.throws(() => readGeneratorData(data), error =>
        error instanceof GeneratorValidationError && error.validation.errors.some(issue => issue.code === "MISSING_RESULTS"));
});

test("rejects a generic dataset which is incompatible with the existing ruin cards", () => {
    const wrongGenerator = clone();
    wrongGenerator.id = "other";
    assert.throws(() => readRuinData(wrongGenerator), /Expected ruin generator/);
    const extraMain = clone();
    extraMain.tables.push({id: "other-main", type: "MAIN", description: "Other", dice: "D6", entries: [{roll: {from: 1, to: 6}, text: "Other"}]});
    assert.throws(() => readRuinData(extraMain), /incompatible/);
    const unexpectedGroup = clone();
    findTable(unexpectedGroup, "original-purpose").entries[0].additionalRolls = [{tableId: "building", count: 1}];
    assert.throws(() => readRuinData(unexpectedGroup), /building group/);
});

test("uses valid refreshed data from the new version-specific URL", async () => {
    const data = clone();
    findTable(data, "ruin-discovery").entries[0].text = "Updated description.";
    const result = await loadRuinData(async (url, options) => {
        assert.equal(url, RUIN_DATA_URL);
        assert.ok(options.signal instanceof AbortSignal);
        return respond(data);
    });
    assert.equal(result.source, "remote");
    assert.equal(result.error, undefined);
    assert.equal(generateRuinResults(result.data, {random: () => 0})[0].detail[0], "Updated description.");
});

test("keeps the validated bundled data on offline, HTTP, JSON, schema, semantic and compatibility failures", async () => {
    const invalidSemantic = clone();
    findTable(invalidSemantic, "ruin-discovery").entries.shift();
    const invalidCompatibility = clone();
    invalidCompatibility.id = "other-generator";
    for (const request of [
        async () => { throw new TypeError("Offline"); },
        async () => new Response("Not found", {status: 404}),
        async () => new Response("{bad json", {status: 200}),
        async () => respond([]),
        async () => respond(invalidSemantic),
        async () => respond(invalidCompatibility)
    ]) {
        const result = await loadRuinData(request);
        assert.equal(result.source, "bundled");
        assert.equal(result.data, bundledRuinData);
        assert.ok(result.error);
        assert.ok(generateRuinResults(result.data, {random: () => 0}).length > 0);
    }
});

test("generates existing saved-ruin card shapes and usable illustration prompts", () => {
    const results = generateRuinResults(bundledRuinData, {random: () => 0});
    assert.deepEqual(results.map(result => [result.kind, result.sectionId]), [
        ["property", 0], ["property", 1], ["property", 2], ["property", 4], ["property", 5], ["building", 6]
    ]);
    assert.equal(results.at(-1).title, "Building 1");
    assert.ok(results.at(-1).detail.some(text => text.startsWith("Entrances to the building")));
    assert.match(createRuinPrompt(results), /wind-scoured snowdrifts/);
    assert.match(createRuinPrompt(results), /a ruined dwelling/);
    for (const result of results) assert.deepEqual(Object.keys(result).sort(), ["detail", "kind", "sectionId", "title"]);
});

test("opening a legacy saved draft preserves its original text without rolling", () => {
    const old = [{kind: "property", sectionId: 0, title: "Original", detail: ["Saved text"]}];
    queueRuinForEditing({id: "legacy", name: "Old ruin", results: old, updatedAt: 1});
    const draft = takeRuinForEditing();
    assert.deepEqual(draft.results, old);
    assert.notEqual(draft.results[0].detail, old[0].detail);
    assert.equal(takeRuinForEditing(), undefined);
});

test("rerolls a single ordinary property without changing the existing buildings or other cards", () => {
    const results = generateRuinResults(bundledRuinData, {random: () => 0});
    const original = copyResults(results);
    const replacement = rerollRuinResult(bundledRuinData, results, 2, {random: () => 0.99});
    assert.notDeepEqual(replacement[2], results[2]);
    assert.equal(replacement[2].sectionId, 2);
    for (let index = 0; index < results.length; index++) {
        if (index !== 2) assert.equal(replacement[index], results[index]);
    }
    assert.deepEqual(results, original);
});

test("rerolling size replaces only its building list and keeps other property snapshots", () => {
    const initial = generateRuinResults(bundledRuinData, {random: () => 0});
    const sizeIndex = initial.findIndex(result => result.sectionId === 5);
    const changed = rerollRuinResult(bundledRuinData, initial, sizeIndex, {random: firstRollThenZero(0.99)});
    assert.equal(changed[sizeIndex].detail[0], "Large");
    assert.deepEqual(changed.filter(result => result.kind === "building").map(result => result.title),
        ["Building 1", "Building 2", "Building 3", "Building 4"]);
    for (let index = 0; index < sizeIndex; index++) assert.equal(changed[index], initial[index]);
    assert.equal(initial.filter(result => result.kind === "building").length, 1);
});

test("rerolling one building preserves numbering, other cards and snapshot format", () => {
    const initial = generateRuinResults(bundledRuinData, {random: () => 0});
    const changed = rerollRuinResult(bundledRuinData, initial, 4, {random: firstRollThenZero(0.99)});
    const index = changed.findIndex(result => result.title === "Building 2");
    const replacement = rerollRuinResult(bundledRuinData, changed, index, {random: () => 0.5});
    assert.equal(replacement[index].title, "Building 2");
    assert.equal(replacement[index].sectionId, 6);
    assert.notDeepEqual(replacement[index].detail, changed[index].detail);
    for (let other = 0; other < changed.length; other++) {
        if (other !== index) assert.equal(replacement[other], changed[other]);
    }
    assert.equal(replacement.length, changed.length);
});

test("a failed reroll leaves an existing snapshot unchanged", () => {
    const initial = generateRuinResults(bundledRuinData, {random: () => 0});
    const original = copyResults(initial);
    assert.throws(() => rerollRuinResult(bundledRuinData, initial, 4, {random: () => 0.99, maxEvaluations: 1}));
    assert.deepEqual(initial, original);
});
