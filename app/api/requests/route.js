import { readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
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

const dataPath = () => path.join(process.cwd(), "data", "entries.csv");
const seedPath = () => path.join(process.cwd(), "data", "seed-requests.csv");

async function readCsv() {
  try { return await readFile(dataPath(), "utf8"); }
  catch (error) {
    if (error.code !== "ENOENT") throw error;
    return readFile(seedPath(), "utf8");
  }
}

function toRequests(csv) {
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
    return requests;
}

export async function GET() {
  try {
    const requests = toRequests(await readCsv());
    return NextResponse.json({ requests }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/requests failed:", error);
    return NextResponse.json({ error: "Unable to load requests." }, { status: 500 });
  }
}

const fields = ["requester_name", "location", "description", "priority"];
const labels = ["Requester name", "Location", "Description", "Priority"];
let pendingWrite = Promise.resolve();

function encodeCsv(value) {
  return '"' + String(value).replace(/"/g, '""') + '"';
}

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

    const save = pendingWrite.then(async () => {
      const csv = await readCsv();
      const existing = toRequests(csv);
      const request = { id: existing.length + 1, created_at: new Date().toISOString(), ...values, status: "New" };
      const row = [request.created_at, request.requester_name, request.location, request.description, request.priority, request.status].map(encodeCsv).join(",");
      const updated = csv + (csv.endsWith("\n") ? "" : "\n") + row + "\n";
      const temp = dataPath() + "." + randomUUID() + ".tmp";
      await writeFile(temp, updated, "utf8");
      await rename(temp, dataPath());
      return request;
    });
    pendingWrite = save.catch(() => {});
    const request = await save;
    return NextResponse.json({ request }, { status: 201 });
  } catch (error) {
    console.error("POST /api/requests failed:", error);
    return NextResponse.json({ error: "Unable to save request." }, { status: 500 });
  }
}
