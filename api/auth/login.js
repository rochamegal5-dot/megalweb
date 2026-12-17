import { createSessionCookie, verifyAdminPassword } from "../lib/auth.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Método no permitido" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const username = String(body.username || "").trim();
    if (username !== "admin" || !verifyAdminPassword(body.password)) {
      return res.status(401).json({ ok: false, error: "Usuario o contraseña incorrectos" });
    }
    res.setHeader("Set-Cookie", createSessionCookie("admin"));
    return res.status(200).json({ ok: true, user: { username: "admin" } });
  } catch (error) {
    console.error("AUTH LOGIN:", error.message);
    return res.status(503).json({ ok: false, error: "El acceso todavía no está configurado en el servidor" });
  }
}
