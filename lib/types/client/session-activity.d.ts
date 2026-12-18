import type { LocaleService } from './gallery-view.js';
export type SessionPanelActivityStatus = 'running' | 'attention' | 'waiting' | 'done' | 'failed' | 'canceled' | 'inactive';
export interface SessionPanelActivityItem {
    id: string;
    status: SessionPanelActivityStatus;
    text: string;
    time?: number | string | null;
    details?: {
        title?: string | null;
        statusText?: string;
        description?: readonly string[];
    };
}
export interface ObservableSnapshot<T> {
    getSnapshot(): T;
    subscribe(listener: () => void): () => void;
}
export interface SessionPanelActivity {
    id: string;
    title(): string;
    order?: number;
    observe(sessionId: string): ObservableSnapshot<readonly SessionPanelActivityItem[]>;
}
export interface SessionPanelActivities {
    register(activity: SessionPanelActivity): () => void;
}
interface EventEnvelope {
    readonly type: string;
    readonly seq: number;
    readonly time?: number | string | null;
    readonly data: Record<string, unknown>;
}
interface EventEntry {
    readonly type: string;
    readonly event: EventEnvelope;
}
interface EventSource {
    getSnapshot(): {
        readonly entries: readonly EventEntry[];
    };
    subscribe(listener: () => void): () => void;
}
/** Small runtime face of the client sessions service; 0.2 hosts lack the panel consumer, not this reader. */
export interface ActivitySessions {
    list: {
        subscribe(listener: () => void): () => void;
    };
    binding(id: string): {
        eventSource: EventSource;
    } | undefined;
}
export type ImageActivityTextKey = 'generate_image' | 'generate_images' | 'edit_image' | 'decompose_image_layers' | 'title';
export type ImageActivityText = (key: ImageActivityTextKey) => string;
export declare function imageActivityText(lang: 'ru' | 'en'): ImageActivityText;
/** Project image tool calls from session-log entries into session-panel activity rows. */
export declare function imageGenerationItems(entries: readonly EventEntry[], t: ImageActivityText): SessionPanelActivityItem[];
/** Create the optional DSH 0.3 session-panel activity for chat image generation. */
export declare function createImageGenerationActivity(options: {
    sessions: ActivitySessions;
    locale?: LocaleService | undefined;
}): SessionPanelActivity;
/** Register the activity with a probed optional host service; absent or incompatible services no-op. */
export declare function registerImageGenerationActivity(service: SessionPanelActivities | undefined, activity: SessionPanelActivity): () => void;
export {};
