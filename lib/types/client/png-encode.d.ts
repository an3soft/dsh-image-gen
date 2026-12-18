import type { RgbaImage } from './mask-composite.js';
/** Encode RGBA bytes directly as an 8-bit RGBA PNG, without Canvas2D premultiplied-alpha conversion. */
export declare function encodeRgbaPng(image: RgbaImage): Promise<Uint8Array<ArrayBuffer>>;
