// Server-side Supabase PostgREST access. Never import this module into client code.
const columns = "id,created_at,requester_name,location,description,priority,status";

async function database(query, { method = "GET", body, headers = {} } = {}) {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_ANON_KEY?.trim();
  if (!url || !key) throw new Error("Missing SUPABASE_URL or SUPABASE_ANON_KEY");
  const endpoint = new URL("/rest/v1/entries", url);
  if (endpoint.protocol !== "https:") throw new Error("SUPABASE_URL must use HTTPS");
  endpoint.search = new URLSearchParams(query).toString();
  const response = await fetch(endpoint, {
    method,
    cache: "no-store",
    headers: {
      apikey: key,
      ...(key.startsWith("sb_publishable_") ? {} : { Authorization: "Bearer " + key }),
      "Content-Type": "application/json",
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error("Supabase entries " + method + " failed: HTTP " + response.status + (detail.code ? " (" + detail.code + ")" : ""));
  }
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error("Unexpected Supabase response");
  return rows;
}

export async function listRequests() {
  const requests = [];
  let cursor = 0;
  while (true) {
    const rows = await database({ select: columns, order: "id.asc", id: "gt." + cursor, limit: "500" });
    if (!rows.length) break;
    requests.push(...rows);
    const next = rows[rows.length - 1].id;
    if (!Number.isSafeInteger(next) || next <= cursor) throw new Error("Invalid database pagination cursor");
    cursor = next;
  }
  return requests.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id);
}

export async function createRequest(values) {
  const rows = await database({ select: columns }, {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: {
      requester_name: values.requester_name,
      location: values.location,
      description: values.description,
      priority: values.priority,
      status: "New",
    },
  });
  if (rows.length !== 1) throw new Error("Supabase did not return the saved request");
  return rows[0];
}

export async function updateStatus(id, status) {
  const rows = await database({ select: columns, id: "eq." + id }, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: { status },
  });
  return rows[0] ?? null;
}
