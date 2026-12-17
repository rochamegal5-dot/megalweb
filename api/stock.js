import { requireAuth } from "./lib/auth.js";
// api/stock.js - Lectura de stock desde PostgreSQL local mediante Megal Bridge
// Las operaciones de escritura quedan deshabilitadas hasta migrar el flujo de stock
// a las tablas reales y validar sus movimientos sin afectar datos existentes.
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Content-Type", "application/json");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method === "GET" && !requireAuth(req, res)) return;
  if (req.method !== "GET") {
    return res.status(405).json({
      ok: false,
      error: "Las operaciones de stock están temporalmente deshabilitadas durante la migración."
    });
  }

  let sql;
  try {
    const mod = await import("./lib/bridge-sql.js");
    sql = mod.sql;
  } catch (error) {
    console.error("STOCK BRIDGE ERROR:", error.message);
    return res.status(503).json({
      ok: false,
      error: "Conexión con Megal Bridge no disponible"
    });
  }

  try {
    const [productosResult, depositoResult, camionetasResult, movimientosResult] =
      await Promise.all([
        sql`SELECT id, nombre, precio FROM productos ORDER BY id`,
        sql`SELECT producto_id, llenas, vacias, kilos_en_uso, kilos_restantes,
                    para_cambio, en_uso
             FROM deposito ORDER BY producto_id`,
        sql`SELECT id, repartidor_id, producto_id, llenas, vacias, defectuosas
             FROM stock_camioneta ORDER BY repartidor_id, producto_id`,
        sql`SELECT id, tipo_mov, producto_id, repartidor_id, llenas, vacias,
                    defectuosas, observaciones, fecha
             FROM movimientos_stock ORDER BY fecha DESC LIMIT 60`
      ]);

    const productos = productosResult.rows;
    const productosPorId = new Map(productos.map(p => [String(p.id), p]));

    const deposito = depositoResult.rows.map(d => {
      const productoId = String(d.producto_id);
      const producto = productosPorId.get(productoId) || {};
      return {
        producto_id: productoId,
        nombre: producto.nombre || productoId + " kg",
        llenas: d.llenas,
        vacias: d.vacias,
        cambio: d.para_cambio,
        kilos_en_uso: Number(d.kilos_en_uso || 0),
        kilos_restantes: Number(d.kilos_restantes || 0),
        permite_completo: 1,
        es_fraccionado: productoId === "43.5" ? 1 : 0
      };
    });

    const camionetas = camionetasResult.rows.map(c => ({
      ...c,
      nombre: productosPorId.get(String(c.producto_id))?.nombre || c.producto_id
    }));

    const movimientos = movimientosResult.rows.map(m => ({
      ...m,
      tipo: m.tipo_mov,
      detalle: m.observaciones || m.tipo_mov || "",
      fecha_hora: m.fecha
    }));

    return res.status(200).json({
      ok: true,
      productos,
      deposito,
      camionetas,
      movimientos,
      fraccionadas: [],
      _meta: { source: "postgres-local-readonly" }
    });
  } catch (error) {
    console.error("STOCK READ ERROR:", error.message);
    return res.status(500).json({
      ok: false,
      error: "No se pudo consultar el stock de PostgreSQL"
    });
  }
}
