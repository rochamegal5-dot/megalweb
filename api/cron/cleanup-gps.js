export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Método no permitido' });
  }

  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return res.status(503).json({ ok: false, error: 'CRON_SECRET no está configurado' });
  }

  if (req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ ok: false, error: 'No autorizado' });
  }

  try {
    process.env.POSTGRES_URL =
      process.env.NEON2_POSTGRES_URL ||
      process.env.NEON2_DATABASE_URL ||
      process.env.POSTGRES_URL ||
      process.env.DATABASE_URL;
    process.env.DATABASE_URL = process.env.POSTGRES_URL;

    const { sql } = await import('@vercel/postgres');
    const result = await sql`
      DELETE FROM gps_locations
      WHERE created_at IS NULL
         OR created_at < NOW() - INTERVAL '48 hours'
      RETURNING id
    `;

    return res.status(200).json({
      ok: true,
      eliminados: result.rows.length
    });
  } catch (error) {
    console.error('ERROR LIMPIEZA GPS:', error);
    return res.status(500).json({
      ok: false,
      error: 'No se pudo completar la limpieza GPS'
    });
  }
}
