import { selfPingStatus } from "@/lib/self-ping";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    {
      status: "ok",
      timestamp: new Date().toISOString(),
      selfPing: selfPingStatus(),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
