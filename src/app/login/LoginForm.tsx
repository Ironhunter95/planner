"use client";

import { useState, type FormEvent } from "react";
import { Logo } from "@/planner/Logo";

export function LoginForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = new FormData(e.currentTarget).get("password");
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (r.ok) return void window.location.replace("/");
      setError(((await r.json()) as { error?: string }).error ?? "Something went wrong. Try again.");
    } catch {
      setError("You seem to be offline. Try again when you're connected.");
    }
    setBusy(false);
  }

  return (
    <main className="gate">
      <div>
        <Logo />
        <h1>Open your year</h1>
        <form onSubmit={submit}>
          <label>
            Password
            <input name="password" type="password" autoComplete="current-password" required autoFocus />
          </label>
          <button className="go" disabled={busy}>{busy ? "Opening…" : "Open my planner"}</button>
          {error && <p role="alert">{error}</p>}
        </form>
      </div>
    </main>
  );
}
