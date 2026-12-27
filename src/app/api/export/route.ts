import { ensureTables, sql, type Doc } from "@/lib/db";
import { guarded } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = guarded(async () => {
  await ensureTables();
  const docs = await sql()<Doc[]>`
    select collection as c, id, data from planner_docs where not deleted order by collection, id`;
  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify({ planner: 1, exported: day, docs }, null, 1), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="planner-backup-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
});
