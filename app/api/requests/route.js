import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false, closed = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else field += c;
    } else if (c === "," || c === "\n" || c === "\r") {
      row.push(field); field = ""; closed = false;
      if (c !== ",") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        if (row.some(value => value !== "")) rows.push(row);
        row = [];
      }
    } else if (c === '"' && field === "" && !closed) {
      quoted = true;
    } else {
      if (closed || c === '"') throw new Error("Invalid CSV field");
      field += c;
    }
  }
  if (quoted) throw new Error("Unclosed CSV quote");
  row.push(field);
  if (row.some(value => value !== "")) rows.push(row);
  return rows;
}

export async function GET() {
  try {
    const csv = await readFile(path.join(process.cwd(), "data", "seed-requests.csv"), "utf8");
    const [header, ...rows] = parseCsv(csv.replace(/^\uFEFF/, ""));
    const expected = ["created_at", "requester_name", "location", "description", "priority", "status"];
    if (!header || header.length !== expected.length || expected.some((key, i) => header[i] !== key)) {
      throw new Error("Unexpected CSV header");
    }
    const requests = rows.map((row, i) => {
      if (row.length !== expected.length || !Number.isFinite(Date.parse(row[0]))) {
        throw new Error("Invalid CSV row");
      }
      return { id: i + 1, ...Object.fromEntries(header.map((key, j) => [key, row[j]])) };
    });
    requests.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id);
    return NextResponse.json({ requests }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/requests failed:", error);
    return NextResponse.json({ error: "Unable to load requests." }, { status: 500 });
  }
}
