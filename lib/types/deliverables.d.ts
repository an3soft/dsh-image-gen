import type { Context } from '@deepseek-ai/cordis';
interface GeneratedValueLike {
    savedTo?: unknown;
}
interface DeliverableExecution {
    callId?: unknown;
    agent?: {
        session: object;
    } | undefined;
}
interface Logger {
    warn(message: string): void;
}
export type ImageDeliverableNote = (exec: DeliverableExecution, values: readonly GeneratedValueLike[], prompts: readonly (string | undefined)[]) => void;
/** Register successful image files in the host's optional turn-deliverables feed. */
export declare function registerImageDeliverables(ctx: Context, logger: Logger): {
    note(exec: DeliverableExecution, values: readonly GeneratedValueLike[], prompts: readonly (string | undefined)[]): void;
};
export {};
