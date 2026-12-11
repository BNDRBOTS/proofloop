import { pool } from "@/lib/db/client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  await pool.query("SELECT 1");
  return Response.json({ ok: true });
}
