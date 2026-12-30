export type RGB = [number, number, number];
export type RGBA = [number, number, number, number];

/** Read the rgb/rgba formats returned by getComputedStyle. */
export function parseComputedColor(value: string): RGBA | undefined {
    const match = value.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/);
    if (!match) return undefined;
    return [Number(match[1]), Number(match[2]), Number(match[3]), match[4] === undefined ? 1 : Number(match[4])];
}

/** Composite a translucent page tint over the sampled background color. */
export function blendColor(image: RGB, overlay: RGBA): RGB {
    return [0, 1, 2].map(channel => Math.round(image[channel] * (1 - overlay[3]) + overlay[channel] * overlay[3])) as RGB;
}

export function toHex(color: RGB): string {
    return '#' + color.map(channel => Math.round(Math.max(0, Math.min(255, channel))).toString(16).padStart(2, '0')).join('');
}

/** Calculate the upper strip of the centered, cover-sized background actually in view. */
export function coverTopStrip(imageWidth: number, imageHeight: number, viewportWidth: number, viewportHeight: number) {
    const scale = Math.max(viewportWidth / imageWidth, viewportHeight / imageHeight);
    const width = viewportWidth / scale;
    const height = viewportHeight / scale;
    return {x: (imageWidth - width) / 2, y: (imageHeight - height) / 2, width, height: Math.min(height, Math.max(1, height * .035))};
}
