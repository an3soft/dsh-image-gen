/** Listening gate plus the callback/abort/timeout result. Both can reject. */
export interface LoopbackHandle {
    /** Resolves once the port is bound. Rejects if listen fails or the server is stopped first. */
    ready: Promise<void>;
    /**
     * Resolves after the callback is answered and the server has closed.
     * Rejects after abort, timeout, or listen failure, once the port is free.
     */
    done: Promise<{
        ok: true;
    }>;
}
/**
 * Listen on the redirect_uri's port and resolve when the provider calls back.
 * Rejects on port conflicts, abort, network errors, or when nothing arrives in time.
 */
export declare function startLoopback(options: {
    redirectUri: string;
    timeoutMs?: number;
    signal?: AbortSignal;
    onCode: (params: URLSearchParams) => Promise<string>;
}): LoopbackHandle;
