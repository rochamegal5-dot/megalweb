// api/lib/db.js
// Adaptador server-to-server para ejecutar las consultas parametrizadas del ERP
// contra el Megal Bridge. BRIDGE_SECRET nunca se entrega al navegador.
export async function getSql() {
  const base = String(process.env.BRIDGE_URL || "").replace(/\/+$/, "");
  const secret = String(process.env.BRIDGE_SECRET || "");

  if (!base || !secret || secret.length < 32) {
    throw new Error("Megal Bridge no configurado en el servidor");
  }
  const parsed = new URL(base);
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
    throw new Error("BRIDGE_URL debe usar HTTPS");
  }

  const sql = async (strings, ...values) => {
    if (!Array.isArray(strings) || !Array.isArray(strings.raw)) {
      throw new Error("Formato de consulta SQL inválido");
    }
    let text = "";
    for (let i = 0; i < strings.length; i++) {
      text += strings[i];
      if (i < values.length) text += "$" + (i + 1);
    }
    const response = await fetch(base + "/query", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-bridge-secret": secret
      },
      body: JSON.stringify({ text, values }),
      signal: AbortSignal.timeout(20000)
    });
    let payload;
    try { payload = await response.json(); }
    catch { throw new Error("Respuesta inválida del Megal Bridge"); }
    if (!response.ok) {
      throw new Error(payload?.error || "Megal Bridge respondió con error " + response.status);
    }
    return {
      rows: Array.isArray(payload?.rows) ? payload.rows : [],
      rowCount: Number(payload?.rowCount || 0)
    };
  };
  return sql;
}
