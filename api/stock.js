import { requireAuth } from './lib/auth.js';

// Ruta de compatibilidad: las operaciones de stock se centralizan en /api/postgres.
export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (!requireAuth(req, res)) return;

  if (req.method !== 'GET') {
    return res.status(410).json({
      ok: false,
      error: 'La ruta antigua de stock quedó deshabilitada. Utilizá las operaciones de PostgreSQL.'
    });
  }

  try {
    const { getSql } = await import('./lib/db.js');
    const sql = await getSql();
    const [productos, deposito, camionetas, movimientos] = await Promise.all([
      sql`SELECT * FROM productos ORDER BY id`,
      sql`SELECT * FROM deposito ORDER BY producto_id`,
      sql`SELECT * FROM stock_camioneta ORDER BY repartidor_id, producto_id`,
      sql`SELECT * FROM movimientos_stock ORDER BY fecha DESC LIMIT 60`
    ]);
    const porId = new Map(productos.rows.map(p => [String(p.id), p]));
    const depositoNorm = deposito.rows.map(d => {
      const id = String(d.producto_id);
      return {
        ...d,
        nombre: porId.get(id)?.nombre || (id === '43.5' ? 'Tubo 43,5 kg' : id + ' kg'),
        cambio: Number(d.para_cambio || 0),
        es_fraccionado: id === '43.5' ? 1 : 0
      };
    });
    return res.status(200).json({
      ok: true,
      productos: productos.rows,
      deposito: depositoNorm,
      camionetas: camionetas.rows,
      movimientos: movimientos.rows,
      fraccionadas: [],
      _meta: { source: 'postgres', compatibility: true }
    });
  } catch (error) {
    console.error('STOCK POSTGRES ERROR:', error);
    return res.status(503).json({ ok: false, error: 'No se pudo consultar el stock de PostgreSQL.' });
  }
}
