"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Failure } from "./operations";

export type SaveState =
  | { kind: "saved"; at: Date | null } | { kind: "dirty" } | { kind: "saving" } | { kind: "error"; status: number }
  | { kind: "conflict" } | { kind: "archived" } | { kind: "tooLarge" } | { kind: "session" };
type Persist = (json: string) => Promise<{ ok: true } | Failure>;

const DEBOUNCE = 1500, MAX_WAIT = 10_000;
/** States where automatic saving stops until the person acts. */
const stopped = (kind: SaveState["kind"]) => ["conflict", "archived", "tooLarge", "session"].includes(kind);

/**
 * Debounced autosave with a single request in flight. It saves 1.5 s after the last change, at
 * the latest 10 s after the first unsaved change, when the page is hidden and before navigation.
 */
export function useAutosave({ serialize, persist, enabled, leaveMessage }: {
  serialize: () => string; persist: Persist; enabled: boolean; leaveMessage: string;
}) {
  const [state, setState] = useState<SaveState>({ kind: "saved", at: null });
  const current = useRef(state), baseline = useRef<string | null>(null), inFlight = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), firstChange = useRef<number | null>(null);
  const attempts = useRef(0), leaving = useRef(false);
  const rejected = useRef<string | null>(null);
  const update = useCallback((next: SaveState) => { current.current = next; setState(next); }, []);
  const serializeRef = useRef(serialize), persistRef = useRef(persist);
  const scheduleRef = useRef<(delay?: number) => void>(() => {});
  useEffect(() => { serializeRef.current = serialize; persistRef.current = persist; });

  const pending = useCallback(() => baseline.current !== null && serializeRef.current() !== baseline.current, []);

  const run = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    while (inFlight.current) await inFlight.current;
    if (!enabled || stopped(current.current.kind)) return !pending();
    const json = serializeRef.current();
    // A validation rejection is deterministic. Blur, visibility and queued flushes must not
    // resend it; a different document can be tried without discarding the person's edits.
    if (json === rejected.current) return false;
    rejected.current = null;
    if (json === baseline.current) {
      firstChange.current = null;
      if (current.current.kind !== "saved") update({ kind: "saved", at: new Date() });
      return true;
    }
    update({ kind: "saving" });
    const attempt = (async () => {
      const result = await persistRef.current(json);
      if (result.ok) {
        rejected.current = null;
        baseline.current = json;
        attempts.current = 0;
        if (serializeRef.current() !== json) { update({ kind: "dirty" }); scheduleRef.current(); }
        else { firstChange.current = null; update({ kind: "saved", at: new Date() }); }
        return true;
      }
      if (result.status === 409) update(result.code === "archived" ? { kind: "archived" } : { kind: "conflict" });
      else if (result.status === 413) update({ kind: "tooLarge" });
      else if (result.status === 401 || result.status === 403) update({ kind: "session" });
      else {
        update({ kind: "error", status: result.status });
        // Network and server failures are retried with an increasing delay.
        if (result.status === 422) {
          rejected.current = json;
          clearTimeout(timer.current);
          if (serializeRef.current() !== json) scheduleRef.current();
        } else scheduleRef.current(Math.min(30_000, 3000 * 2 ** attempts.current++));
      }
      return false;
    })();
    inFlight.current = attempt;
    try { return await attempt; } finally { inFlight.current = null; }
  }, [enabled, pending, update]);

  const schedule = useCallback((delay?: number) => {
    clearTimeout(timer.current);
    const since = firstChange.current ?? Date.now();
    timer.current = setTimeout(() => void run(), delay ?? Math.max(0, Math.min(DEBOUNCE, since + MAX_WAIT - Date.now())));
  }, [run]);
  useEffect(() => { scheduleRef.current = schedule; }, [schedule]);

  const markDirty = useCallback(() => {
    if (!enabled || baseline.current === null || stopped(current.current.kind)) return;
    if (serializeRef.current() === rejected.current) return;
    rejected.current = null;
    attempts.current = 0;
    firstChange.current ??= Date.now();
    if (current.current.kind !== "saving") update({ kind: "dirty" });
    schedule();
  }, [enabled, schedule, update]);

  /** Accept the given document as saved, after loading or after resolving a conflict. */
  const reset = useCallback((json: string, next: SaveState = { kind: "saved", at: null }) => {
    baseline.current = json;
    rejected.current = null;
    firstChange.current = null;
    update(next);
  }, [update]);

  useEffect(() => {
    const hidden = () => { if (document.visibilityState === "hidden") void run(); };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (leaving.current || (!pending() && current.current.kind !== "saving")) return;
      event.preventDefault();
      event.returnValue = "";
    };
    // Internal links wait for the save; if it fails, the person decides whether to leave.
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
      if (!pending() && current.current.kind !== "saving") return;
      event.preventDefault();
      void run().then(ok => {
        if (ok || window.confirm(leaveMessage)) { leaving.current = true; location.assign(url); }
      });
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", click, true);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", click, true);
      clearTimeout(timer.current);
    };
  }, [leaveMessage, pending, run]);

  /** Leave without the unsaved-changes prompt, after an explicit choice. */
  const leave = useCallback((href: string) => { leaving.current = true; location.assign(href); }, []);
  return { state, markDirty, flush: run, reset, pending, leave, setState: update };
}
