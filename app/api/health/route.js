import { NextResponse } from "next/server";
import { listRequests } from "../../../lib/requests-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Temporary read-only deployment diagnostic. Never return credentials, URLs or records.
export async function GET() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_ANON_KEY?.trim();
  const checks = { url_present: Boolean(url), key_present: Boolean(key), https_url: false };
  const reply = (stage, extra = {}) => NextResponse.json({ diagnostic_version: 1, ...checks, stage, ...extra }, { headers: { "Cache-Control": "no-store" } });
  if (!url || !key) return reply("missing_environment");
  try { checks.https_url = new URL(url).protocol === "https:"; } catch {}
  if (!checks.https_url) return reply("invalid_url");
  try {
    await listRequests();
    return reply("database_read_ok");
  } catch (error) {
    const match = /^Supabase entries GET failed: HTTP (\d{3})(?: \(([A-Z0-9]{1,12})\))?$/.exec(error?.message || "");
    if (match) return reply("database_http_error", { upstream_status: Number(match[1]), ...(match[2] ? { database_code: match[2] } : {}) });
    const cause = error?.cause?.code;
    const allowed = ["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT", "CERT_HAS_EXPIRED", "UNABLE_TO_VERIFY_LEAF_SIGNATURE"];
    if (error instanceof TypeError) return reply("network_or_request_error", allowed.includes(cause) ? { network_code: cause } : {});
    return reply("unexpected_read_error");
  }
}
