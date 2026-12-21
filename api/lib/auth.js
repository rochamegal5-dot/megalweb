import { createHmac, timingSafeEqual, randomBytes, scryptSync } from "node:crypto";

const COOKIE_NAME = "megal_session";
const SESSION_SECONDS = 8 * 60 * 60;

function secret() {
  const value = String(process.env.SESSION_SECRET || "").trim();
  if (value.length < 32) throw new Error("SESSION_SECRET debe tener al menos 32 caracteres");
  return value;
}
function sign(value) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}
function readCookie(req, name) {
  const header = req.headers?.cookie || "";
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return "";
}
export function createSessionCookie(username) {
  const payload = Buffer.from(JSON.stringify({
    sub: username,
    exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS
  })).toString("base64url");
  const token = payload + "." + sign(payload);
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_SECONDS}`;
}
export function clearSessionCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}
export function getSession(req) {
  try {
    const token = readCookie(req, COOKIE_NAME);
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const expected = Buffer.from(sign(parts[0]));
    const received = Buffer.from(parts[1]);
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
    const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    if (!payload.sub || !Number.isInteger(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return { username: payload.sub };
  } catch { return null; }
}
export function requireAuth(req, res) {
  const session = getSession(req);
  if (!session) {
    res.status(401).json({ ok: false, error: "Sesión no válida o vencida" });
    return null;
  }
  return session;
}
function hashPassword(password, salt) {
  return scryptSync(String(password), salt, 64).toString("hex");
}
async function ensureCredentialsTable(sql) {
  await sql`CREATE TABLE IF NOT EXISTS megal_auth_credentials (username TEXT PRIMARY KEY, password_salt TEXT NOT NULL, password_hash TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
}
export async function verifyAdminPassword(password) {
  const { getSql } = await import("./db.js");
  const sql = await getSql();
  await ensureCredentialsTable(sql);

  const stored = (await sql`SELECT password_salt, password_hash FROM megal_auth_credentials WHERE username = 'admin' LIMIT 1`).rows[0];
  if (stored) {
    const actual = Buffer.from(hashPassword(password, stored.password_salt), "hex");
    const expected = Buffer.from(stored.password_hash, "hex");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  // Bootstrap de una sola vez: ADMIN_PASSWORD solo se usa si todavía no existe
  // una credencial en PostgreSQL. Al validar correctamente, se guarda el hash
  // scrypt en la base local y los próximos ingresos ya no dependen de Vercel.
  const bootstrapPassword = String(process.env.ADMIN_PASSWORD || "");
  if (bootstrapPassword.length < 12) {
    throw new Error("No hay administrador en PostgreSQL; se requiere ADMIN_PASSWORD para el primer ingreso");
  }
  const supplied = Buffer.from(String(password ?? ""));
  const expected = Buffer.from(bootstrapPassword);
  const matches = supplied.length === expected.length && timingSafeEqual(supplied, expected);
  if (!matches) return false;

  await saveAdminPassword(password);
  return true;
}
export async function saveAdminPassword(password) {
  const { getSql } = await import("./db.js");
  const sql = await getSql();
  await ensureCredentialsTable(sql);
  const salt = randomBytes(16).toString("hex");
  const hash = hashPassword(password, salt);
  await sql`INSERT INTO megal_auth_credentials (username, password_salt, password_hash, updated_at) VALUES ('admin', ${salt}, ${hash}, NOW()) ON CONFLICT (username) DO UPDATE SET password_salt = EXCLUDED.password_salt, password_hash = EXCLUDED.password_hash, updated_at = NOW()`;
}
