import crypto from "node:crypto";
import { getSession } from "./lib/auth.js";
import { getSql } from "./lib/db.js";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();

  const action = String(req.query?.action || "").toLowerCase();
  const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});

  try {
    if (action === "activate") {
      if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Método no permitido" });
      const code = String(body.code || "").trim().toUpperCase();
      const device = String(body.device_name || "Android").slice(0, 100);
      if (!/^[A-F0-9]{10}$/.test(code)) return res.status(400).json({ ok: false, error: "Código inválido" });
      const sql = await getSql();
      await sql`CREATE TABLE IF NOT EXISTS gastrack_pairing_codes (id BIGSERIAL PRIMARY KEY, repartidor_id TEXT NOT NULL, code_hash TEXT NOT NULL UNIQUE, expires_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
      await sql`CREATE TABLE IF NOT EXISTS gastrack_devices (id BIGSERIAL PRIMARY KEY, repartidor_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, device_name TEXT DEFAULT '', active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_seen_at TIMESTAMPTZ)`;
      const hash = crypto.createHash("sha256").update(code).digest("hex");
      const token = crypto.randomBytes(32).toString("base64url");
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const result = await sql`
        WITH candidate AS (
          SELECT id, repartidor_id FROM gastrack_pairing_codes
          WHERE code_hash = ${hash} AND used_at IS NULL AND expires_at > NOW()
          FOR UPDATE
        ),
        consumed AS (
          UPDATE gastrack_pairing_codes p SET used_at = NOW()
          FROM candidate c WHERE p.id = c.id AND p.used_at IS NULL
          RETURNING p.repartidor_id
        ),
        revoked AS (
          UPDATE gastrack_devices d SET active = FALSE
          FROM consumed c WHERE d.repartidor_id = c.repartidor_id AND d.active = TRUE
          RETURNING d.id
        ),
        created AS (
          INSERT INTO gastrack_devices (repartidor_id, token_hash, device_name)
          SELECT c.repartidor_id, ${tokenHash}, ${device} FROM consumed c
          RETURNING repartidor_id
        )
        SELECT repartidor_id FROM created
      `;
      if (!result.rows.length) return res.status(400).json({ ok: false, error: "Código vencido o ya utilizado" });
      return res.status(200).json({ ok: true, token, repartidor_id: result.rows[0].repartidor_id });
    }

    if (action === "me") {
      if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Método no permitido" });
      const header = String(req.headers.authorization || "");
      const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
      if (!token) return res.status(401).json({ ok: false, error: "Celular no vinculado" });
      const sql = await getSql();
      const hash = crypto.createHash("sha256").update(token).digest("hex");
      const result = await sql`SELECT d.repartidor_id,r.nombre FROM gastrack_devices d LEFT JOIN repartidores r ON r.id=d.repartidor_id WHERE d.token_hash=${hash} AND d.active=TRUE LIMIT 1`;
      if (!result.rows.length) return res.status(401).json({ ok: false, error: "Autorización vencida o revocada" });
      await sql`UPDATE gastrack_devices SET last_seen_at=NOW() WHERE token_hash=${hash} AND active=TRUE`;
      return res.status(200).json({ ok: true, repartidor_id: result.rows[0].repartidor_id, nombre: result.rows[0].nombre || "Repartidor" });
    }

    if (action === "create" || action === "status" || action === "revoke") {
      if (!getSession(req)) return res.status(401).json({ ok: false, error: "Sesión de administrador requerida" });
      const sql = await getSql();
      await sql`CREATE TABLE IF NOT EXISTS gastrack_devices (id BIGSERIAL PRIMARY KEY, repartidor_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, device_name TEXT DEFAULT '', active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_seen_at TIMESTAMPTZ)`;
      if (action === "status") {
        if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Método no permitido" });
        const result = await sql`SELECT repartidor_id,device_name,created_at,last_seen_at FROM gastrack_devices WHERE active=TRUE ORDER BY repartidor_id`;
        return res.status(200).json({ ok: true, data: result.rows });
      }
      if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Método no permitido" });
      const rep = String(body.repartidor_id || "").trim();
      if (!rep) return res.status(400).json({ ok: false, error: "Falta el repartidor" });
      if (action === "revoke") {
        await sql`UPDATE gastrack_devices SET active=FALSE WHERE repartidor_id=${rep} AND active=TRUE`;
        return res.status(200).json({ ok: true });
      }
      await sql`CREATE TABLE IF NOT EXISTS gastrack_pairing_codes (id BIGSERIAL PRIMARY KEY, repartidor_id TEXT NOT NULL, code_hash TEXT NOT NULL UNIQUE, expires_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
      const exists = await sql`SELECT id FROM repartidores WHERE id=${rep} LIMIT 1`;
      if (!exists.rows.length) return res.status(404).json({ ok: false, error: "Repartidor inexistente" });
      const code = crypto.randomBytes(5).toString("hex").toUpperCase();
      const hash = crypto.createHash("sha256").update(code).digest("hex");
      await sql`UPDATE gastrack_pairing_codes SET used_at=NOW() WHERE repartidor_id=${rep} AND used_at IS NULL`;
      await sql`INSERT INTO gastrack_pairing_codes (repartidor_id,code_hash,expires_at) VALUES (${rep},${hash},NOW()+INTERVAL '10 minutes')`;
      return res.status(200).json({ ok: true, code, expires_in_seconds: 600 });
    }
    return res.status(404).json({ ok: false, error: "Ruta de vinculación inexistente" });
  } catch (error) {
    console.error("GASTRACK PAIRING:", error);
    return res.status(503).json({ ok: false, error: "No se pudo completar la operación de vinculación" });
  }
}
