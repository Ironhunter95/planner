import { ensureTables, sql } from "@/lib/db";
import { guarded, json } from "@/lib/http";
import { isObject, validDoc } from "@/lib/validate";

export const maxDuration = 60;

/** Replaces the whole planner with a backup file, all or nothing. */
export const POST = guarded(async (req) => {
  const body: unknown = await req.json().catch(() => null);
  const docs = isObject(body) && body.planner === 1 && Array.isArray(body.docs) ? body.docs : null;
  if (!docs || !docs.length || docs.length > 25_000 || !docs.every(validDoc))
    return json({ error: "That is not a planner file." }, 400);
  await ensureTables();
  const db = sql();
  const rows = docs.filter(validDoc).map((d) => ({ collection: d.c, id: d.id, data: d.data }));
  await db.begin(async (tx) => {
    await tx`update planner_docs set deleted = true, rev = nextval('planner_rev'), updated_at = now() where not deleted`;
    await tx`
      insert into planner_docs (collection, id, data)
      select collection, id, data from jsonb_to_recordset(${tx.json(rows as never)}) as r(collection text, id text, data jsonb)
      on conflict (collection, id) do update set
        data = excluded.data, deleted = false, rev = nextval('planner_rev'), updated_at = now()`;
  });
  return json({ ok: true, count: rows.length });
});
