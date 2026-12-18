import type { StudioGenerateRequest, StudioProvider, StudioProviderProfile } from '../shared.js';
import { type MaskPlane, type RgbaImage } from './mask-composite.js';
/** Prompt sent with the red-marked erase input. */
export declare const ERASE_PROMPT = "\u041D\u0430 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0438 \u0435\u0441\u0442\u044C \u043F\u043E\u043B\u0443\u043F\u0440\u043E\u0437\u0440\u0430\u0447\u043D\u0430\u044F \u043A\u0440\u0430\u0441\u043D\u0430\u044F \u043C\u0435\u0442\u043A\u0430. \u0423\u0434\u0430\u043B\u0438\u0442\u0435 \u043E\u0431\u044A\u0435\u043A\u0442\u044B \u0432 \u043E\u0431\u043B\u0430\u0441\u0442\u0438, \u043F\u043E\u043A\u0440\u044B\u0442\u043E\u0439 \u043A\u0440\u0430\u0441\u043D\u043E\u0439 \u043C\u0435\u0442\u043A\u043E\u0439, \u0443\u0431\u0435\u0440\u0438\u0442\u0435 \u0441\u0430\u043C\u0443 \u043C\u0435\u0442\u043A\u0443 \u0438 \u0435\u0441\u0442\u0435\u0441\u0442\u0432\u0435\u043D\u043D\u043E \u0437\u0430\u043F\u043E\u043B\u043D\u0438\u0442\u0435 \u044D\u0442\u0443 \u043E\u0431\u043B\u0430\u0441\u0442\u044C \u043E\u043A\u0440\u0443\u0436\u0430\u044E\u0449\u0438\u043C \u0444\u043E\u043D\u043E\u043C. \u0412\u0441\u0451 \u043E\u0441\u0442\u0430\u043B\u044C\u043D\u043E\u0435 \u0432 \u043A\u0430\u0434\u0440\u0435 \u2014 \u0441\u043E\u0434\u0435\u0440\u0436\u0438\u043C\u043E\u0435, \u043A\u043E\u043C\u043F\u043E\u0437\u0438\u0446\u0438\u044F \u0438 \u0440\u0430\u0437\u043C\u0435\u0440\u044B \u2014 \u0434\u043E\u043B\u0436\u043D\u043E \u043E\u0441\u0442\u0430\u0442\u044C\u0441\u044F \u043F\u043E\u043B\u043D\u043E\u0441\u0442\u044C\u044E \u043D\u0435\u0438\u0437\u043C\u0435\u043D\u043D\u044B\u043C.";
/** Maximum accepted length of one local redraw instruction. */
export declare const REDRAW_MAX_CHARS = 500;
/** Whether an upstream error came from a channel safety or content-policy rejection. */
export declare function isSafetyRejection(message: string): boolean;
/** Build the prompt sent with one red-marked local redraw input. */
export declare function redrawPrompt(instruction: string): string;
/** Convert exported alpha coverage into a painted mask plane. */
export declare function maskFromAlpha(image: RgbaImage): MaskPlane;
/** Paint a translucent red overlay into painted pixels and copy everything else verbatim. */
export declare function markImage(original: RgbaImage, mask: MaskPlane): Uint8ClampedArray;
/** Pick a matching fixed aspect ratio; use the provider's automatic mode only when no fixed ratio matches. */
export declare function pickEditRatio(ratioOptions: readonly string[], width: number, height: number): string | undefined;
/** Validation result for one masked edit request. */
export type MaskEditRequestResult = {
    ok: true;
    request: StudioGenerateRequest;
} | {
    ok: false;
    reason: 'editing-unsupported' | 'ratio-unsupported';
};
/** Build the provider edit request for one red-marked masked edit input. */
export declare function buildMaskEditRequest(profile: StudioProviderProfile, form: {
    provider: StudioProvider;
    channel?: string | undefined;
    model: string;
    quality: string;
    resolution: string;
    generationQuality: string;
}, image: {
    width: number;
    height: number;
}, markedPngBase64: string, prompt: string): MaskEditRequestResult;
