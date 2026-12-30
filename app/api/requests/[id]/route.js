import { NextResponse } from "next/server";
import { updateStatus } from "../../../../lib/requests-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(httpRequest, { params }) {
  try {
    const { id: rawId } = await params;
    let body;
    try { body = await httpRequest.json(); }
    catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
    if (!["New", "In Progress", "Complete"].includes(body?.status)) {
      return NextResponse.json({ error: "Status must be New, In Progress, or Complete." }, { status: 400 });
    }
    const id = Number(rawId);
    if (!/^[1-9]\d*$/.test(rawId) || !Number.isSafeInteger(id)) {
      return NextResponse.json({ error: "Request not found." }, { status: 404 });
    }
    const request = await updateStatus(id, body.status);
    if (!request) return NextResponse.json({ error: "Request not found." }, { status: 404 });
    return NextResponse.json({ request }, { status: 200 });
  } catch (error) {
    console.error("PATCH /api/requests/[id] failed:", error);
    return NextResponse.json({ error: "Unable to update request status." }, { status: 500 });
  }
}
