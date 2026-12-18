export declare const UPSTREAM_TIMEOUT_HINT = "\u0410\u043F\u0441\u0442\u0440\u0438\u043C \u043C\u043E\u0433 \u0443\u0436\u0435 \u0441\u043F\u0438\u0441\u0430\u0442\u044C \u0441\u0440\u0435\u0434\u0441\u0442\u0432\u0430 \u0438\u043B\u0438 \u0432\u0441\u0451 \u0435\u0449\u0451 \u0433\u0435\u043D\u0435\u0440\u0438\u0440\u0443\u0435\u0442; \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0432 \u043F\u0430\u043D\u0435\u043B\u0438 \u043F\u0440\u043E\u0432\u0430\u0439\u0434\u0435\u0440\u0430";
export declare class GenerationTimeoutError extends Error {
    constructor(timeoutMs: number);
}
export declare function withGenerationTimeout<T>(timeoutMs: number, signal: AbortSignal, operation: (signal: AbortSignal) => Promise<T>): Promise<T>;
