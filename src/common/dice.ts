/**
 * Maximum number of individual dice in one expression.
 * This prevents an invalid or unusually large expression blocking the UI.
 */
export const MAX_DICE_PER_EXPRESSION = 10_000;

/** A parsed dice expression, including its lowest and highest possible results. */
export interface DiceExpression {
    kind: "SUM" | "D66";
    diceCount: number;
    sides: number;
    modifier: number;
    minimum: number;
    maximum: number;
}

/** A function returning a random number from 0 (inclusive) to 1 (exclusive). */
export type RandomSource = () => number;

/**
 * Parses the dice notation used by the generator schema without rolling.
 * Ordinary dice are added together. D66 instead uses two D6 digits.
 *
 * @param expression - For example D6, 2D6+3, D3, D66 or D6-1.
 * @returns The dice parameters and the inclusive result bounds.
 * @throws Error if the expression is invalid or exceeds safe numerical limits.
 */
export function parseDiceExpression(expression: string): DiceExpression {
    if (typeof expression !== "string") {
        throw new Error("A dice expression must be a string.");
    }

    // The groups capture D66, the number of dice, the sides and the modifier.
    const match = /^(?:(D66)|([1-9][0-9]*)?D([2-9]|[1-9][0-9]+))([+-][0-9]+)?$/.exec(expression);
    if (!match || match[0] !== expression) {
        throw new Error(`Invalid dice expression: "${expression}".`);
    }

    const isD66 = match[1] !== undefined;
    const diceCount = isD66 ? 2 : Number(match[2] ?? "1");
    const sides = isD66 ? 6 : Number(match[3]);
    const modifier = Number(match[4] ?? "0") || 0;

    // D66 is reserved. In particular, 2D66 and 1D66 are not supported.
    if (!isD66 && sides === 66) {
        throw new Error("D66 must be written without a dice count.");
    }

    if (!Number.isSafeInteger(diceCount) || diceCount > MAX_DICE_PER_EXPRESSION) {
        throw new Error(`A dice expression may contain at most ${MAX_DICE_PER_EXPRESSION} dice.`);
    }

    if (!Number.isSafeInteger(sides) || !Number.isSafeInteger(modifier)) {
        throw new Error("Dice sides and modifiers must be safe integers.");
    }

    const minimumWithoutModifier = isD66 ? 11 : diceCount;
    const maximumWithoutModifier = isD66 ? 66 : diceCount * sides;
    const minimum = minimumWithoutModifier + modifier;
    const maximum = maximumWithoutModifier + modifier;

    // Reject expressions whose sum or final result would lose integer precision.
    if (!Number.isSafeInteger(maximumWithoutModifier) ||
        !Number.isSafeInteger(minimum) ||
        !Number.isSafeInteger(maximum)) {
        throw new Error("Dice results must be within the safe integer range.");
    }

    return {
        kind: isD66 ? "D66" : "SUM",
        diceCount,
        sides,
        modifier,
        minimum,
        maximum
    };
}

/**
 * Checks whether a value can be rolled using an expression.
 * The already parsed expression can be reused when checking many entries.
 *
 * @param expression - Parsed dice expression.
 * @param result - A potential roll result, including the modifier.
 */
export function isPossibleDiceResult(expression: DiceExpression, result: number): boolean {
    if (!Number.isSafeInteger(result) || result < expression.minimum || result > expression.maximum) {
        return false;
    }

    if (expression.kind === "D66") {
        const unmodifiedResult = result - expression.modifier;
        const tens = Math.floor(unmodifiedResult / 10);
        const units = unmodifiedResult % 10;

        return tens >= 1 && tens <= 6 && units >= 1 && units <= 6;
    }

    // Every integer between the bounds is possible when ordinary dice are summed.
    return true;
}

/**
 * Rolls one die. The random source can be supplied by tests for repeatable rolls.
 *
 * @param sides - Number of sides on the die.
 * @param random - Random number source.
 */
function rollDie(sides: number, random: RandomSource): number {
    const value = random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) {
        throw new Error("The random source must return a number from 0 to less than 1.");
    }

    return Math.floor(value * sides) + 1;
}

/**
 * Evaluates a parsed expression. The modifier is applied only once, after rolling.
 *
 * @param expression - Parsed dice expression.
 * @param random - Random number source.
 */
function rollParsedExpression(expression: DiceExpression, random: RandomSource): number {
    if (expression.kind === "D66") {
        const tens = rollDie(6, random);
        const units = rollDie(6, random);
        return tens * 10 + units + expression.modifier;
    }

    let total = 0;
    for (let index = 0; index < expression.diceCount; index++) {
        total += rollDie(expression.sides, random);
    }

    return total + expression.modifier;
}

/**
 * Rolls a dice expression and returns its result.
 *
 * @param expression - Dice notation, such as 2D6+3.
 * @param random - Optional random source; defaults to Math.random.
 */
export function rollDice(expression: string, random: RandomSource = Math.random): number {
    return rollParsedExpression(parseDiceExpression(expression), random);
}

/**
 * Resolves a fixed or random number of table evaluations.
 * Expressions that can produce a negative count are rejected before rolling.
 *
 * @param count - A non-negative integer or a dice expression.
 * @param random - Optional random source; defaults to Math.random.
 * @returns The number of independent evaluations, where zero means skip.
 */
export function rollCount(count: number | string, random: RandomSource = Math.random): number {
    if (typeof count === "number") {
        if (!Number.isSafeInteger(count) || count < 0) {
            throw new Error("A fixed roll count must be a non-negative safe integer.");
        }

        return count;
    }

    const expression = parseDiceExpression(count);
    if (expression.minimum < 0) {
        throw new Error(`Roll count "${count}" can produce a negative result.`);
    }

    return rollParsedExpression(expression, random);
}
