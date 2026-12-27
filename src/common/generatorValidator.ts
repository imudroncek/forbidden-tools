import { isPossibleDiceResult, parseDiceExpression } from "./dice.ts";
import type { DiceExpression } from "./dice.ts";
import type { AdditionalRoll, GeneratorData, RegularTable } from "./generatorModel.ts";

/** Stable diagnostic codes for tools displaying or testing validation results. */
export type GeneratorIssueCode =
    "DUPLICATE_ID" | "NO_MAIN_TABLE" | "INVALID_DICE" | "INVALID_RANGE" |
    "MISSING_RESULTS" | "OVERLAPPING_RESULTS" | "MISSING_TABLE" | "INVALID_COUNT" |
    "UNREACHABLE_TABLE" | "RECURSIVE_REFERENCE";

/** A diagnostic includes a JSON Pointer to the relevant field in the source data. */
export interface GeneratorIssue {
    code: GeneratorIssueCode;
    path: string;
    message: string;
}

/** Errors prevent generation; warnings describe legal but potentially unintended data. */
export interface GeneratorValidation {
    errors: GeneratorIssue[];
    warnings: GeneratorIssue[];
}

interface Reference {
    targetId: string;
    path: string;
}

interface IndexedRange {
    from: number;
    to: number;
    path: string;
}

/**
 * Converts a valid D66 outcome into a position from 0 to 35.
 * Ordinary dice are continuous, so their result is already a useful position.
 */
function resultPosition(dice: DiceExpression, result: number): number {
    if (dice.kind === "D66") {
        const value = result - dice.modifier;
        return (Math.floor(value / 10) - 1) * 6 + (value % 10 - 1);
    }

    return result;
}

/** Converts a position back to the actual dice result for readable diagnostics. */
function positionResult(dice: DiceExpression, position: number): number {
    if (dice.kind === "D66") {
        return (Math.floor(position / 6) + 1) * 10 + (position % 6 + 1) + dice.modifier;
    }

    return position;
}

/** Formats a single result or an inclusive range of possible results. */
function formatResults(dice: DiceExpression, from: number, to: number): string {
    const first = positionResult(dice, from);
    const last = positionResult(dice, to);
    return first === last ? String(first) : `${first}–${last}`;
}

/**
 * Validates all entry ranges with a sorted interval scan, without rolling dice
 * or enumerating the outcomes of a potentially very large expression.
 */
function validateRanges(table: RegularTable, path: string, errors: GeneratorIssue[]): void {
    let dice: DiceExpression;
    try {
        dice = parseDiceExpression(table.dice);
    } catch (error) {
        errors.push({code: "INVALID_DICE", path: path + "/dice", message: String(error)});
        return;
    }

    const ranges: IndexedRange[] = [];
    table.entries.forEach((entry, index) => {
        const rangePath = `${path}/entries/${index}/roll`;
        const {from, to} = entry.roll;
        if (from > to || !isPossibleDiceResult(dice, from) || !isPossibleDiceResult(dice, to)) {
            errors.push({
                code: "INVALID_RANGE", path: rangePath,
                message: `Range ${from}–${to} must be ordered and both endpoints must be possible results of ${table.dice}.`
            });
            return;
        }

        ranges.push({from: resultPosition(dice, from), to: resultPosition(dice, to), path: rangePath});
    });

    // Work on a separate array so the original entry order is never changed.
    ranges.sort((first, second) => first.from - second.from || first.to - second.to);
    const minimum = resultPosition(dice, dice.minimum);
    const maximum = resultPosition(dice, dice.maximum);
    let coveredThrough: number | undefined;

    const reportMissing = (from: number, to: number): void => {
        errors.push({
            code: "MISSING_RESULTS", path: path + "/entries",
            message: `No entry covers ${table.dice} result(s) ${formatResults(dice, from, to)}.`
        });
    };

    for (const range of ranges) {
        if (coveredThrough === undefined) {
            if (range.from > minimum) {
                reportMissing(minimum, range.from - 1);
            }
            coveredThrough = range.to;
            continue;
        }

        if (range.from <= coveredThrough) {
            errors.push({
                code: "OVERLAPPING_RESULTS", path: range.path,
                message: `More than one entry covers ${table.dice} result(s) ${formatResults(dice, range.from, Math.min(range.to, coveredThrough))}.`
            });
        } else if (range.from - 1 > coveredThrough) {
            reportMissing(coveredThrough + 1, range.from - 1);
        }

        coveredThrough = Math.max(coveredThrough, range.to);
    }

    if (coveredThrough === undefined) {
        reportMissing(minimum, maximum);
    } else if (coveredThrough < maximum) {
        reportMissing(coveredThrough + 1, maximum);
    }
}

/**
 * Validates a reference count and returns whether it can be positive.
 * A permanently zero count is legal but cannot make a table reachable.
 */
function canEvaluate(roll: AdditionalRoll, path: string, errors: GeneratorIssue[]): boolean {
    try {
        if (typeof roll.count === "number") {
            if (!Number.isSafeInteger(roll.count) || roll.count < 0) {
                throw new Error("A fixed count must be a non-negative safe integer.");
            }
            return roll.count > 0;
        }

        const dice = parseDiceExpression(roll.count);
        if (dice.minimum < 0) {
            throw new Error("A count expression cannot produce a negative result.");
        }
        return dice.maximum > 0;
    } catch (error) {
        errors.push({code: "INVALID_COUNT", path: path + "/count", message: String(error)});
        return false;
    }
}

/** Finds all tables that can be reached from an automatically executed MAIN table. */
function findReachableTables(roots: string[], graph: Map<string, Reference[]>): Set<string> {
    const reachable = new Set<string>();
    const pending = [...roots];
    while (pending.length > 0) {
        const id = pending.pop()!;
        if (reachable.has(id)) continue;
        reachable.add(id);
        for (const reference of graph.get(id) ?? []) {
            if (!reachable.has(reference.targetId)) pending.push(reference.targetId);
        }
    }
    return reachable;
}

/**
 * Reports cycles as warnings using an iterative depth-first walk.
 * Only references to a table currently on the active path form a cycle.
 * The explicit stack avoids overflowing the JavaScript call stack.
 */
function reportCycles(graph: Map<string, Reference[]>, warnings: GeneratorIssue[]): void {
    const finished = new Set<string>();
    const active = new Set<string>();
    for (const start of graph.keys()) {
        if (finished.has(start)) continue;
        const stack = [{id: start, next: 0}];
        active.add(start);
        while (stack.length > 0) {
            const frame = stack[stack.length - 1];
            const references = graph.get(frame.id) ?? [];
            if (frame.next >= references.length) {
                active.delete(frame.id);
                finished.add(frame.id);
                stack.pop();
                continue;
            }

            const reference = references[frame.next++];
            if (active.has(reference.targetId)) {
                const beginning = stack.findIndex(item => item.id === reference.targetId);
                const cycle = stack.slice(beginning).map(item => item.id).concat(reference.targetId);
                warnings.push({
                    code: "RECURSIVE_REFERENCE", path: reference.path,
                    message: `Recursive reference: ${cycle.join(" → ")}.`
                });
            } else if (!finished.has(reference.targetId)) {
                active.add(reference.targetId);
                stack.push({id: reference.targetId, next: 0});
            }
        }
    }
}

/**
 * Validates relationships and dice coverage in structurally valid version 1 data.
 * Validate untrusted JSON against generator.schema.json before calling this function.
 * This function never rolls dice, edits data or rejects a legal recursive reference.
 *
 * @param data - Generator data that satisfies the JSON Schema.
 * @returns All detected semantic errors and advisory warnings.
 */
export function validateGenerator(data: GeneratorData): GeneratorValidation {
    const errors: GeneratorIssue[] = [];
    const warnings: GeneratorIssue[] = [];
    const graph = new Map<string, Reference[]>();
    const roots: string[] = [];

    // Register all IDs first; references can point to tables later in the file.
    data.tables.forEach((table, index) => {
        if (graph.has(table.id)) {
            errors.push({code: "DUPLICATE_ID", path: `/tables/${index}/id`, message: `Duplicate table ID "${table.id}".`});
        } else {
            graph.set(table.id, []);
        }
        if (table.type === "MAIN") roots.push(table.id);
    });

    if (roots.length === 0) {
        errors.push({code: "NO_MAIN_TABLE", path: "/tables", message: "A generator must have at least one MAIN table."});
    }

    data.tables.forEach((table, index) => {
        const path = `/tables/${index}`;
        const references = graph.get(table.id)!;
        const validateReferences = (rolls: AdditionalRoll[] | undefined, sourcePath: string): void => {
            rolls?.forEach((roll, rollIndex) => {
                const rollPath = `${sourcePath}/additionalRolls/${rollIndex}`;
                const exists = graph.has(roll.tableId);
                if (!exists) {
                    errors.push({code: "MISSING_TABLE", path: rollPath + "/tableId", message: `Unknown table "${roll.tableId}".`});
                }
                const canRoll = canEvaluate(roll, rollPath, errors);
                if (exists && canRoll) references.push({targetId: roll.tableId, path: rollPath + "/tableId"});
            });
        };

        if (table.type === "GROUP") {
            validateReferences(table.additionalRolls, path);
        } else {
            validateRanges(table, path, errors);
            table.entries.forEach((entry, entryIndex) => {
                validateReferences(entry.additionalRolls, `${path}/entries/${entryIndex}`);
            });
        }
    });

    const reachable = findReachableTables(roots, graph);
    data.tables.forEach((table, index) => {
        if (!reachable.has(table.id)) {
            warnings.push({code: "UNREACHABLE_TABLE", path: `/tables/${index}/id`, message: `Table "${table.id}" cannot be reached from any MAIN table.`});
        }
    });
    reportCycles(graph, warnings);

    return {errors, warnings};
}
