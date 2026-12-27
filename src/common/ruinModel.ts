/** A snapshot of one rolled property or building. The text is retained even if the source table changes. */
export interface RuinResult {
    kind: "property" | "building";
    sectionId: number;
    title: string;
    detail: string[];
}

/** An independently saved ruin. Images are stored as binary data, not remote URLs. */
export interface SavedRuin {
    id: string;
    name: string;
    results: RuinResult[];
    illustration?: Blob;
    updatedAt: number;
}

/** Copy the result text so editing a draft cannot change a saved snapshot. */
export function copyResults(results: RuinResult[]): RuinResult[] {
    return results.map(result => ({...result, detail: [...result.detail]}));
}

// This in-memory handoff is consumed once when the generator route opens.
let draft: SavedRuin | undefined;
export function queueRuinForEditing(ruin: SavedRuin): void {
    draft = {...ruin, results: copyResults(ruin.results)};
}
export function takeRuinForEditing(): SavedRuin | undefined {
    const ruin = draft;
    draft = undefined;
    return ruin;
}

/** Pick the first unused default name without changing existing or custom names. */
export function nextRuinName(ruins: Pick<SavedRuin, 'name'>[]): string {
    const names = new Set(ruins.map(ruin => ruin.name.trim().toLowerCase()));
    let number = 1;
    while (names.has(`ruin #${number}`)) number++;
    return `Ruin #${number}`;
}
