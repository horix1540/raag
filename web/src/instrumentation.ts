/**
 * Server-side startup instrumentation.
 *
 * Node.js v25+ defines `globalThis.localStorage` as an experimental getter that
 * returns `{}` (without `.getItem`) when `--localstorage-file` is omitted,
 * causing Next.js dev/SSR tools that check `typeof localStorage !== "undefined"`
 * to crash with `TypeError: localStorage.getItem is not a function`.
 */
export function register() {
  if (typeof window === "undefined" && typeof globalThis !== "undefined") {
    const desc = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    // Only neutralize broken/stubbed server localStorage without breaking valid polyfills
    if (desc) {
      let needsReset = false;
      try {
        const current = (globalThis as { localStorage?: unknown }).localStorage;
        if (
          current !== undefined &&
          typeof (current as { getItem?: unknown }).getItem !== "function"
        ) {
          needsReset = true;
        }
      } catch {
        needsReset = true;
      }

      if (needsReset) {
        Object.defineProperty(globalThis, "localStorage", {
          value: undefined,
          configurable: true,
          writable: true,
        });
      }
    }
  }
}
