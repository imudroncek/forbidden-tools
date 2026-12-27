import { rollCount, rollDice } from "./dice.ts";
import type { RandomSource } from "./dice.ts";
import type { AdditionalRoll, GeneratorData, GeneratorTable, GroupTable, MainTable, RegularTable } from "./generatorModel.ts";
import { validateGenerator } from "./generatorValidator.ts";
import type { GeneratorIssue, GeneratorValidation } from "./generatorValidator.ts";

/** Upper execution limits. A caller may choose smaller limits. */
export const MAX_GENERATION_DEPTH = 64;
export const MAX_TABLE_EVALUATIONS = 10_000;

/** One independent result card, without any ruin-specific information. */
export interface GeneratedSection {
    tableId: string;
    type: "MAIN" | "GROUP";
    title: string;
    detail: string[];
    /** One-based repetition index for a GROUP; absent for MAIN. */
    groupIndex?: number;
    /** Effective inherited label setting for rerolling a GROUP. */
    showDescription?: boolean;
    /** Index of the containing section in this run's sections array, if any. */
    parentSectionIndex?: number;
}

/** The generated sections and advisory semantic validation warnings. */
export interface GenerationResult {
    sections: GeneratedSection[];
    warnings: GeneratorIssue[];
}

/** Optional deterministic randomness and lower execution limits. */
export interface GenerationOptions {
    random?: RandomSource;
    maxDepth?: number;
    maxEvaluations?: number;
}

/** Options for rerolling a single independent section. */
export interface SectionGenerationOptions extends GenerationOptions {
    /** Preserve the original repetition index when rerolling a GROUP. */
    groupIndex?: number;
    /** Preserve the original inherited label setting when rerolling a GROUP. */
    showDescription?: boolean;
}

/** Invalid semantic data is rejected before any dice are rolled. */
export class GeneratorValidationError extends Error {
    public readonly validation: GeneratorValidation;

    constructor(validation: GeneratorValidation) {
        super("Generator data has semantic validation errors.");
        this.name = "GeneratorValidationError";
        this.validation = validation;
    }
}

/** A run exceeded a safety limit. No partial result is returned. */
export class GeneratorLimitError extends Error {
    public readonly limit: "depth" | "evaluations";

    constructor(limit: "depth" | "evaluations", tableId: string, maximum: number) {
        super(`Generation exceeded the ${limit} limit (${maximum}) at table "${tableId}".`);
        this.name = "GeneratorLimitError";
        this.limit = limit;
    }
}

/** Checks a configurable limit without allowing callers to bypass its safety cap. */
function executionLimit(value: number | undefined, maximum: number, name: string): number {
    const limit = value ?? maximum;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > maximum) {
        throw new Error(`${name} must be an integer from 1 to ${maximum}.`);
    }
    return limit;
}

/**
 * Holds the state of a single run. Every run gets fresh sections and counters.
 * The engine knows nothing about the UI, storage or any particular generator.
 */
class GeneratorRun {
    private readonly tables = new Map<string, GeneratorTable>();
    private readonly sections: GeneratedSection[] = [];
    private readonly warnings: GeneratorIssue[];
    private readonly random: RandomSource;
    private readonly maxDepth: number;
    private readonly maxEvaluations: number;
    private evaluations = 0;

    constructor(data: GeneratorData, options: GenerationOptions) {
        const validation = validateGenerator(data);
        if (validation.errors.length > 0) {
            throw new GeneratorValidationError(validation);
        }

        this.warnings = validation.warnings;
        this.random = options.random ?? Math.random;
        this.maxDepth = executionLimit(options.maxDepth, MAX_GENERATION_DEPTH, "maxDepth");
        this.maxEvaluations = executionLimit(options.maxEvaluations, MAX_TABLE_EVALUATIONS, "maxEvaluations");
        for (const table of data.tables) {
            this.tables.set(table.id, table);
        }
    }

    /** Executes MAIN tables in their original file order. */
    public generateAll(): GenerationResult {
        for (const table of this.tables.values()) {
            if (table.type === "MAIN") {
                this.generateIndependent(table, 1, 1, false);
            }
        }
        return this.result();
    }

    /** Executes one MAIN or GROUP, including all of its dependent results. */
    public generateSection(tableId: string, groupIndex: number, showDescription: boolean): GenerationResult {
        const table = this.getTable(tableId);
        if (table.type === "SUB") {
            throw new Error(`SUB table "${tableId}" cannot create an independent section.`);
        }
        if (!Number.isSafeInteger(groupIndex) || groupIndex < 1) {
            throw new Error("groupIndex must be a positive safe integer.");
        }
        this.generateIndependent(table, groupIndex, 1, table.type === "GROUP" && showDescription);
        return this.result();
    }

    private result(): GenerationResult {
        return {sections: this.sections, warnings: this.warnings};
    }

    private getTable(id: string): GeneratorTable {
        const table = this.tables.get(id);
        if (!table) throw new Error(`Unknown table "${id}".`);
        return table;
    }

    /** Counts every table invocation, including groups and inline references. */
    private beginEvaluation(tableId: string, depth: number): void {
        if (depth > this.maxDepth) {
            throw new GeneratorLimitError("depth", tableId, this.maxDepth);
        }
        if (this.evaluations >= this.maxEvaluations) {
            throw new GeneratorLimitError("evaluations", tableId, this.maxEvaluations);
        }
        this.evaluations++;
    }

    /** Creates the section before evaluating its contents, preserving output order. */
    private generateIndependent(
        table: MainTable | GroupTable,
        groupIndex: number,
        depth: number,
        showDescription: boolean,
        parentSectionIndex?: number
    ): void {
        const sectionIndex = this.sections.length;
        const section: GeneratedSection = {
            tableId: table.id,
            type: table.type,
            title: table.description,
            detail: []
        };
        if (table.type === "GROUP") {
            section.groupIndex = groupIndex;
            section.showDescription = showDescription;
            section.title = table.description.replace(/\{index\}/g, String(groupIndex));
            if (parentSectionIndex !== undefined) section.parentSectionIndex = parentSectionIndex;
        }
        this.sections.push(section);

        if (table.type === "GROUP") {
            this.beginEvaluation(table.id, depth);
            this.evaluateReferences(table.additionalRolls, sectionIndex, depth, showDescription);
        } else {
            this.evaluateRegular(table, sectionIndex, depth, showDescription);
        }
    }

    /** Rolls a regular table and appends the matching entry's text before its references. */
    private evaluateRegular(table: RegularTable, sectionIndex: number, depth: number, showDescription: boolean): void {
        this.beginEvaluation(table.id, depth);
        const roll = rollDice(table.dice, this.random);
        const entry = table.entries.find(item => item.roll.from <= roll && roll <= item.roll.to);
        if (!entry) {
            throw new Error(`No result for roll ${roll} in table "${table.id}".`);
        }
        if (entry.text !== undefined) {
            const text = showDescription && table.description ? `${table.description}: ${entry.text}` : entry.text;
            this.sections[sectionIndex].detail.push(text);
        }
        this.evaluateReferences(entry.additionalRolls ?? [], sectionIndex, depth, showDescription);
    }

    /**
     * Evaluates references in order. A count is rolled once, then each repetition
     * independently evaluates the target. Groups create sections; other tables
     * append to the current section, even when the target is normally MAIN.
     */
    private evaluateReferences(
        rolls: AdditionalRoll[],
        sectionIndex: number,
        depth: number,
        inheritedDescription: boolean
    ): void {
        for (const reference of rolls) {
            const count = rollCount(reference.count, this.random);
            if (count === 0) continue;

            const table = this.getTable(reference.tableId);
            // Avoid entering a huge loop when the direct repetitions alone exceed the budget.
            if (count > this.maxEvaluations - this.evaluations) {
                throw new GeneratorLimitError("evaluations", table.id, this.maxEvaluations);
            }
            const showDescription = reference.showDescription ?? inheritedDescription;
            for (let index = 1; index <= count; index++) {
                if (table.type === "GROUP") {
                    this.generateIndependent(table, index, depth + 1, showDescription, sectionIndex);
                } else {
                    this.evaluateRegular(table, sectionIndex, depth + 1, showDescription);
                }
            }
        }
    }
}

/**
 * Generates all MAIN sections and any dependent results.
 * The input must first satisfy the structural JSON Schema. Semantic validation
 * runs automatically; legal recursion is permitted within execution limits.
 * @throws GeneratorValidationError or GeneratorLimitError if a run cannot complete.
 */
export function generateTables(data: GeneratorData, options: GenerationOptions = {}): GenerationResult {
    return new GeneratorRun(data, options).generateAll();
}

/**
 * Generates one independent MAIN or GROUP section and any dependent results.
 * Useful for rerolling a single card without changing other saved results.
 * Supply groupIndex to preserve the numbering of a GROUP instance.
 */
export function generateTableSection(
    data: GeneratorData,
    tableId: string,
    options: SectionGenerationOptions = {}
): GenerationResult {
    return new GeneratorRun(data, options).generateSection(tableId, options.groupIndex ?? 1, options.showDescription ?? false);
}
