import { type Editor, type TLAssetId, type TLCreateShapePartial, type TLImageShape, type TLShapeId } from 'tldraw';
import type { ImageAttachmentRef } from '@deepseek-ai/dsh-attachment';
import { type StudioProvider, type StudioProviderProfile } from '../../shared.js';
export interface CanvasEraseForm {
    provider: StudioProvider;
    channel?: string | undefined;
    model: string;
    quality: string;
    resolution: string;
    generationQuality: string;
}
export interface CanvasEraseTarget {
    profile: StudioProviderProfile;
    form: CanvasEraseForm;
    workspaceId?: string | undefined;
    workspacePath?: string | undefined;
}
export interface CanvasEraseContextValue {
    lang: 'ru' | 'en';
    editTarget?: CanvasEraseTarget | undefined;
    editTargetRef: {
        current: CanvasEraseTarget | undefined;
    };
    sessionActive: boolean;
    setSessionActive: (active: boolean) => void;
}
export declare const CanvasEraseTargetContext: import("react").Context<CanvasEraseContextValue>;
/** End any erase interaction before a canvas-owned clear deletes the document. */
export declare function notifyCanvasEraseClear(editor: Editor): void;
export declare function parseStudioGeneratePayload(value: unknown): {
    attachment: ImageAttachmentRef;
} | {
    error: string;
} | null;
export declare function parseCanvasUploadPayload(value: unknown): {
    attachment: ImageAttachmentRef;
} | null;
/** Stop this caller waiting on cancellation while the shared attachment request continues for other consumers. */
export declare function waitWithAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T>;
export declare function canvasCommitBlocker(shape: TLImageShape | undefined, sourceAssetId: TLAssetId): 'changed' | 'locked' | null;
/** Replacement follows gallery landings' deterministic shape id so the old gallery item can land independently. */
export declare function canvasEditedImageShape(options: {
    shape: TLImageShape;
    galleryId: string;
    assetId: TLAssetId;
    attachmentId: string;
    name: string;
}): TLCreateShapePartial<TLImageShape> & {
    id: TLShapeId;
};
export declare function CanvasEraseInFront(): import("react").JSX.Element | null;
