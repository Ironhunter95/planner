/**
 * The planner's data on this device.
 * - Reads come from a local copy, so the app opens instantly and works offline.
 * - Edits go into an outbox first, then to the server. The outbox survives closing the app.
 * - Other devices' changes arrive when the app is opened, focused, or every 20 seconds.
 */
type Data = Record<string, unknown>;
type Op = { op: "merge" | "delete"; c: string; id: string; data?: Data };
type Row = { c: string; id: string; data: Data; deleted: boolean; rev: number };
type Snap = { metadata: { fromCache: boolean }; docs: { id: string; data: () => Data }[] };
export type Status = "saved" | "local" | "signedout";

const CACHE = "planner.cache.v1";
const OUTBOX = "planner.outbox.v1";
const read = <T,>(k: string, fallback: T): T => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
};

/** Postgres returns fields in its own order, so compare documents with sorted keys. */
const stable = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(stable).join()}]`
    : v && typeof v === "object"
      ? `{${Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${k}:${stable(x)}`).join()}}`
      : JSON.stringify(v) ?? "null";

export function createStore(onStatus: (s: Status) => void) {
  const cache = read<{ since: number; loaded: boolean; docs: Record<string, Data> }>(CACHE, { since: 0, loaded: false, docs: {} });
  let outbox = read<Op[]>(OUTBOX, []);
  const listeners = new Map<string, Set<(s: Snap) => void>>();
  let sending: Promise<boolean> | null = null;
  let pulling: Promise<boolean> | null = null;

  const persist = (k: string, v: unknown) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  };

  /** Server copy plus edits that are still waiting to be sent. */
  const view = (c: string) => {
    const out: Record<string, Data> = {};
    for (const [k, v] of Object.entries(cache.docs)) if (k.startsWith(c + "/")) out[k.slice(c.length + 1)] = v;
    for (const o of outbox) {
      if (o.c !== c) continue;
      if (o.op === "delete") delete out[o.id];
      else out[o.id] = { ...out[o.id], ...o.data };
    }
    return out;
  };
  const emit = (c: string) => {
    const docs = Object.entries(view(c)).map(([id, d]) => ({ id, data: () => d }));
    listeners.get(c)?.forEach((f) => f({ metadata: { fromCache: false }, docs }));
  };

  async function call(path: string, init?: RequestInit) {
    const r = await fetch(path, { ...init, signal: AbortSignal.timeout(15000) });
    if (r.status === 401) onStatus("signedout");
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }

  /** Sends the outbox in order. Resolves true once the server has everything. */
  function send(): Promise<boolean> {
    return (sending ??= (async () => {
      if (pulling) await pulling;
      try {
        while (outbox.length) {
          const batch = outbox.slice(0, 200);
          await call("/api/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ops: batch }) });
          for (const o of batch) {
            const k = `${o.c}/${o.id}`;
            if (o.op === "delete") delete cache.docs[k];
            else cache.docs[k] = { ...cache.docs[k], ...o.data };
          }
          outbox = outbox.slice(batch.length);
          persist(CACHE, cache);
          persist(OUTBOX, outbox);
        }
        onStatus("saved");
        return true;
      } catch {
        if (outbox.length) onStatus("local");
        return false;
      } finally {
        sending = null;
      }
    })());
  }

  function pull(): Promise<boolean> {
    return (pulling ??= (async () => {
      if (sending) await sending;
      try {
        // Step back a little so a change saved at the same moment on another device is never missed.
        const from = cache.since > 50 ? cache.since - 50 : 0;
        const { rows, last } = (await call(`/api/sync?since=${from}`)) as { rows: Row[]; last: number };
        const touched = new Set<string>();
        if (from === 0) {
          const fresh = new Set(rows.map((r) => `${r.c}/${r.id}`));
          for (const k of Object.keys(cache.docs)) if (!fresh.has(k)) { delete cache.docs[k]; touched.add(k.split("/")[0]); }
        }
        for (const r of rows) {
          const k = `${r.c}/${r.id}`;
          if (r.deleted) {
            if (k in cache.docs) { delete cache.docs[k]; touched.add(r.c); }
          } else if (stable(cache.docs[k] ?? null) !== stable(r.data)) {
            cache.docs[k] = r.data;
            touched.add(r.c);
          }
        }
        const first = !cache.loaded;
        cache.since = last;
        cache.loaded = true;
        persist(CACHE, cache);
        (first ? [...listeners.keys()] : [...touched]).forEach(emit);
        return true;
      } catch {
        return false;
      } finally {
        pulling = null;
      }
    })());
  }

  const sync = async () => {
    if (outbox.length && !(await send())) return false;
    return pull();
  };

  async function write(op: Op) {
    outbox.push(op);
    const kept = persist(OUTBOX, outbox);
    if (await send()) return;
    // Another send may have been running when this edit was added.
    if (outbox.includes(op) && !(await send()) && !kept) throw new Error("not saved");
  }

  return {
    sync,
    isEmpty: () => cache.loaded && !Object.keys(cache.docs).length && !outbox.length,
    isLoaded: () => cache.loaded,
    waiting: () => outbox.length,
    doc(path: string) {
      const [c, id] = path.split("/");
      return {
        set: (data: Data) => write({ op: "merge", c, id, data }),
        update: (data: Data) => write({ op: "merge", c, id, data }),
        delete: () => write({ op: "delete", c, id }),
      };
    },
    collection(c: string) {
      return {
        onSnapshot(f: (s: Snap) => void) {
          if (!listeners.has(c)) listeners.set(c, new Set());
          listeners.get(c)!.add(f);
          if (cache.loaded) queueMicrotask(() => emit(c));
        },
      };
    },
    listen() {
      const go = () => document.visibilityState === "visible" && void sync();
      const timer = setInterval(go, 20000);
      document.addEventListener("visibilitychange", go);
      window.addEventListener("online", go);
      window.addEventListener("focus", go);
      return () => {
        clearInterval(timer);
        document.removeEventListener("visibilitychange", go);
        window.removeEventListener("online", go);
        window.removeEventListener("focus", go);
      };
    },
    wipe() {
      localStorage.removeItem(CACHE);
      localStorage.removeItem(OUTBOX);
    },
  };
}

export type Store = ReturnType<typeof createStore>;
