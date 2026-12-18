/** DashScope Qwen Image / Wan 2.7 image generation and editing adapter. */
import type { ImageAttachmentRef, ImageMediaType } from '@deepseek-ai/dsh-attachment';
import { type WithProviderTransport } from './provider-transport.js';
export interface DashScopeImageOptions extends WithProviderTransport {
    apiKey: string;
    endpoint: string;
    model: string;
    prompt: string;
    size?: string;
    watermark?: boolean;
    maxBytes: number;
    strictImageDownloads?: boolean;
    signal?: AbortSignal;
}
export interface DashScopeEditOptions extends DashScopeImageOptions {
    sourceImages: Array<{
        data: Uint8Array;
        mediaType: ImageMediaType;
    }>;
}
export declare function generateDashScopeImage(options: DashScopeImageOptions): Promise<{
    data: Uint8Array;
    mediaType: ImageAttachmentRef['mediaType'];
}>;
export declare function editDashScopeImage(options: DashScopeEditOptions): Promise<{
    data: Uint8Array;
    mediaType: ImageAttachmentRef['mediaType'];
}>;
