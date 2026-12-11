// api/locations.js - GPS Locations 100% POSTGRES - sin Turso
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Content-Type", "application/json");
  if (req.method === "OPTIONS") return res.status(200).end();

  let sql;
  try {
    const mod = await import('@vercel/postgres');
    sql = mod.sql;
  } catch (e) {
    return res.status(200).json([]);
  }

  try {
    await sql`CREATE TABLE IF NOT EXISTS gps_locations (id SERIAL PRIMARY KEY, device_id TEXT, lat DOUBLE PRECISION, lng DOUBLE PRECISION, speed DOUBLE PRECISION DEFAULT 0, created_at TIMESTAMP DEFAULT NOW(), latitud DOUBLE PRECISION, longitud DOUBLE PRECISION, velocidad DOUBLE PRECISION, recorded_at TIMESTAMP DEFAULT NOW())`;

    // Endpoint de consulta solamente: Android es el único emisor GPS.
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET, OPTIONS");
      return res.status(405).json({ ok: false, error: "Método no permitido: GPS se recibe únicamente desde Android por /api/postgres?table=gps_locations" });
    }

    // GET
    const device_id = req.query.device_id;
    let rows = [];
    if (device_id && device_id !== "Todos") {
      rows = (await sql`SELECT device_id, lat, lng, speed, created_at as timestamp FROM gps_locations WHERE device_id=${String(device_id)} ORDER BY created_at DESC LIMIT 100`).rows;
    } else {
      // Últimas 6 horas - en Postgres es NOW() - INTERVAL
      rows = (await sql`SELECT device_id, lat, lng, speed, created_at as timestamp FROM gps_locations WHERE created_at > NOW() - INTERVAL '6 hours' ORDER BY created_at DESC LIMIT 200`).rows;
    }
    return res.status(200).json(rows);

  } catch (e) {
    console.error('LOCATIONS ERROR', e);
    return res.status(200).json([]);
  }
}
