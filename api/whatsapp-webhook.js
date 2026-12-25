import { createHmac, timingSafeEqual, createHash } from "node:crypto";
import { getSql } from "./lib/db.js";

// Webhook público de Meta. No requiere sesión Megal; valida el desafío GET
// y la firma X-Hub-Signature-256 en cada POST.
export const config = { api: { bodyParser: false } };

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

function safeEqualText(a, b) {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));
  return left.length === right.length && timingSafeEqual(left, right);
}

function verifySignature(rawBody, signature, appSecret) {
  if (!signature || !appSecret) return false;
  const expected = "sha256=" + createHmac("sha256", appSecret).update(rawBody).digest("hex");
  return safeEqualText(signature, expected);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "GET") {
    // Parsear desde la URL original evita diferencias del parser de Vercel
    // con parámetros que contienen puntos (hub.mode, hub.verify_token, etc.).
    const requestUrl = new URL(req.url || "/", `https://${req.headers?.host || "localhost"}`);
    const mode = requestUrl.searchParams.get("hub.mode") ?? req.query?.["hub.mode"];
    const token = requestUrl.searchParams.get("hub.verify_token") ?? req.query?.["hub.verify_token"];
    const challenge = requestUrl.searchParams.get("hub.challenge") ?? req.query?.["hub.challenge"];
    const expected = String(process.env.WHATSAPP_VERIFY_TOKEN || "");
    if (mode === "subscribe" && expected.length >= 24 && safeEqualText(token, expected)) {
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      return res.status(200).send(String(challenge || ""));
    }
    return res.status(403).send("Verificación de webhook rechazada");
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ ok: false, error: "Método no permitido" });
  }

  const appSecret = String(process.env.META_APP_SECRET || "");
  if (appSecret.length < 16) {
    console.error("WHATSAPP WEBHOOK: falta META_APP_SECRET");
    return res.status(503).json({ ok: false, error: "Webhook no configurado" });
  }

  let rawBody;
  try {
    rawBody = await readRawBody(req);
  } catch {
    return res.status(400).json({ ok: false, error: "No se pudo leer el cuerpo" });
  }

  if (rawBody.length > 1024 * 1024) {
    return res.status(413).json({ ok: false, error: "Evento demasiado grande" });
  }

  const signature = req.headers?.["x-hub-signature-256"];
  if (!verifySignature(rawBody, signature, appSecret)) {
    return res.status(401).json({ ok: false, error: "Firma de Meta inválida" });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return res.status(400).json({ ok: false, error: "JSON inválido" });
  }

  try {
    const sql = await getSql();
    await sql`CREATE TABLE IF NOT EXISTS megal_whatsapp_webhook_events (
      id BIGSERIAL PRIMARY KEY,
      event_hash TEXT NOT NULL UNIQUE,
      object_type TEXT,
      phone_number_id TEXT,
      event_payload JSONB NOT NULL,
      received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
    const eventHash = createHash("sha256").update(rawBody).digest("hex");
    const entry = Array.isArray(payload?.entry) ? payload.entry[0] : null;
    const change = Array.isArray(entry?.changes) ? entry.changes[0] : null;
    const phoneNumberId = change?.value?.metadata?.phone_number_id || null;
    await sql`INSERT INTO megal_whatsapp_webhook_events
      (event_hash, object_type, phone_number_id, event_payload)
      VALUES (${eventHash}, ${String(payload?.object || "") || null}, ${phoneNumberId}, ${JSON.stringify(payload)}::jsonb)
      ON CONFLICT (event_hash) DO NOTHING`;
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("WHATSAPP WEBHOOK DB:", error?.message || error);
    // Meta reintentará cuando la persistencia no esté disponible.
    return res.status(503).json({ ok: false, error: "No se pudo guardar el evento" });
  }
}
