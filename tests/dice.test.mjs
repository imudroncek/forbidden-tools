import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
    MAX_DICE_PER_EXPRESSION,
    isPossibleDiceResult,
    parseDiceExpression,
    rollCount,
    rollDice
} from "../src/common/dice.ts";

/** Returns the given random values in order and fails if too many are requested. */
function randomSequence(...values) {
    let index = 0;
    return () => {
        assert.ok(index < values.length, "Too many dice were rolled.");
        return values[index++];
    };
}

test("parses a single D6 with an optional leading 1", () => {
    const expected = { kind: "SUM", diceCount: 1, sides: 6, modifier: 0, minimum: 1, maximum: 6 };
    assert.deepEqual(parseDiceExpression("D6"), expected);
    assert.deepEqual(parseDiceExpression("1D6"), expected);
});

test("rolls the low and high sides of ordinary dice", () => {
    assert.equal(rollDice("D3", randomSequence(0)), 1);
    assert.equal(rollDice("D3", randomSequence(0.99999)), 3);
    assert.equal(rollDice("D20", randomSequence(0.99999)), 20);
    assert.equal(rollDice("D100", randomSequence(0)), 1);
});

test("sums independently rolled dice", () => {
    assert.equal(rollDice("2D6", randomSequence(0, 0.99999)), 7);
    assert.equal(rollDice("4D6", randomSequence(0, 0, 0, 0)), 4);
    assert.equal(rollDice("4D6", randomSequence(0.99, 0.99, 0.99, 0.99)), 24);
});

test("adds or subtracts the modifier once", () => {
    assert.equal(rollDice("2D6+3", randomSequence(0, 0.99999)), 10);
    assert.equal(rollDice("D6-1", randomSequence(0)), 0);
    assert.equal(rollDice("D6-2", randomSequence(0)), -1);
    assert.equal(rollDice("D6+0", randomSequence(0)), 1);
    assert.equal(parseDiceExpression("D6-0").modifier, 0);
});

test("interprets D66 as tens and units, not a sum", () => {
    assert.deepEqual(parseDiceExpression("D66"), {
        kind: "D66", diceCount: 2, sides: 6, modifier: 0, minimum: 11, maximum: 66
    });
    assert.equal(rollDice("D66", randomSequence(0, 0.99999)), 16);
    assert.equal(rollDice("D66", randomSequence(0.99999, 0)), 61);
    assert.equal(rollDice("D66+2", randomSequence(0, 0.99999)), 18);
});

test("identifies exactly the 36 possible D66 results, including with modifiers", () => {
    for (const modifier of [0, 2, -20]) {
        const notation = modifier === 0 ? "D66" : `D66${modifier > 0 ? "+" : ""}${modifier}`;
        const expression = parseDiceExpression(notation);
        const results = [];
        for (let result = expression.minimum; result <= expression.maximum; result++) {
            if (isPossibleDiceResult(expression, result)) results.push(result);
        }
        const expected = [];
        for (let tens = 1; tens <= 6; tens++) {
            for (let units = 1; units <= 6; units++) expected.push(tens * 10 + units + modifier);
        }
        assert.deepEqual(results, expected);
        assert.equal(results.length, 36);
        assert.equal(isPossibleDiceResult(expression, expression.maximum + 1), false);
    }
});

test("finds every possible sum between the inclusive bounds", () => {
    const expression = parseDiceExpression("2D6-3");
    assert.equal(expression.minimum, -1);
    assert.equal(expression.maximum, 9);
    for (let result = -1; result <= 9; result++) {
        assert.ok(isPossibleDiceResult(expression, result));
    }
    for (const result of [-2, 10, 4.5, NaN, Infinity]) {
        assert.equal(isPossibleDiceResult(expression, result), false);
    }
});

test("returns a fixed count without rolling and allows zero", () => {
    const doNotRoll = () => assert.fail("Fixed counts must not roll dice.");
    assert.equal(rollCount(0, doNotRoll), 0);
    assert.equal(rollCount(2, doNotRoll), 2);
});

test("rolls a count expression once; allows zero as a result", () => {
    assert.equal(rollCount("2D6+3", randomSequence(0, 0.99999)), 10);
    assert.equal(rollCount("D6-1", randomSequence(0)), 0);
    assert.equal(rollCount("D66", randomSequence(0, 0.99999)), 16);
});

test("rejects counts that can be negative before consuming randomness", () => {
    let rolls = 0;
    const random = () => {
        rolls++;
        return 0;
    };
    for (const count of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, "D6-2", "2D6-3", "D66-12"]) {
        assert.throws(() => rollCount(count, random), /count/i);
    }
    assert.equal(rolls, 0);
});

test("matches the JSON Schema syntax for practical dice expressions", () => {
    const schema = JSON.parse(readFileSync(new URL("../external/generator.schema.json", import.meta.url), "utf8"));
    const pattern = new RegExp(schema.$defs.diceExpression.pattern);
    const valid = ["D6", "1D6", "2D6", "D3", "D66", "D66+2", "D66-10", "D20", "D100", "D660", "2D6+3", "D6-1", "D6+00"];
    const invalid = ["", "2", "D0", "D1", "0D6", "01D6", "D06", "1D66", "2D66", "D6+", "D6*2", "D6 +2", " D6", "D6 ", "D6\n", "D6+1+2", "d6", "D6.5", "D6D6"];
    for (const value of valid) {
        assert.ok(pattern.test(value), value);
        assert.doesNotThrow(() => parseDiceExpression(value), value);
    }
    for (const value of invalid) {
        assert.ok(!pattern.test(value), value);
        assert.throws(() => parseDiceExpression(value), Error, value);
    }
});

test("rejects non-string expressions and unsafe values", () => {
    for (const value of [null, undefined, 6, {}, "D9007199254740992", "D6+9007199254740992", "2D9007199254740991", "D9007199254740991+1", `${MAX_DICE_PER_EXPRESSION + 1}D6`]) {
        assert.throws(() => parseDiceExpression(value), Error);
    }
    assert.equal(parseDiceExpression(`${MAX_DICE_PER_EXPRESSION}D6`).diceCount, MAX_DICE_PER_EXPRESSION);
});

test("rejects invalid random source values", () => {
    for (const value of [-1, 1, NaN, Infinity]) {
        assert.throws(() => rollDice("D6", () => value), /random source/);
    }
});
