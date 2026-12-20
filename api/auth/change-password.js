import { requireAuth, verifyAdminPassword, saveAdminPassword } from "../lib/auth.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Método no permitido" });
  if (!requireAuth(req, res)) return;
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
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
