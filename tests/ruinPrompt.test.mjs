import test from 'node:test';
import assert from 'node:assert/strict';
import { createRuinPrompt } from '../src/common/ruinPrompt.ts';
import { copyResults, nextRuinName, queueRuinForEditing, takeRuinForEditing } from '../src/common/ruinModel.ts';

const result = (sectionId, detail, kind = 'property') => ({kind, sectionId, title: 'Result', detail});

test('describes the terrain, scale, structures, entrances and visible peculiarities', () => {
    const prompt = createRuinPrompt([
        result(0, ['The ice has shifted.']),
        result(2, ['Stronghold']),
        result(5, ['Medium']),
        result(4, ['A blizzard blows in over the ruins. The PCs must all roll against COLD.']),
        result(6, ['Watchtower - Chance of a find: 6+', 'Entrances to the building.: Two', 'Threats in the building.: Trap - Chance of Find (D6) 3+'], 'building'),
        result(6, ['Temple - Chance of a find: 5+'], 'building')
    ]);
    for (const phrase of ['fractured sheets of ice', 'medium scale', 'a tall ruined watchtower with two entrances', 'a temple', 'dense snowstorm', 'isometric']) assert.ok(prompt.includes(phrase));
    assert.doesNotMatch(prompt, /D6|Chance of|PCs|COLD|Trap/);
});

test('unknown table text is not copied into a prompt, and empty results are safe', () => {
    assert.ok(createRuinPrompt([]).includes('an ancient ruin'));
    assert.doesNotMatch(createRuinPrompt([result(4, ['Unknown game rule: roll 5D6.'])]), /5D6|Unknown game rule/);
});

test('a loaded draft copies the stored snapshot and is consumed only once', () => {
    const original = [result(2, ['Temple'])];
    const copy = copyResults(original);
    copy[0].detail[0] = 'Stronghold';
    assert.equal(original[0].detail[0], 'Temple');
    queueRuinForEditing({id: 'one', name: 'Frozen temple', results: original, updatedAt: 0});
    const draft = takeRuinForEditing();
    draft.results[0].detail.push('Other');
    assert.deepEqual(original[0].detail, ['Temple']);
    assert.equal(takeRuinForEditing(), undefined);
});

test('default ruin names use the first unused number without overwriting names', () => {
    assert.equal(nextRuinName([]), 'Ruin #1');
    assert.equal(nextRuinName([{name: 'Ruin #1'}, {name: '  ruin #2 '}, {name: 'Fort'}, {name: 'Ruin #4'}]), 'Ruin #3');
});
