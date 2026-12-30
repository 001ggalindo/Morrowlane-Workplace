import { readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";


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


let pendingWrite = Promise.resolve();
function serializeWrite(task) {
  const result = pendingWrite.then(task);
  pendingWrite = result.catch(() => {});
  return result;
}

function encodeCsv(value) {
  return '"' + String(value).replace(/"/g, '""') + '"';
}

async function saveCsv(csv) {
  const temp = dataPath() + "." + randomUUID() + ".tmp";
  await writeFile(temp, csv, "utf8");
  await rename(temp, dataPath());
}

export async function listRequests() {
  return toRequests(await readCsv());
}

export function createRequest(values) {
  return serializeWrite(async () => {
    const csv = await readCsv();
    const existing = toRequests(csv);
    const request = { id: existing.length + 1, created_at: new Date().toISOString(), ...values, status: "New" };
    const row = [request.created_at, request.requester_name, request.location, request.description, request.priority, request.status].map(encodeCsv).join(",");
    await saveCsv(csv + (csv.endsWith("\n") ? "" : "\n") + row + "\n");
    return request;
  });
}

export function updateStatus(id, status) {
  return serializeWrite(async () => {
    const csv = await readCsv();
    const existing = toRequests(csv);
    const request = existing.find(request => request.id === id);
    if (!request) return null;
    const rows = parseCsv(csv.replace(/^\uFEFF/, ""));
    // IDs are based on physical data-row order, not display order.
    rows[id][5] = status;
    await saveCsv(rows.map(row => row.map(encodeCsv).join(",")).join("\n") + "\n");
    return { ...request, status };
  });
}
