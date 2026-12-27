import "server-only";
import { signedIn } from "./auth";

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Rejects requests started by another website. */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

/** Wraps a private endpoint: checks the login and hides server errors from the caller. */
export const guarded =
  (fn: (req: Request) => Promise<Response>) =>
  async (req: Request): Promise<Response> => {
    try {
      if (!sameOrigin(req)) return json({ error: "Wrong origin" }, 403);
      if (!(await signedIn())) return json({ error: "Not signed in" }, 401);
      return await fn(req);
    } catch (e) {
      console.error(e);
      return json({ error: "Server error" }, 500);
    }
  };
