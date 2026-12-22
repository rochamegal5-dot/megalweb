import { createSessionCookie, verifyAdminPassword, clearSessionCookie, getSession, requireAuth, saveAdminPassword } from "./lib/auth.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const action = String(req.query?.action || "").toLowerCase();
  const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});

  if (action === "login") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Método no permitido" });
    try {
      const username = String(body.username || "").trim();
      if (username !== "admin" || !(await verifyAdminPassword(body.password))) {
        return res.status(401).json({ ok: false, error: "Usuario o contraseña incorrectos" });
      }
      res.setHeader("Set-Cookie", createSessionCookie("admin"));
      return res.status(200).json({ ok: true, user: { username: "admin" } });
    } catch (error) {
      console.error("AUTH LOGIN:", error.message);
      return res.status(503).json({ ok: false, error: "No se pudo validar el acceso. Revisá la conexión con la base de datos y las variables del servidor." });
    }
  }

  if (action === "logout") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Método no permitido" });
    res.setHeader("Set-Cookie", clearSessionCookie());
    return res.status(200).json({ ok: true });
  }

  if (action === "me") {
    if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Método no permitido" });
    const session = getSession(req);
    if (!session) return res.status(401).json({ ok: false, authenticated: false });
    return res.status(200).json({ ok: true, authenticated: true, user: session });
  }

  if (action === "change-password") {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Método no permitido" });
    if (!requireAuth(req, res)) return;
    try {
      const currentPassword = String(body.currentPassword || "");
      const newPassword = String(body.newPassword || "");
      if (newPassword.length < 12) return res.status(400).json({ ok: false, error: "La nueva contraseña debe tener al menos 12 caracteres." });
      if (newPassword.length > 200) return res.status(400).json({ ok: false, error: "La contraseña es demasiado larga." });
      if (!(await verifyAdminPassword(currentPassword))) return res.status(401).json({ ok: false, error: "La contraseña actual no es correcta." });
      await saveAdminPassword(newPassword);
      return res.status(200).json({ ok: true, message: "Contraseña actualizada correctamente." });
    } catch (error) {
      console.error("AUTH CHANGE PASSWORD:", error.message);
      return res.status(503).json({ ok: false, error: "No se pudo cambiar la contraseña. Revisá la conexión con la base de datos." });
    }
  }

  return res.status(404).json({ ok: false, error: "Ruta de autenticación inexistente" });
}
