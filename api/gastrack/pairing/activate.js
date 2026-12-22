import crypto from "node:crypto";
import { getSql } from "../../lib/db.js";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Método no permitido" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const code = String(body.code || "").trim().toUpperCase();
    const device = String(body.device_name || "Android").slice(0, 100);
    if (!/^[A-F0-9]{10}$/.test(code)) {
      return res.status(400).json({ ok: false, error: "Código inválido" });
    }

    const sql = await getSql();
    await sql`CREATE TABLE IF NOT EXISTS gastrack_pairing_codes (
      id BIGSERIAL PRIMARY KEY,
      repartidor_id TEXT NOT NULL,
      code_hash TEXT NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
    await sql`CREATE TABLE IF NOT EXISTS gastrack_devices (
      id BIGSERIAL PRIMARY KEY,
      repartidor_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      device_name TEXT DEFAULT '',
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen_at TIMESTAMPTZ
    )`;

    const hash = crypto.createHash("sha256").update(code).digest("hex");
    const token = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

    // Una sola sentencia atómica: el código se consume una vez y se sustituye
    // cualquier dispositivo anterior sin depender de sql.begin (no disponible
    // en el adaptador Megal Bridge).
    const result = await sql`
      WITH candidate AS (
        SELECT id, repartidor_id
        FROM gastrack_pairing_codes
        WHERE code_hash = ${hash} AND used_at IS NULL AND expires_at > NOW()
        FOR UPDATE
      ),
      consumed AS (
        UPDATE gastrack_pairing_codes p
        SET used_at = NOW()
        FROM candidate c
        WHERE p.id = c.id AND p.used_at IS NULL
        RETURNING p.repartidor_id
      ),
      revoked AS (
        UPDATE gastrack_devices d
        SET active = FALSE
        FROM consumed c
        WHERE d.repartidor_id = c.repartidor_id AND d.active = TRUE
        RETURNING d.id
      ),
      created AS (
        INSERT INTO gastrack_devices (repartidor_id, token_hash, device_name)
        SELECT c.repartidor_id, ${tokenHash}, ${device}
        FROM consumed c
        RETURNING repartidor_id
      )
      SELECT repartidor_id FROM created
    `;

    if (!result.rows.length) {
      return res.status(400).json({ ok: false, error: "Código vencido o ya utilizado" });
    }
    return res.status(200).json({ ok: true, token, repartidor_id: result.rows[0].repartidor_id });
  } catch (e) {
    console.error("PAIRING ACTIVATE", e);
    return res.status(503).json({ ok: false, error: "No se pudo vincular el celular" });
  }
}
