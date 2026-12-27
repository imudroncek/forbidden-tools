/** A number of table evaluations, fixed or calculated from a dice expression. */
export type RollCount = number | string;

/** An instruction to evaluate another table. */
export interface AdditionalRoll {
    tableId: string;
    count: RollCount;
    showDescription?: boolean;
}

/** An inclusive range of dice results. */
export interface RollRange {
    from: number;
    to: number;
}

/** A matching range outputs text, evaluates more tables, or does both. */
export interface GeneratorEntry {
    roll: RollRange;
    text?: string;
    additionalRolls?: AdditionalRoll[];
}

/** Fields shared by tables evaluated with a dice roll. */
interface RegularTableFields {
    id: string;
    dice: string;
    entries: GeneratorEntry[];
}

/** An automatically executed table with its own section title. */
export interface MainTable extends RegularTableFields {
    type: "MAIN";
    description: string;
}

/** A table called by a reference, with an optional result label. */
export interface SubTable extends RegularTableFields {
    type: "SUB";
    description?: string;
}

export type RegularTable = MainTable | SubTable;

/** A table that creates a section and evaluates all its references in order. */
export interface GroupTable {
    id: string;
    type: "GROUP";
    description: string;
    additionalRolls: AdditionalRoll[];
}

export type GeneratorTable = RegularTable | GroupTable;

/** Version 1 generator data, after structural JSON Schema validation. */
export interface GeneratorData {
    $schema?: string;
    schemaVersion: 1;
    id: string;
    name: string;
    tables: GeneratorTable[];
}
