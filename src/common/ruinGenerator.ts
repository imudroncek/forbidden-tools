import bundledRuins from "../../external/ruins.v1.json" with {type: "json"};
import { readGeneratorData } from "./generatorData.ts";
import { generateTables, generateTableSection } from "./generatorEngine.ts";
import type { GeneratedSection, GenerationOptions } from "./generatorEngine.ts";
import type { AdditionalRoll, GeneratorData } from "./generatorModel.ts";
import type { RuinResult } from "./ruinModel.ts";

/** The current ruin cards, saved backups and illustration prompts use these legacy IDs. */
const propertyIds = new Map<string, number>([
    ["ruin-discovery", 0],
    ["time-since-discovery", 1],
    ["original-purpose", 2],
    ["ruin-peculiarities", 4],
    ["ruin-size", 5]
]);
const sizeId = "ruin-size";
const buildingId = "building";
const legacyBuildingId = 6;

export const RUIN_DATA_URL = "https://raw.githubusercontent.com/imudroncek/forbidden-tools/refs/heads/master/external/ruins.v1.json";

/**
 * Checks the compatibility contract of the existing ruin editor and save format.
 * The generic engine accepts other generators; this adapter handles the original
 * five property cards and a building list owned by the size card.
 */
export function readRuinData(value: unknown): GeneratorData {
    const data = readGeneratorData(value);
    if (data.id !== "ruins") throw new Error("Expected ruin generator data.");

    const mainTables = data.tables.filter(table => table.type === "MAIN");
    const groupTables = data.tables.filter(table => table.type === "GROUP");
    if (mainTables.length !== propertyIds.size || mainTables.some(table => !propertyIds.has(table.id)) ||
        groupTables.length !== 1 || groupTables[0].id !== buildingId) {
        throw new Error("The ruin tables are incompatible with the saved ruin format.");
    }

    // The existing save format has one numbered building list per ruin. Other
    // GROUP arrangements are legal in generic generators, but not in this adapter.
    const checkReferences = (rolls: AdditionalRoll[], isSize: boolean): void => {
        if (rolls.some(roll => roll.tableId === sizeId)) {
            throw new Error("The size table must be an independent ruin property.");
        }
        const buildingRolls = rolls.filter(roll => roll.tableId === buildingId);
        if (buildingRolls.length > (isSize ? 1 : 0) || buildingRolls.some(roll => roll.showDescription === true)) {
            throw new Error("The ruin building group can be referenced only by a size entry, at most once and without an inherited label.");
        }
    };
    for (const table of data.tables) {
        if (table.type === "GROUP") {
            checkReferences(table.additionalRolls, false);
        } else {
            for (const entry of table.entries) {
                checkReferences(entry.additionalRolls ?? [], table.id === sizeId);
            }
        }
    }
    return data;
}

/** A validated bundled copy is always available, including offline. */
export const bundledRuinData = readRuinData(bundledRuins);

/** Remote data is either usable in full or discarded in favor of the bundled data. */
export interface RuinDataLoad {
    data: GeneratorData;
    source: "remote" | "bundled";
    error?: unknown;
}

/**
 * Refreshes the ruin tables with the same five-second timeout as the old editor.
 * A failed request, malformed JSON or incompatible dataset never replaces the fallback.
 */
export async function loadRuinData(request: typeof fetch = fetch): Promise<RuinDataLoad> {
    try {
        const response = await request(RUIN_DATA_URL, {signal: AbortSignal.timeout(5000)});
        if (!response.ok) throw new Error("Could not load ruin tables.");
        const data = readRuinData(await response.json());
        return {data, source: "remote"};
    } catch (error) {
        return {data: bundledRuinData, source: "bundled", error};
    }
}

/** Converts generic sections into the existing, unchanged saved ruin format. */
function toRuinResults(sections: GeneratedSection[]): RuinResult[] {
    return sections.map(section => {
        if (section.type === "GROUP" && section.tableId === buildingId) {
            return {kind: "building", sectionId: legacyBuildingId, title: section.title, detail: [...section.detail]};
        }
        const sectionId = propertyIds.get(section.tableId);
        if (section.type !== "MAIN" || sectionId === undefined) {
            throw new Error(`Unsupported ruin result table "${section.tableId}".`);
        }
        return {kind: "property", sectionId, title: section.title, detail: [...section.detail]};
    });
}

/** Generates all ruin cards using the generic engine. */
export function generateRuinResults(data: GeneratorData, options: GenerationOptions = {}): RuinResult[] {
    return toRuinResults(generateTables(data, options).sections);
}

/**
 * Rerolls one existing card. Size rerolls replace its dependent building list.
 * All other cards and their stored text are retained. The input is never edited.
 */
export function rerollRuinResult(
    data: GeneratorData, results: RuinResult[], index: number, options: GenerationOptions = {}
): RuinResult[] {
    const selected = results[index];
    if (!selected) throw new Error("The selected ruin card no longer exists.");

    if (selected.kind === "building") {
        const groupIndex = results.slice(0, index + 1).filter(result => result.kind === "building").length;
        const replacement = toRuinResults(generateTableSection(data, buildingId, {...options, groupIndex}).sections);
        return [...results.slice(0, index), ...replacement, ...results.slice(index + 1)];
    }

    const tableId = [...propertyIds].find(([, legacyId]) => legacyId === selected.sectionId)?.[0];
    if (!tableId) throw new Error("This saved property cannot be rerolled with the current ruin tables.");
    const replacement = toRuinResults(generateTableSection(data, tableId, options).sections);

    if (tableId === sizeId) {
        const properties = results.filter(result => result.kind !== "building");
        const propertyIndex = properties.indexOf(selected);
        properties.splice(propertyIndex, 1, ...replacement);
        return properties;
    }

    return [...results.slice(0, index), ...replacement, ...results.slice(index + 1)];
}
