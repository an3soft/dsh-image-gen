import type { ImageProvider } from './shared.js';
export type ProviderProxyMode = 'inherit' | 'direct' | 'proxy';
export type ProviderProxySettings = Partial<Record<ImageProvider, {
    mode: ProviderProxyMode;
    url?: string;
}>>;
/** Accept an endpoint only, never credentials, a URL path, or options. */
export declare function parseProxyEndpoint(value: string): URL;
