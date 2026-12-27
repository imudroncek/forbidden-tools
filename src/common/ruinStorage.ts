import { copyResults, RuinResult, SavedRuin } from './ruinModel';

const DATABASE = 'forbidden-tools-ruins';
const STORE = 'ruins';
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_BACKUP_BYTES = 100 * 1024 * 1024;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

/** Creates or opens the local database. No network connection is required. */
function openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE, {keyPath: 'id'});
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('Close other Forbidden Tools tabs and try again.'));
    });
}

/** Read or write one transaction; resolve only after the operation is committed. */
async function transaction<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const database = await openDatabase();
    try {
        return await new Promise<T>((resolve, reject) => {
            const tx = database.transaction(STORE, mode);
            const request = action(tx.objectStore(STORE));
            tx.oncomplete = () => resolve(request.result);
            tx.onerror = () => reject(tx.error || request.error);
            tx.onabort = () => reject(tx.error || new Error('Storage operation was cancelled.'));
        });
    } finally {
        database.close();
    }
}

export async function listRuins(): Promise<SavedRuin[]> {
    const ruins = await transaction<SavedRuin[]>('readonly', store => store.getAll());
    return ruins.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getRuin(id: string): Promise<SavedRuin | undefined> {
    return transaction('readonly', store => store.get(id));
}

export async function saveRuin(ruin: SavedRuin): Promise<void> {
    await transaction('readwrite', store => store.put(ruin));
}

export async function deleteRuin(id: string): Promise<void> {
    await transaction('readwrite', store => store.delete(id));
}

export function newRuin(name: string, results: RuinResult[]): SavedRuin {
    return {id: crypto.randomUUID(), name: name.trim(), results: copyResults(results), updatedAt: Date.now()};
}

/** Check supported formats, size and whether the browser can decode the file. */
export async function validateImage(image: Blob): Promise<void> {
    if (!IMAGE_TYPES.includes(image.type) || image.size === 0 || image.size > MAX_IMAGE_BYTES) {
        throw new Error('Choose a PNG, JPEG, WebP or GIF image up to 15 MB.');
    }
    const url = URL.createObjectURL(image);
    try {
        await new Promise<void>((resolve, reject) => {
            const picture = new Image();
            picture.onload = () => resolve();
            picture.onerror = () => reject(new Error('The image could not be opened.'));
            picture.src = url;
        });
    } finally {
        URL.revokeObjectURL(url);
    }
}

function toDataUrl(image: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(image);
    });
}

/** Produce a self-contained, versioned backup of all selected ruins. */
export async function exportRuins(ruins: SavedRuin[]): Promise<void> {
    const entries = await Promise.all(ruins.map(async ruin => ({
        ...ruin, illustration: ruin.illustration ? await toDataUrl(ruin.illustration) : undefined
    })));
    const file = new Blob([JSON.stringify({version: 1, ruins: entries}, null, 2)], {type: 'application/json'});
    if (file.size > MAX_BACKUP_BYTES) throw new Error('The backup exceeds 100 MB. Export ruins individually instead.');
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'forbidden-tools-ruins.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function isResult(value: unknown): value is RuinResult {
    if (!value || typeof value !== 'object') return false;
    const result = value as Partial<RuinResult>;
    return (result.kind === 'property' || result.kind === 'building') &&
        Number.isInteger(result.sectionId) && typeof result.title === 'string' &&
        Array.isArray(result.detail) && result.detail.every(text => typeof text === 'string');
}

/** Validate the whole backup first, then import as new ruins without overwriting existing ones. */
export async function importRuins(file: File): Promise<number> {
    if (file.size > MAX_BACKUP_BYTES) throw new Error('The backup exceeds 100 MB.');
    const backup = JSON.parse(await file.text());
    if (backup?.version !== 1 || !Array.isArray(backup.ruins)) throw new Error('Invalid ruin backup.');
    const ruins: SavedRuin[] = [];
    for (const entry of backup.ruins) {
        if (!entry || typeof entry.name !== 'string' || !entry.name.trim() ||
            !Array.isArray(entry.results) || !entry.results.length || !entry.results.every(isResult)) {
            throw new Error('The backup contains an invalid ruin.');
        }
        const ruin = newRuin(entry.name, entry.results);
        if (entry.illustration !== undefined) {
            const match = typeof entry.illustration === 'string' &&
                /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(entry.illustration);
            if (!match || match[2].length > MAX_IMAGE_BYTES * 4 / 3 + 4) {
                throw new Error('The backup contains an invalid illustration.');
            }
            const bytes = Uint8Array.from(atob(match[2]), char => char.charCodeAt(0));
            ruin.illustration = new Blob([bytes], {type: match[1]});
            await validateImage(ruin.illustration);
        }
        ruins.push(ruin);
    }
    const database = await openDatabase();
    try {
        await new Promise<void>((resolve, reject) => {
            const tx = database.transaction(STORE, 'readwrite');
            for (const ruin of ruins) tx.objectStore(STORE).add(ruin);
            tx.oncomplete = () => resolve();
            tx.onabort = () => reject(tx.error || new Error('Import cancelled.'));
            tx.onerror = () => reject(tx.error);
        });
    } finally {
        database.close();
    }
    return ruins.length;
}
