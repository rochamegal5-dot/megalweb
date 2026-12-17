import { requireAuth } from "./lib/auth.js";
// api/gps.js - Compatibilidad GPS mediante Megal Bridge / PostgreSQL local
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Content-Type", "application/json");
  if (req.method === "OPTIONS") return res.status(200).end();

  if (req.method === "GET" && !requireAuth(req, res)) return;

  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Método no permitido" });
  }

  let sql;
  try {
    const mod = await import("./lib/bridge-sql.js");
    sql = mod.sql;
  } catch (error) {
    console.error("GPS BRIDGE ERROR:", error.message);
    return res.status(503).json({ ok: false, error: "Conexión con Megal Bridge no disponible" });
  }

  try {
    // Retención acordada: borrar ubicaciones con más de 48 horas.
    await sql`DELETE FROM gps_locations
      WHERE created_at IS NOT NULL
        AND created_at < NOW() - INTERVAL '48 hours'`;

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
      const deviceId = String(body.device_id || body.repartidor_id || 7);
      const lat = Number(body.lat ?? body.latitude ?? body.latitud);
      const lng = Number(body.lng ?? body.longitude ?? body.longitud);
      const speed = Number(body.speed ?? body.velocidad ?? 0);

      if (!Number.isFinite(lat) || !Number.isFinite(lng) ||
          lat < -90 || lat > 90 || lng < -180 || lng > 180 ||
          !Number.isFinite(speed)) {
        return res.status(400).json({ ok: false, error: "Coordenadas GPS inválidas" });
      }

      const fechaLocal = body.fecha_local || body.hoy ||
        new Date().toLocaleDateString("en-CA", { timeZone: "America/Montevideo" });

      await sql`INSERT INTO gps_locations
        (repartidor_id, device_id, lat, lng, latitude, longitude,
         velocidad, speed, fecha_local, hoy)
        VALUES (${deviceId}, ${deviceId}, ${lat}, ${lng}, ${lat}, ${lng},
                ${speed}, ${speed}, ${fechaLocal}, ${fechaLocal})`;

      return res.status(200).json({ ok: true, device_id: deviceId, lat, lng, speed });
    }

    const deviceId = req.query.device_id;
    let rows;
    if (deviceId) {
      rows = (await sql`SELECT device_id, lat, lng, speed, created_at AS recorded_at
        FROM gps_locations
        WHERE device_id = ${String(deviceId)}
          AND created_at >= NOW() - INTERVAL '48 hours'
        ORDER BY created_at DESC
        LIMIT 200`).rows;
    } else {
      rows = (await sql`SELECT device_id, lat, lng, speed, created_at AS recorded_at
        FROM gps_locations
        WHERE created_at >= NOW() - INTERVAL '48 hours'
        ORDER BY created_at DESC
        LIMIT 300`).rows;
    }

    return res.status(200).json(rows);
  } catch (error) {
    console.error("GPS ERROR:", error.message);
    return res.status(500).json({ ok: false, error: "No se pudieron procesar las ubicaciones GPS" });
  }
}
