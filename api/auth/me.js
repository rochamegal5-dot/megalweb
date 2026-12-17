import { getSession } from "../lib/auth.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Método no permitido" });
  const session = getSession(req);
  if (!session) return res.status(401).json({ ok: false, authenticated: false });
  return res.status(200).json({ ok: true, authenticated: true, user: session });
}
