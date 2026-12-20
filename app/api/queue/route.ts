import { getStore } from "@/lib/runtime-store";
import { QueueError } from "@/lib/queue-error";
import { NextResponse } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    return NextResponse.json(await (await getStore()).snapshot(), { headers });
  } catch (e) {
    console.error("Queue read failed", e);
    return NextResponse.json(
      { error: "Queue unavailable. Please retry." },
      { status: 503, headers },
    );
  }
}

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host") || new URL(request.url).host;
    if (
      origin &&
      (!/^https?:\/\//.test(origin) || new URL(origin).host !== host)
    )
      throw new QueueError("Cross-origin action rejected.", 403);
    if (!request.headers.get("content-type")?.includes("application/json"))
      throw new QueueError("Send JSON.", 415);
    const raw = await request.text();
    if (raw.length > 4096) throw new QueueError("Request too large.", 413);
    let input;
    try {
      input = JSON.parse(raw);
    } catch {
      throw new QueueError("Invalid JSON.");
    }
    if (!input || typeof input !== "object" || Array.isArray(input))
      throw new QueueError("Invalid action.");
    const store = await getStore();
    let result;
    if (input.action === "check_in") result = await store.checkIn(input.visit);
    else if (["call_next", "set_paused"].includes(input.action)) {
      if (
        typeof input.stationId !== "string" ||
        !Number.isSafeInteger(input.version) ||
        input.version < 0
      )
        throw new QueueError("Station and version are required.");
      if (input.action === "call_next")
        result = await store.callNext(input.stationId, input.version);
      else {
        if (typeof input.paused !== "boolean")
          throw new QueueError("Paused must be boolean.");
        result = await store.setPaused(
          input.stationId,
          input.paused,
          input.version,
        );
      }
    } else if (input.action === "complete") {
      if (!Number.isSafeInteger(input.visitId) || input.visitId < 1)
        throw new QueueError("Valid visit ID required.");
      result = await store.complete(input.visitId);
    } else throw new QueueError("Unknown action.");
    return NextResponse.json(
      { result, snapshot: await store.snapshot() },
      { headers },
    );
  } catch (e) {
    if (e instanceof QueueError)
      return NextResponse.json(
        { error: e.message },
        { status: e.status, headers },
      );
    console.error("Queue mutation failed", e);
    return NextResponse.json(
      { error: "Could not save the change. Please refresh and retry." },
      { status: 503, headers },
    );
  }
}
