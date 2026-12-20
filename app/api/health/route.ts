import { getStore } from "@/lib/runtime-store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    await (await getStore()).health();
    return Response.json({
      status: "ok",
      storage: process.env.DATABASE_URL ? "postgresql" : "sqlite",
    });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
