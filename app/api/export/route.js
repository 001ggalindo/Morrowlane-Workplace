import { NextResponse } from "next/server";
import { GET as getRequests } from "../requests/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const columns = ["id", "created_at", "requester_name", "location", "description", "priority", "status"];

function encodeCell(value) {
  let text = String(value ?? "");
  // Prevent spreadsheet applications from evaluating user-supplied formulas.
  if (/^[\s\uFEFF]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export async function GET() {
  try {
    const response = await getRequests();
    if (!response.ok) throw new Error("Unable to read requests");
    const { requests } = await response.json();
    const rows = requests.map(request => columns.map(column => encodeCell(request[column])).join(","));
    const csv = [columns.join(","), ...rows].join("\r\n") + "\r\n";
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="morrowlane-requests.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/export failed:", error);
    return NextResponse.json({ error: "Unable to export requests." }, { status: 500 });
  }
}
