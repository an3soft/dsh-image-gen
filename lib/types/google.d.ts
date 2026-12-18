/** Google Gemini Interactions and opt-in generateContent adapters. */
import type { ImageMediaType } from '@deepseek-ai/dsh-attachment';
import type { AspectRatio, ImageSize } from './config.js';
import { type WithProviderTransport } from './provider-transport.js';
/** Image bytes returned before Attachment persistence. */
export interface GeneratedImage {
    data: Uint8Array;
    mediaType: ImageMediaType;
}
interface GoogleRequestBase extends WithProviderTransport {
    apiKey: string;
    endpoint: string;
    native?: boolean;
    model: string;
    aspectRatio: AspectRatio;
    imageSize: ImageSize;
    maxBytes: number;
    signal: AbortSignal;
    strictImageDownloads?: boolean;
}
/** Send one native Google text-to-image request. */
export declare function generateGoogleImage(input: GoogleRequestBase & {
    prompt: string;
}): Promise<GeneratedImage>;
/** Send one native Google image-editing request using already-resolved bytes. */
export declare function editGoogleImage(input: GoogleRequestBase & {
    prompt: string;
    sourceImages: Array<{
        data: Uint8Array;
        mediaType: ImageMediaType;
    }>;
}): Promise<GeneratedImage>;
/** The settings probe and model picker use the same base as image requests. */
export declare function googleModelsEndpoint(endpoint: string, native: boolean): string;
export {};
