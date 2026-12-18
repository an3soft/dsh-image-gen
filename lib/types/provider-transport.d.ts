import { type ProviderProxySettings } from './proxy-settings.js';
import type { ImageProvider } from './shared.js';
export interface ProviderTransport {
    fetch: typeof fetch;
    proxied: boolean;
}
export interface WithProviderTransport {
    transport?: ProviderTransport | undefined;
}
export declare function providerTransport(settings: ProviderProxySettings | undefined, provider: ImageProvider): ProviderTransport | undefined;
/** Strict downloads pin a validated destination using node:https, which cannot use these dispatchers. */
export declare function assertStrictDownloadTransport(transport: ProviderTransport | undefined): void;
