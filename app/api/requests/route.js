import { NextResponse } from "next/server";
import { listRequests, createRequest } from "../../../lib/requests-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const requests = await listRequests();
    return NextResponse.json({ requests }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/requests failed:", error);
    return NextResponse.json({ error: "Unable to load requests." }, { status: 500 });
  }
}

const fields = ["requester_name", "location", "description", "priority"];
const labels = ["Requester name", "Location", "Description", "Priority"];

export async function POST(httpRequest) {
  try {
    let body;
    try { body = await httpRequest.json(); }
    catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
    const values = {};
    for (let i = 0; i < fields.length; i++) {
      const field = fields[i];
      if (typeof body?.[field] !== "string" || !body[field].trim()) {
        return NextResponse.json({ error: labels[i] + " is required." }, { status: 400 });
      }
      values[field] = body[field].trim();
    }
    if (!["Minneapolis", "Chicago", "Denver", "Austin"].includes(values.location)) {
      return NextResponse.json({ error: "Location must be Minneapolis, Chicago, Denver, or Austin." }, { status: 400 });
    }
    if (!["Low", "Medium", "High", "Urgent"].includes(values.priority)) {
      return NextResponse.json({ error: "Priority must be Low, Medium, High, or Urgent." }, { status: 400 });
    }
    if (values.description.length > 500) {
      return NextResponse.json({ error: "Description must be 500 characters or fewer." }, { status: 400 });
    }

    const request = await createRequest(values);
    return NextResponse.json({ request }, { status: 201 });
  } catch (error) {
    console.error("POST /api/requests failed:", error);
    return NextResponse.json({ error: "Unable to save request." }, { status: 500 });
  }
}
