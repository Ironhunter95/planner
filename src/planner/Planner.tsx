"use client";

import { memo, useEffect, useRef, useState } from "react";
import { Logo } from "./Logo";
import { startPlanner } from "./engine";
import { starter } from "./starter";
import { createStore, type Store } from "./store";

const ICONS: Record<string, React.ReactNode> = {
  Today: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></>,
  Week: <path d="M5 6v12M9.7 6v12M14.3 6v12M19 6v12" />,
  Calendar: <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M8.5 3v4M15.5 3v4" /><circle cx="12" cy="15" r="1.4" /></>,
  Tasks: <path d="M4 7l1.8 1.8L9 5.5M4 16l1.8 1.8L9 14.5M12.5 7.5H20M12.5 16.5H20" />,
  Life: <path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.4 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z" />,
  Year: <>{[6, 12, 18].flatMap((y) => [6, 12, 18].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.3" />))}</>,
  Ideas: <path d="M9 18.5h6M10 21h4M8.5 15.5a6 6 0 117 0c-.6.5-.9 1-.9 1.5H9.4c0-.5-.3-1-.9-1.5z" />,
};

/** Rendered once and never again: engine.js owns what happens inside. */
const Shell = memo(function Shell() {
  return (
    <>
      <aside>
        <Logo />
        <nav aria-label="Views">
          <i id="pill" />
          {Object.entries(ICONS).map(([name, icon], i) => (
            <a key={name} href={`#${name.toLowerCase()}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true">{icon}</svg>
              <span>{name}</span>
              <kbd aria-hidden="true">{i + 1}</kbd>
            </a>
          ))}
        </nav>
        <p className="keys"><kbd>←</kbd><kbd>→</kbd> day <kbd>T</kbd> today</p>
        <p id="save" role="status" />
      </aside>
      <div className="page">
        <header id="top"><div className="head"><h1>My 2027 planner</h1></div></header>
        <main id="main">
          <p id="load">
            <i className="bd hi" /><i className="bd talk" /><i className="bd lo" /><i className="bd hi" /><i className="bd talk" />
            <span>Opening your planner…</span>
          </p>
        </main>
      </div>
      <div id="tip" aria-hidden="true" />
      <div id="toast" role="status" hidden><span /><button id="undo">Undo</button></div>
    </>
  );
});

async function importPlanner(body: string) {
  const r = await fetch("/api/import", { method: "POST", headers: { "Content-Type": "application/json" }, body });
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "The file could not be loaded.");
}

const pickFile = () =>
  new Promise<string | null>((done) => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = "application/json,.json";
    i.onchange = async () => done((await i.files?.[0]?.text()) ?? null);
    i.oncancel = () => done(null);
    i.click();
  });

export function Planner() {
  const [empty, setEmpty] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const store = useRef<Store | null>(null);

  useEffect(() => {
    let ui: ReturnType<typeof startPlanner> | undefined;
    const db = createStore((s) => {
      if (s === "signedout") window.location.replace("/login");
      else ui?.status(s);
    });
    store.current = db;
    const open = () => {
      ui = startPlanner(db, account);
    };
    if (db.isLoaded() && !db.isEmpty()) open();
    void db.sync().then((ok) => {
      if (ui) return;
      if (db.isEmpty()) return setEmpty(true);
      if (db.isLoaded()) return open();
      const text = document.querySelector("#load span");
      if (!ok && text) text.textContent = "Your planner can't be reached. Check your connection, then reload.";
    });
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") void prepareOffline();
    return db.listen();

    async function account(action: "backup" | "restore" | "signout") {
      const sent = await db.sync();
      if (!sent) return window.alert("You need to be online for this.");
      if (action === "backup") return window.location.assign("/api/export");
      if (action === "restore") {
        const file = await pickFile();
        if (!file || !window.confirm("Replace everything in your planner with this backup?")) return;
        try {
          await importPlanner(file);
        } catch (e) {
          return window.alert((e as Error).message);
        }
        db.wipe();
        return window.location.reload();
      }
      await fetch("/api/logout", { method: "POST" });
      db.wipe();
      await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
      window.location.replace("/login");
    }
  }, []);

  async function begin(body: string | null) {
    if (!body) return;
    setBusy(true);
    setError("");
    try {
      await importPlanner(body);
      store.current?.wipe();
      window.location.reload();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  if (!empty) return <Shell />;
  return (
    <main className="gate">
      <div>
        <Logo />
        <h1>Bring your plan in</h1>
        <p>Choose your planner file (my-plan.json) to load your tasks, goals and progress.</p>
        <button className="go" disabled={busy} onClick={async () => begin(await pickFile())}>
          {busy ? "Loading your plan…" : "Choose my planner file"}
        </button>
        <button className="plain" disabled={busy} onClick={() => begin(JSON.stringify(starter))}>Start with an empty planner</button>
        {error && <p role="alert">{error}</p>}
      </div>
    </main>
  );
}

/** Registers the service worker and hands it the files this page used, so the next open works offline. */
async function prepareOffline() {
  try {
    await navigator.serviceWorker.register("/sw.js");
    const reg = await navigator.serviceWorker.ready;
    await new Promise((r) => setTimeout(r, 2500));
    const files = performance
      .getEntriesByType("resource")
      .map((e) => new URL(e.name))
      .filter((u) => u.origin === location.origin && u.pathname.startsWith("/_next/static/"))
      .map((u) => u.pathname + u.search);
    reg.active?.postMessage({ files: [...new Set(files)] });
  } catch (e) {
    console.warn("Offline use is not available", e);
  }
}
