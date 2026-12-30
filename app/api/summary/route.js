import { NextResponse } from "next/server";
import { GET as getRequests } from "../requests/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const response = await getRequests();
    if (!response.ok) throw new Error("Unable to read requests");
    const { requests } = await response.json();

    const open = requests.filter(request => request.status !== "Complete");
    const latest = requests.reduce((max, request) =>
      Math.max(max, Date.parse(request.created_at)), -Infinity);
    const month = Number.isFinite(latest)
      ? new Date(latest).toISOString().slice(0, 7)
      : null;

    return NextResponse.json({
      open_requests: open.length,
      urgent_open: open.filter(request => request.priority === "Urgent").length,
      completed_this_month: requests.filter(request =>
        request.status === "Complete" &&
        new Date(request.created_at).toISOString().slice(0, 7) === month
      ).length,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/summary failed:", error);
    return NextResponse.json({ error: "Unable to load summary." }, { status: 500 });
  }
}
