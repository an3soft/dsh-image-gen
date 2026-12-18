/** ImageData-compatible RGBA pixels. */
export interface RgbaImage {
    readonly width: number;
    readonly height: number;
    readonly data: Uint8ClampedArray;
}
/** One byte per pixel; any nonzero value counts as painted. */
export interface MaskPlane {
    readonly width: number;
    readonly height: number;
    readonly data: Uint8Array;
}
/** Default relative aspect-ratio tolerance. */
export declare const ASPECT_TOLERANCE = 0.02;
/** Result of comparing an output image aspect ratio with its source. */
export type AspectCheck = {
    ok: true;
} | {
    ok: false;
    ratioError: number;
};
/** ratioError = |(result.w/result.h) / (original.w/original.h) - 1|; ok when ratioError <= tolerance. */
export declare function checkAspect(original: {
    width: number;
    height: number;
}, result: {
    width: number;
    height: number;
}, tolerance?: number): AspectCheck;
/** Exact Euclidean distance (px) from each pixel to the nearest painted pixel: 0 on painted pixels, Infinity everywhere when nothing is painted. */
export declare function maskDistance(mask: MaskPlane): Float32Array;
/** Fill unpainted holes fully enclosed by painted pixels, using 4-connectivity. */
export declare function fillMaskHoles(mask: MaskPlane): MaskPlane;
/** Feather distance inside the painted mask, in pixels. */
export interface BlendRadii {
    feather: number;
}
/** feather = max(4, round(0.02 * min(w,h))). */
export declare function defaultBlendRadii(width: number, height: number): BlendRadii;
/** alpha = 0 outside the mask; inside it ramps from 0 at the boundary to 1 after feather pixels, multiplied by the mask coverage byte. */
export declare function blendAlpha(mask: MaskPlane, radii: BlendRadii): Float32Array;
/** Shift result colors inside the blend region so they meet the original at the boundary; returns a new image, alpha bytes untouched. */
export declare function matchBoundaryColor(original: RgbaImage, result: RgbaImage, distance: Float32Array, radii: BlendRadii): RgbaImage;
/** Returns new RGBA bytes. Where alpha === 0 the 4 original bytes are copied verbatim; elsewhere each of the 4 channels (RGB and A alike) = Math.round(a * result + (1 - a) * original). */
export declare function compositeMasked(original: RgbaImage, result: RgbaImage, alpha: Float32Array): Uint8ClampedArray;
