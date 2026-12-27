import { ensureTables, sql, type Row } from "@/lib/db";
import { guarded, json } from "@/lib/http";
import { isObject, validDoc, validKey } from "@/lib/validate";

export const dynamic = "force-dynamic";

/** Everything that changed after `since`, deletions included. */
export const GET = guarded(async (req) => {
  await ensureTables();
  const since = Math.max(0, Number(new URL(req.url).searchParams.get("since")) || 0);
  const rows = await sql()<Row[]>`
    select collection as c, id, data, deleted, rev::int as rev
    from planner_docs
    where rev > ${since} ${since === 0 ? sql()`and not deleted` : sql()``}
    order by rev`;
  const [{ last }] = await sql()<{ last: number }[]>`select coalesce(max(rev), 0)::int as last from planner_docs`;
  return json({ rows, last });
});

type Op = { op: "merge" | "delete"; c: string; id: string; data?: Record<string, unknown> };
const validOp = (o: unknown): o is Op =>
  isObject(o) && (o.op === "delete" ? validKey(o.c, o.id) : o.op === "merge" && validDoc(o));

/** Applies edits in order. A merge changes only the fields it names, so two devices rarely collide. */
export const POST = guarded(async (req) => {
  const body: unknown = await req.json().catch(() => null);
  const ops = isObject(body) && Array.isArray(body.ops) ? body.ops : null;
  if (!ops || ops.length > 500 || !ops.every(validOp)) return json({ error: "Bad request" }, 400);
  await ensureTables();
  const db = sql();
  await db.begin(async (tx) => {
    for (const o of ops as Op[]) {
      if (o.op === "delete") {
        await tx`
          update planner_docs set deleted = true, rev = nextval('planner_rev'), updated_at = now()
          where collection = ${o.c} and id = ${o.id}`;
      } else {
        await tx`
          insert into planner_docs (collection, id, data)
          values (${o.c}, ${o.id}, ${tx.json(o.data as never)})
          on conflict (collection, id) do update set
            data = case when planner_docs.deleted then excluded.data else planner_docs.data || excluded.data end,
            deleted = false, rev = nextval('planner_rev'), updated_at = now()`;
      }
    }
  });
  return json({ ok: true });
});
