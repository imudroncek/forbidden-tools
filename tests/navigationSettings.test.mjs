import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultNavigationSettings, parseNavigationSettings } from '../src/common/navigationSettings.ts';
import { blendColor, coverTopStrip, parseComputedColor, toHex } from '../src/common/themeColor.ts';
import { backgroundFallbackColor } from '../src/common/backgroundPalette.ts';

test('navigation defaults to the previous portrait side', () => {
    assert.deepEqual(parseNavigationSettings(null), defaultNavigationSettings);
});
test('one shared navigation position replaces orientation-specific positions', () => {
    assert.deepEqual(parseNavigationSettings({position: 'left'}), {position: 'left'});
    assert.deepEqual(parseNavigationSettings({position: 'right', portrait: 'left'}), {position: 'right'});
    assert.deepEqual(parseNavigationSettings({portrait: 'left', landscape: 'bottom-right'}), {position: 'left'});
    assert.deepEqual(parseNavigationSettings({portrait: 'invalid', landscape: 'top-left'}), {position: 'right'});
    assert.deepEqual(parseNavigationSettings({position: 'invalid', portrait: 'left'}), {position: 'left'});
});
test('theme color composites the stable page tint over the sampled background', () => {
    assert.deepEqual(parseComputedColor('rgba(40, 40, 40, 0.5)'), [40, 40, 40, .5]);
    assert.equal(toHex(blendColor([100, 120, 140], [41, 41, 41, .533])), '#454e57');
    assert.equal(toHex(blendColor([192, 128, 64], [41, 41, 41, .533])), '#705234');
});
test('cover sampling crops the correct visible area in portrait and landscape', () => {
    assert.deepEqual(coverTopStrip(1000, 1000, 400, 800), {x: 250, y: 0, width: 500, height: 35});
    assert.deepEqual(coverTopStrip(1000, 1000, 800, 400), {x: 0, y: 250, width: 1000, height: 17.5});
});

test('fallback colors use the sampled artwork and interpolate by aspect ratio', () => {
    assert.deepEqual(backgroundFallbackColor('default', 1), [187, 169, 143]);
    assert.deepEqual(backgroundFallbackColor('default', .475), [252, 197, 150]);
    assert.equal(backgroundFallbackColor('unknown', 1), undefined);
});
