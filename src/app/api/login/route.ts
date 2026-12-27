import { passwordMatches, startSession } from "@/lib/auth";
import { ensureTables, sql } from "@/lib/db";
import { json, sameOrigin } from "@/lib/http";

const TRIES = 8;

export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) return json({ error: "Wrong origin" }, 403);
    const body = (await req.json().catch(() => null)) as { password?: unknown } | null;
    const password = typeof body?.password === "string" ? body.password : "";
    await ensureTables();
    const db = sql();
    const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
    await db`delete from planner_logins where at < now() - interval '15 minutes'`;
    const [{ n }] = await db<{ n: number }[]>`select count(*)::int as n from planner_logins where ip = ${ip}`;
    if (n >= TRIES) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
    if (!passwordMatches(password)) {
      await db`insert into planner_logins (ip) values (${ip})`;
      return json({ error: "That password is not right." }, 401);
    }
    await db`delete from planner_logins where ip = ${ip}`;
    await startSession();
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: "The app is not set up yet. Check DATABASE_URL, APP_PASSWORD and SESSION_SECRET in Vercel." }, 500);
  }
}
