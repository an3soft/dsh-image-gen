/**
 * CSS.supports shim for tldraw's module-scope environment probe (#40, #172).
 *
 * @tldraw/editor's tlenv initialization runs at import time and calls
 * CSS.supports("color", "color(display-p3 1 1 1)") guarded only by
 * `typeof CSS !== "undefined"`. That throws "CSS.supports is not a function"
 * unless `supports` is callable. Two shapes show up in the wild:
 *
 * - a real CSS object that simply has no `supports` method, which can take one;
 * - a global `CSS` that cannot grow a method: a string written over the global
 *   (the #40 report), a non-extensible object, or a getter that is not a
 *   function. Assigning `supports` then does nothing, and the tldraw call
 *   still throws.
 *
 * This module must be the first import of the client entry so it evaluates
 * before any tldraw code. A callable `supports` is left alone. When the
 * current value cannot be patched, the global is replaced with a stand-in
 * whose `supports()` returns false. That is the same answer tldraw already
 * treats as "no P3", so the canvas drops to sRGB instead of aborting the
 * plugin load.
 */
/** Install a fallback `supports` on one object. Returns whether it is callable afterwards. */
export declare function ensureCssSupports(cssLike: {
    supports?: unknown;
}): boolean;
type CssScope = {
    CSS?: unknown;
};
/** Make the realm's `CSS.supports` callable before tldraw's probe runs. */
export declare function ensureGlobalCssSupports(scope?: CssScope): void;
export {};
