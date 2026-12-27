import { requireAuth } from './lib/auth.js';

// Inicialización de esquema una sola vez por instancia caliente de Vercel.
// Si falla, se libera la promesa para permitir reintentar en la siguiente petición.
let schemaReady = null;
// api/postgres.js - UNICO BACKEND - POSTGRES ONLY
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();
  const table = (req.query.table || '').toLowerCase();
  const id = req.query.id;
  const isGpsPost = table === 'gps_locations' && req.method === 'POST';
  let sql;
  let device = null;
  try {
    const { getSql } = await import("./lib/db.js");
    sql = await getSql();
    if (!isGpsPost) {
      const authHeader = String(req.headers.authorization || '');
      const rawToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (rawToken) {
        const crypto = await import('node:crypto');
        const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        const found = await sql`SELECT repartidor_id FROM gastrack_devices WHERE token_hash=${tokenHash} AND active=TRUE LIMIT 1`;
        device = found.rows[0] || null;
        if (device) await sql`UPDATE gastrack_devices SET last_seen_at=NOW() WHERE token_hash=${tokenHash} AND active=TRUE`;
      }
      if (!device && !requireAuth(req,res)) return;
    }
    if (device) {
      const allowedGet = ['version','productos','repartidores','deposito','stock_camioneta','jornadas','clientes','ventas','puntos_ruta','configuraciones','gps_locations','cierres'];
      const allowedWrite = req.method === 'POST' && ['deposito','jornadas','ventas','cierres','puntos_ruta'].includes(table);
      if (req.method === 'GET' && !allowedGet.includes(table)) return res.status(403).json({ok:false,error:'Operación no permitida para GasTrack'});
      if (req.method !== 'GET' && !allowedWrite) return res.status(403).json({ok:false,error:'Operación no permitida para GasTrack'});
    }
  } catch (e) {
    console.error("MEGAL BRIDGE:", e.message);
    return res.status(503).json({ data: [], ok: false, error: "Base de datos no disponible" });
  } 
  
  

try {
    if (!schemaReady) {
      schemaReady = (async () => {
    await sql`CREATE TABLE IF NOT EXISTS deposito (producto_id TEXT PRIMARY KEY, llenas INTEGER DEFAULT 0, vacias INTEGER DEFAULT 0, kilos_en_uso DOUBLE PRECISION DEFAULT 0, kilos_restantes DOUBLE PRECISION DEFAULT 0, para_cambio INTEGER DEFAULT 0, en_uso INTEGER DEFAULT 0)`;
    await sql`CREATE TABLE IF NOT EXISTS ventas (id TEXT PRIMARY KEY, fecha TIMESTAMP DEFAULT NOW(), producto_id TEXT, cliente_nombre TEXT, cantidad INTEGER DEFAULT 1, total DOUBLE PRECISION DEFAULT 0, flete DOUBLE PRECISION DEFAULT 0, pago TEXT DEFAULT 'contado', tipo_cliente TEXT DEFAULT 'consumidor_final', modo TEXT DEFAULT 'mostrador', repartidor_id TEXT, kilos DOUBLE PRECISION DEFAULT 0)`;
    await sql`CREATE TABLE IF NOT EXISTS productos (id TEXT PRIMARY KEY, nombre TEXT, tipo TEXT DEFAULT 'gas', precio DOUBLE PRECISION DEFAULT 0)`;
    await sql`CREATE TABLE IF NOT EXISTS clientes (id TEXT PRIMARY KEY, nombre TEXT, telefono TEXT, direccion TEXT, tipo TEXT DEFAULT 'consumidor_final')`;
    await sql`CREATE TABLE IF NOT EXISTS proveedores (id TEXT PRIMARY KEY, nombre TEXT, telefono TEXT, rut TEXT, direccion TEXT)`;
    await sql`CREATE TABLE IF NOT EXISTS repartidores (id TEXT PRIMARY KEY, nombre TEXT, telefono TEXT)`;
    await sql`ALTER TABLE repartidores ADD COLUMN IF NOT EXISTS nombre TEXT DEFAULT ''`;
    await sql`ALTER TABLE repartidores ADD COLUMN IF NOT EXISTS telefono TEXT DEFAULT ''`;
    await sql`ALTER TABLE productos ADD COLUMN IF NOT EXISTS precio_venta DOUBLE PRECISION DEFAULT 0`;
    await sql`ALTER TABLE productos ADD COLUMN IF NOT EXISTS precio_compra DOUBLE PRECISION DEFAULT 0`;
    await sql`CREATE TABLE IF NOT EXISTS finanzas (id SERIAL PRIMARY KEY, fecha DATE DEFAULT CURRENT_DATE, tipo TEXT, categoria TEXT, descripcion TEXT, monto DOUBLE PRECISION DEFAULT 0, metodo_pago TEXT DEFAULT 'contado')`;
    await sql`ALTER TABLE deposito ADD COLUMN IF NOT EXISTS kilos_restantes DOUBLE PRECISION DEFAULT 0`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS kilos DOUBLE PRECISION DEFAULT 0`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS estado_entrega TEXT DEFAULT 'no_aplica'`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS cargado_en_camioneta_at TIMESTAMP`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS repartidor_id TEXT DEFAULT ''`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS tipo_cliente TEXT DEFAULT 'consumidor_final'`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS modo TEXT DEFAULT 'mostrador'`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS pago TEXT DEFAULT 'contado'`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS flete DOUBLE PRECISION DEFAULT 0`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS total DOUBLE PRECISION DEFAULT 0`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS cantidad INTEGER DEFAULT 1`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS cliente_nombre TEXT DEFAULT 'Cliente'`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS producto_id TEXT DEFAULT '13'`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS fecha_hora TIMESTAMP DEFAULT NOW()`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS tipo_venta TEXT DEFAULT 'mostrador'`;
    // CORREGIDO: antes decía ALTER TABLE sin tabla, daba 500
    await sql`ALTER TABLE deposito ADD COLUMN IF NOT EXISTS kilos_en_uso DOUBLE PRECISION DEFAULT 0`;
    await sql`ALTER TABLE deposito ADD COLUMN IF NOT EXISTS para_cambio INTEGER DEFAULT 0`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS fecha_local TEXT DEFAULT ''`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS hoy TEXT DEFAULT ''`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS canal TEXT DEFAULT 'mostrador'`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS tipo TEXT DEFAULT 'solo_gas'`;
    await sql`CREATE TABLE IF NOT EXISTS gps_locations (id SERIAL PRIMARY KEY, repartidor_id TEXT, device_id TEXT, lat DOUBLE PRECISION, lng DOUBLE PRECISION, latitude DOUBLE PRECISION, longitude DOUBLE PRECISION, velocidad DOUBLE PRECISION, speed DOUBLE PRECISION, bateria DOUBLE PRECISION, battery DOUBLE PRECISION, fecha_local TEXT, hoy TEXT, created_at TIMESTAMPTZ DEFAULT NOW())`;
    await sql`ALTER TABLE gps_locations ADD COLUMN IF NOT EXISTS event_id TEXT`;
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS gps_locations_event_id_uidx ON gps_locations (event_id) WHERE event_id IS NOT NULL`;
    await sql`CREATE TABLE IF NOT EXISTS puntos_ref (id TEXT PRIMARY KEY, nombre TEXT, direccion TEXT, lat DOUBLE PRECISION, lng DOUBLE PRECISION, latitud DOUBLE PRECISION, longitud DOUBLE PRECISION)`;
    await sql`CREATE TABLE IF NOT EXISTS cierres (id TEXT PRIMARY KEY, repartidor_id TEXT DEFAULT '', tipo TEXT DEFAULT 'parcial', monto DOUBLE PRECISION DEFAULT 0, detalle TEXT DEFAULT '', total_vendido DOUBLE PRECISION DEFAULT 0, fecha TIMESTAMP DEFAULT NOW())`;
    await sql`CREATE TABLE IF NOT EXISTS jornadas (id TEXT PRIMARY KEY, repartidor_id TEXT DEFAULT '', fecha TEXT DEFAULT '', hora_salida TEXT DEFAULT '', hora_cierre TEXT DEFAULT '', km_inicio INTEGER DEFAULT 0, km_final INTEGER DEFAULT 0, km_recorridos INTEGER DEFAULT 0, stock_11_inicial INTEGER DEFAULT 0, stock_13_inicial INTEGER DEFAULT 0, stock_45_inicial INTEGER DEFAULT 0, cambio_inicial DOUBLE PRECISION DEFAULT 0, estado TEXT DEFAULT 'abierta')`;
    await sql`ALTER TABLE jornadas ADD COLUMN IF NOT EXISTS km_final INTEGER DEFAULT 0`;
    await sql`ALTER TABLE jornadas ADD COLUMN IF NOT EXISTS km_recorridos INTEGER DEFAULT 0`;
    await sql`CREATE TABLE IF NOT EXISTS stock_camioneta (id TEXT PRIMARY KEY, repartidor_id TEXT DEFAULT '', producto_id TEXT DEFAULT '', llenas INTEGER DEFAULT 0, vacias INTEGER DEFAULT 0, defectuosas INTEGER DEFAULT 0)`;
    await sql`CREATE TABLE IF NOT EXISTS stock_ (id TEXT PRIMARY KEY, producto_id TEXT DEFAULT '', llenas INTEGER DEFAULT 0, vacias INTEGER DEFAULT 0, defectuosas INTEGER DEFAULT 0)`;
    await sql`CREATE TABLE IF NOT EXISTS movimientos_stock (id TEXT PRIMARY KEY, tipo_mov TEXT DEFAULT '', producto_id TEXT DEFAULT '', repartidor_id TEXT DEFAULT '', llenas INTEGER DEFAULT 0, vacias INTEGER DEFAULT 0, defectuosas INTEGER DEFAULT 0, observaciones TEXT DEFAULT '', referencia_id TEXT DEFAULT '', fecha TIMESTAMP DEFAULT NOW())`;
    await sql`CREATE TABLE IF NOT EXISTS stock_deposito (id TEXT PRIMARY KEY, producto_id TEXT DEFAULT '', llenas INTEGER DEFAULT 0, vacias INTEGER DEFAULT 0, defectuosas INTEGER DEFAULT 0)`;
    await sql`CREATE TABLE IF NOT EXISTS stock_deposito_historial (id BIGSERIAL PRIMARY KEY, fecha_hora TIMESTAMPTZ NOT NULL DEFAULT NOW(), fecha_local TEXT NOT NULL DEFAULT '', tipo_cierre TEXT NOT NULL DEFAULT '', stock JSONB NOT NULL DEFAULT '[]'::jsonb)`;
    await sql`CREATE TABLE IF NOT EXISTS cierres_caja (id SERIAL PRIMARY KEY, tipo TEXT, fecha TEXT, fecha_local TEXT, hoy TEXT, total_ventas DOUBLE PRECISION DEFAULT 0, cantidad_ventas INTEGER DEFAULT 0, cambio_inicial DOUBLE PRECISION DEFAULT 0, efectivo_esperado DOUBLE PRECISION DEFAULT 0, efectivo_real DOUBLE PRECISION DEFAULT 0, diferencia DOUBLE PRECISION DEFAULT 0, nota TEXT DEFAULT '', canal TEXT DEFAULT 'mostrador')`;
    await sql`CREATE TABLE IF NOT EXISTS aperturas_camioneta (id TEXT PRIMARY KEY, repartidor_id TEXT NOT NULL, fecha TEXT NOT NULL, cambio_inicial DOUBLE PRECISION DEFAULT 0, creado_en TIMESTAMPTZ DEFAULT NOW())`;
    await sql`CREATE TABLE IF NOT EXISTS arqueos_camioneta (id TEXT PRIMARY KEY, repartidor_id TEXT NOT NULL, fecha TEXT NOT NULL, fecha_hora TIMESTAMPTZ DEFAULT NOW(), jornada_id TEXT DEFAULT '', total_ventas DOUBLE PRECISION DEFAULT 0, cantidad_ventas INTEGER DEFAULT 0, efectivo_operaciones INTEGER DEFAULT 0, efectivo_monto DOUBLE PRECISION DEFAULT 0, tarjeta_operaciones INTEGER DEFAULT 0, tarjeta_monto DOUBLE PRECISION DEFAULT 0, transferencia_operaciones INTEGER DEFAULT 0, transferencia_monto DOUBLE PRECISION DEFAULT 0, fiado_operaciones INTEGER DEFAULT 0, fiado_monto DOUBLE PRECISION DEFAULT 0, cambio_inicial DOUBLE PRECISION DEFAULT 0, efectivo_esperado DOUBLE PRECISION DEFAULT 0, efectivo_real DOUBLE PRECISION DEFAULT 0, diferencia DOUBLE PRECISION DEFAULT 0, nota TEXT DEFAULT '')`;
    await sql`CREATE TABLE IF NOT EXISTS puntos_ruta (id TEXT PRIMARY KEY, nombre TEXT DEFAULT '', telefono TEXT DEFAULT '', latitud DOUBLE PRECISION DEFAULT 0, longitud DOUBLE PRECISION DEFAULT 0, tipo TEXT DEFAULT '', categoria TEXT DEFAULT '', fecha TIMESTAMP DEFAULT NOW())`;
    await sql`CREATE TABLE IF NOT EXISTS configuraciones (id TEXT PRIMARY KEY, clave TEXT DEFAULT '', valor TEXT DEFAULT '')`;
    // === FINANZAS - DEUDAS / CHEQUES / NOTAS / TERCEROS - NUEVO ===
    await sql`CREATE TABLE IF NOT EXISTS deudas (id TEXT PRIMARY KEY, tipo TEXT, proveedor_id TEXT DEFAULT '', proveedor_nombre TEXT DEFAULT '', concepto TEXT DEFAULT '', total DOUBLE PRECISION DEFAULT 0, pagado DOUBLE PRECISION DEFAULT 0, saldo DOUBLE PRECISION DEFAULT 0, cuota_mensual DOUBLE PRECISION DEFAULT 0, estado TEXT DEFAULT 'abierta', fecha TEXT DEFAULT '', vencimiento TEXT DEFAULT '')`;
    await sql`CREATE TABLE IF NOT EXISTS cheques (id TEXT PRIMARY KEY, tipo TEXT, numero TEXT DEFAULT '', banco TEXT DEFAULT '', tercero_nombre TEXT DEFAULT '', proveedor_id TEXT DEFAULT '', proveedor_nombre TEXT DEFAULT '', monto DOUBLE PRECISION DEFAULT 0, fecha_emision TEXT DEFAULT '', fecha_vencimiento TEXT DEFAULT '', estado TEXT DEFAULT 'en_cartera', fecha_pago TEXT DEFAULT '')`;
    await sql`CREATE TABLE IF NOT EXISTS notas_credito (id TEXT PRIMARY KEY, proveedor_id TEXT DEFAULT '', proveedor_nombre TEXT DEFAULT '', motivo TEXT DEFAULT '', monto DOUBLE PRECISION DEFAULT 0, fecha TEXT DEFAULT '', aplicado TEXT DEFAULT 'no')`;
    await sql`CREATE TABLE IF NOT EXISTS terceros (id TEXT PRIMARY KEY, nombre TEXT, telefono TEXT DEFAULT '', tipo TEXT DEFAULT 'prestamista', activo INTEGER DEFAULT 1)`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS origen TEXT DEFAULT 'mostrador'`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS cliente_id TEXT DEFAULT ''`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS cantidad_llenas INTEGER DEFAULT 0`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS cantidad_vacias INTEGER DEFAULT 0`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS cantidad_defectuosas INTEGER DEFAULT 0`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS metodo_pago TEXT DEFAULT 'efectivo'`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS estado TEXT DEFAULT 'Cobrado'`;
    await sql`ALTER TABLE puntos_ref ADD COLUMN IF NOT EXISTS tipo TEXT DEFAULT ''`;
    await sql`ALTER TABLE puntos_ref ADD COLUMN IF NOT EXISTS categoria TEXT DEFAULT ''`;
    await sql`ALTER TABLE puntos_ruta ADD COLUMN IF NOT EXISTS origen TEXT DEFAULT 'sin_clasificar'`;

      })().catch(error => { schemaReady = null; throw error; });
    }
    await schemaReady;

    // No crear stock ficticio automáticamente. Los módulos comerciales están en etapa de prueba
    // y el balance inicial debe ser cargado explícitamente desde la web.
       if (req.method === 'GET') {
      let rows = [];
      if (table === '') rows = (await sql`SELECT * FROM deposito ORDER BY producto_id`).rows;
      // CORREGIDO: faltaba el GET de deposito, por eso la App veía stock vacío
      else if (table === 'deposito') rows = (await sql`SELECT * FROM deposito ORDER BY producto_id`).rows;
      else if (table === 'version') rows = [{version:'gastrack-inventory-20261214-v2'}];
      else if (table === 'ventas') rows = (await sql`SELECT * FROM ventas ORDER BY fecha DESC LIMIT 500`).rows;
      else if (table === 'productos') rows = (await sql`SELECT * FROM productos ORDER BY id`).rows;
      else if (table === 'clientes') rows = (await sql`SELECT * FROM clientes ORDER BY nombre`).rows;
      else if (table === 'proveedores') rows = (await sql`SELECT * FROM proveedores ORDER BY nombre`).rows;
      else if (table === 'repartidores') rows = (await sql`SELECT * FROM repartidores ORDER BY nombre`).rows;
      else if (table === 'gps_locations') {
        // Limpieza 48hs también al LEER, no solo al ESCRIBIR
        // Así aunque la camioneta esté apagada, nunca ves nada de más de 48hs
        try { await sql`DELETE FROM gps_locations WHERE created_at < NOW() - INTERVAL '48 hours'`; } catch(e) {}
        // Mostrar el historial completo de las últimas 48 horas; los registros antiguos sin timestamp se conservan por seguridad.
        rows = (await sql`SELECT * FROM gps_locations WHERE created_at IS NULL OR created_at >= NOW() - INTERVAL '48 hours' ORDER BY created_at DESC NULLS LAST, id DESC`).rows;
      }
      else if (table === 'puntos_ref') rows = (await sql`SELECT * FROM puntos_ref ORDER BY nombre`).rows;
      else if (table === 'finanzas') rows = (await sql`SELECT * FROM finanzas ORDER BY fecha DESC LIMIT 200`).rows;
      else if (table === 'cierres') rows = (await sql`SELECT * FROM cierres ORDER BY fecha DESC LIMIT 200`).rows;
      else if (table === 'cierres_caja') rows = (await sql`SELECT * FROM cierres_caja ORDER BY id DESC LIMIT 200`).rows;
      else if (table === 'aperturas_camioneta') rows = (await sql`SELECT * FROM aperturas_camioneta ORDER BY fecha DESC, creado_en DESC LIMIT 500`).rows;
      else if (table === 'arqueos_camioneta') rows = (await sql`SELECT * FROM arqueos_camioneta ORDER BY fecha_hora DESC LIMIT 500`).rows;
      else if (table === 'stock_deposito') rows = (await sql`SELECT * FROM stock_deposito ORDER BY producto_id`).rows;
      else if (table === 'stock_deposito_historial') rows = (await sql`SELECT id,fecha_hora,fecha_local,tipo_cierre,stock FROM stock_deposito_historial ORDER BY fecha_hora DESC LIMIT 500`).rows;
      else if (table === 'jornadas') rows = (await sql`SELECT * FROM jornadas ORDER BY fecha DESC LIMIT 200`).rows;
      else if (table === 'stock_camioneta') rows = (await sql`SELECT * FROM stock_camioneta`).rows;
      else if (table === 'stock_') rows = (await sql`SELECT * FROM stock_`).rows;
      else if (table === 'movimientos_stock') rows = (await sql`SELECT * FROM movimientos_stock ORDER BY fecha DESC LIMIT 500`).rows;
      else if (table === 'puntos_ruta') rows = (await sql`SELECT * FROM puntos_ruta ORDER BY nombre`).rows;
      else if (table === 'configuraciones') rows = (await sql`SELECT * FROM configuraciones`).rows;
      // === FINANZAS - NUEVO ===
      else if (table === 'deudas') rows = (await sql`SELECT * FROM deudas ORDER BY fecha DESC LIMIT 200`).rows;
      else if (table === 'cheques') rows = (await sql`SELECT * FROM cheques ORDER BY fecha_vencimiento LIMIT 200`).rows;
      else if (table === 'notas_credito') rows = (await sql`SELECT * FROM notas_credito ORDER BY fecha DESC LIMIT 200`).rows;
      else if (table === 'terceros') rows = (await sql`SELECT * FROM terceros ORDER BY nombre`).rows;
      else return res.status(404).json({ok:false,error:'Tabla no reconocida: '+table});
      if (device) {
        if (table === 'repartidores') rows = rows.filter(x => String(x.id) === String(device.repartidor_id));
        if (table === 'stock_camioneta') rows = rows.filter(x => String(x.repartidor_id) === String(device.repartidor_id));
        if (table === 'jornadas' || table === 'ventas' || table === 'cierres' || table === 'gps_locations') rows = rows.filter(x => String(x.repartidor_id) === String(device.repartidor_id));
      }
      return res.status(200).json({ data: rows, ok: true });
    }

    if (req.method === 'DELETE') {
      if (!id) return res.status(200).json({ ok: false, error: 'falta id' });
      try {
        if (table === 'ventas') return res.status(409).json({ok:false,error:'No se permite borrar ventas desde aquí porque puede alterar el inventario. Registrá una anulación con reversión de stock.'});
        else if (table === 'productos') await sql`DELETE FROM productos WHERE id=${id}`;
        else if (table === 'clientes') await sql`DELETE FROM clientes WHERE id=${id}`;
        else if (table === 'proveedores') await sql`DELETE FROM proveedores WHERE id=${id}`;
        else if (table === 'repartidores') await sql`DELETE FROM repartidores WHERE id=${id}`;
        else if (table === 'finanzas') await sql`DELETE FROM finanzas WHERE id=${parseInt(id)}`;
        else if (table === 'puntos_ref') await sql`DELETE FROM puntos_ref WHERE id=${id}`;
        else if (table === 'cierres') await sql`DELETE FROM cierres WHERE id=${id}`;
        else if (table === 'cierres_caja') await sql`DELETE FROM cierres_caja WHERE id=${parseInt(id)}`;
        else if (table === 'stock_deposito_historial') { const borrado=await sql`DELETE FROM stock_deposito_historial WHERE id=${parseInt(id)} AND fecha_hora <= NOW() - INTERVAL '7 days' RETURNING id`; if(!borrado.rows.length) return res.status(409).json({ok:false,error:'El registro debe tener al menos 7 días para poder borrarse.'}); }
        else if (table === 'jornadas') await sql`DELETE FROM jornadas WHERE id=${id}`;
        else if (table === 'movimientos_stock') return res.status(409).json({ok:false,error:'Los movimientos de stock son auditoría y no se pueden borrar.'});
        else if (table === 'puntos_ruta') await sql`DELETE FROM puntos_ruta WHERE id=${id}`;
        else if (table === 'stock_camioneta') return res.status(409).json({ok:false,error:'El stock de camioneta solo se modifica mediante transferencias registradas.'});
        else if (table === 'stock_deposito') return res.status(409).json({ok:false,error:'El stock de depósito no se puede borrar directamente.'});
        // === FINANZAS - NUEVO ===
        else if (table === 'deudas') await sql`DELETE FROM deudas WHERE id=${id}`;
        else if (table === 'cheques') await sql`DELETE FROM cheques WHERE id=${id}`;
        else if (table === 'notas_credito') await sql`DELETE FROM notas_credito WHERE id=${id}`;
        else if (table === 'terceros') await sql`DELETE FROM terceros WHERE id=${id}`;
      } catch (e) {
        console.error('API POSTGRES DELETE ERROR:', e);
        return res.status(500).json({ok:false,error:'No se pudo completar la eliminación.'});
      }
      return res.status(200).json({ ok: true });
    }
      if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      if (device && table === 'deposito' && body.accion !== 'transferir_camioneta') return res.status(403).json({ok:false,error:'Operación no permitida desde GasTrack.'});
      if (device && table === 'ventas') {
        if (String(body.origen || body.canal || '') !== 'app' && String(body.canal || '') !== 'reparto') return res.status(403).json({ok:false,error:'El celular solo puede registrar ventas de reparto.'});
        if (String(body.producto_id || '') === '45') return res.status(403).json({ok:false,error:'El tubo de 45 kg se vende en mostrador y se asigna al repartidor desde Megalweb.'});
        body.repartidor_id = String(device.repartidor_id);
        body.origen = 'app';
        body.canal = 'reparto';
      }
      if (device && table === 'jornadas' && String(body.repartidor_id || device.repartidor_id) !== String(device.repartidor_id)) return res.status(403).json({ok:false,error:'Jornada de otro repartidor no permitida.'});
      if (device && table === 'jornadas') body.repartidor_id = String(device.repartidor_id);
      if (device && table === 'cierres') body.repartidor_id = String(device.repartidor_id);
      if (device && table === 'puntos_ruta' && !['encontrado','parada_sin_venta'].includes(String(body.tipo||''))) return res.status(403).json({ok:false,error:'Tipo de punto no permitido desde GasTrack.'});

      // === DEPOSITO ===
      if (table === 'deposito') {
        if (body.accion === 'cargar_venta_tubo45') {
          const ventaId=String(body.venta_id||'');
          const rep=String(body.repartidor_id||'');
          if(!ventaId||!rep) return res.status(400).json({ok:false,error:'Falta la venta o el repartidor.'});
          try {
            // Una sola sentencia SQL: el adaptador Megal Bridge no implementa
            // sql.begin. Los bloqueos y todos los cambios quedan en la misma
            // transacción implícita de PostgreSQL.
            const resultado=await sql`
              WITH venta AS MATERIALIZED (
                SELECT id,producto_id,cantidad,estado_entrega,repartidor_id
                FROM ventas WHERE id=${ventaId} FOR UPDATE
              ),
              deposito_estado AS MATERIALIZED (
                SELECT producto_id,llenas FROM deposito WHERE producto_id='45' FOR UPDATE
              ),
              camiones AS MATERIALIZED (
                SELECT id FROM stock_camioneta
                WHERE repartidor_id=${rep} AND producto_id='45'
                ORDER BY id FOR UPDATE
              ),
              camiones_count AS MATERIALIZED (
                SELECT COUNT(*)::int AS cantidad FROM camiones
              ),
              elegible AS MATERIALIZED (
                SELECT v.id,v.cantidad,c.id AS camion_id
                FROM venta v
                JOIN deposito_estado d ON d.producto_id='45'
                CROSS JOIN camiones_count cc
                LEFT JOIN camiones c ON TRUE
                WHERE v.producto_id='45'
                  AND v.estado_entrega='pendiente_carga'
                  AND v.cantidad>=1
                  AND COALESCE(d.llenas,0)>=v.cantidad
                  AND cc.cantidad<=1
                  AND NOT EXISTS (SELECT 1 FROM movimientos_stock WHERE id='MOV_CARGA_' || v.id)
              ),
              deposito_actualizado AS (
                UPDATE deposito d
                SET llenas=COALESCE(d.llenas,0)-e.cantidad
                FROM elegible e
                WHERE d.producto_id='45'
                RETURNING d.producto_id
              ),
              camion_actualizado AS (
                UPDATE stock_camioneta s
                SET llenas=COALESCE(s.llenas,0)+e.cantidad
                FROM elegible e CROSS JOIN deposito_actualizado d
                WHERE s.id=e.camion_id
                RETURNING s.id
              ),
              camion_insertado AS (
                INSERT INTO stock_camioneta (id,repartidor_id,producto_id,llenas,vacias,defectuosas)
                SELECT 'ST45_' || ${rep} || '_' || e.id,${rep},'45',e.cantidad,0,0
                FROM elegible e CROSS JOIN deposito_actualizado d
                WHERE e.camion_id IS NULL
                RETURNING id
              ),
              venta_actualizada AS (
                UPDATE ventas v
                SET repartidor_id=${rep},estado_entrega='cargado',cargado_en_camioneta_at=NOW()
                FROM elegible e
                WHERE v.id=e.id
                  AND EXISTS (SELECT 1 FROM deposito_actualizado)
                  AND (EXISTS (SELECT 1 FROM camion_actualizado) OR EXISTS (SELECT 1 FROM camion_insertado))
                RETURNING v.id
              ),
              movimiento AS (
                INSERT INTO movimientos_stock
                  (id,tipo_mov,producto_id,repartidor_id,llenas,vacias,defectuosas,observaciones,referencia_id,fecha)
                SELECT 'MOV_CARGA_' || v.id,'carga_pedido_45','45',${rep},v.cantidad,0,0,
                       'Carga de venta pendiente ' || v.id,v.id,NOW()
                FROM venta_actualizada u
                JOIN venta v ON v.id=u.id
                ON CONFLICT (id) DO NOTHING
                RETURNING id
              )
              SELECT
                CASE
                  WHEN EXISTS (SELECT 1 FROM movimiento) THEN 'ok'
                  WHEN EXISTS (SELECT 1 FROM venta WHERE estado_entrega='cargado' AND repartidor_id=${rep}) THEN 'duplicada'
                  WHEN EXISTS (SELECT 1 FROM venta WHERE estado_entrega='cargado') THEN 'ya_cargada'
                  WHEN NOT EXISTS (SELECT 1 FROM venta) THEN 'no_encontrada'
                  WHEN EXISTS (SELECT 1 FROM venta WHERE producto_id<>'45') THEN 'no_valida'
                  WHEN EXISTS (SELECT 1 FROM venta WHERE estado_entrega<>'pendiente_carga') THEN 'no_pendiente'
                  WHEN NOT EXISTS (SELECT 1 FROM deposito_estado)
                    OR COALESCE((SELECT llenas FROM deposito_estado),0)<COALESCE((SELECT cantidad FROM venta),0) THEN 'sin_stock'
                  WHEN (SELECT cantidad FROM camiones_count)>1 THEN 'stock_duplicado'
                  WHEN EXISTS (SELECT 1 FROM movimientos_stock WHERE id='MOV_CARGA_' || ${ventaId}) THEN 'movimiento_existente'
                  ELSE 'no_procesada'
                END AS estado,
                (SELECT cantidad FROM venta LIMIT 1) AS cantidad
            `;
            const estado=resultado.rows[0]?.estado;
            if(estado==='ok') return res.status(200).json({ok:true,id:ventaId,repartidor_id:rep,cantidad:Number(resultado.rows[0].cantidad)});
            if(estado==='duplicada') return res.status(200).json({ok:true,duplicada:true});
            const mensajes={
              no_encontrada:'No se encontró la venta indicada.',
              no_valida:'La venta no corresponde a un tubo de 45 kg.',
              ya_cargada:'Esta venta ya fue cargada a otro repartidor.',
              no_pendiente:'La venta no está pendiente de carga.',
              sin_stock:'No hay suficientes tubos llenos en el depósito central.',
              stock_duplicado:'Hay registros duplicados de tubo 45 kg para esa camioneta.',
              movimiento_existente:'La venta ya tiene un movimiento de carga registrado; revisá el stock antes de reintentar.'
            };
            return res.status(409).json({ok:false,error:mensajes[estado]||'No se pudo cargar el tubo a la camioneta.'});
          } catch(e) {
            console.error('CARGA VENTA TUBO 45:',e);
            return res.status(409).json({ok:false,error:'No se pudo completar la carga del tubo de 45 kg.'});
          }
        }
        if (body.accion === 'recibir_vacio_tubo45') {
          const rep=String(body.repartidor_id||'');
          const cantidad=Number(body.cantidad||body.vacias);
          const movId=String(body.movimiento_id||'');
          if(!rep||!movId||!Number.isInteger(cantidad)||cantidad<1) return res.status(400).json({ok:false,error:'Indicá repartidor, cantidad de vacíos y referencia del movimiento.'});
          const recibido=await sql`
            WITH bloqueo AS MATERIALIZED (
              SELECT pg_advisory_xact_lock(hashtext(${rep} || '|45'))
            ),
            camion_estado AS MATERIALIZED (
              SELECT id,llenas FROM stock_camioneta
              WHERE repartidor_id=${rep} AND producto_id='45'
              ORDER BY id LIMIT 1 FOR UPDATE
            ),
            deposito_estado AS MATERIALIZED (
              SELECT producto_id FROM deposito WHERE producto_id='45' FOR UPDATE
            ),
            camion_actualizado AS (
              UPDATE stock_camioneta s
              SET llenas=COALESCE(s.llenas,0)-${cantidad}
              FROM camion_estado c,bloqueo,deposito_estado d
              WHERE s.id=c.id AND COALESCE(c.llenas,0)>=${cantidad}
                AND NOT EXISTS (SELECT 1 FROM movimientos_stock WHERE id=${movId})
              RETURNING s.id
            ),
            actualizado AS (
              UPDATE deposito d SET vacias=COALESCE(d.vacias,0)+${cantidad}
              FROM bloqueo,camion_actualizado c
              WHERE d.producto_id='45'
                AND NOT EXISTS (SELECT 1 FROM movimientos_stock WHERE id=${movId})
              RETURNING d.vacias
            ),
            movimiento AS (
              INSERT INTO movimientos_stock (id,tipo_mov,producto_id,repartidor_id,llenas,vacias,defectuosas,observaciones,referencia_id,fecha)
              SELECT ${movId},'retorno_vacio_45','45',${rep},0,${cantidad},0,'Retorno de tubos vacíos al depósito central',${movId},NOW()
              FROM actualizado ON CONFLICT (id) DO NOTHING RETURNING id
            ) SELECT vacias FROM actualizado
          `;
          if(!recibido.rows.length) {
            const dup=await sql`SELECT id FROM movimientos_stock WHERE id=${movId}`;
            if(dup.rows.length) return res.status(200).json({ok:true,duplicada:true});
            return res.status(409).json({ok:false,error:'La camioneta no tiene suficientes tubos 45 kg cargados para registrar ese retorno, o falta el balance del depósito central.'});
          }
          return res.status(200).json({ok:true,vacias:recibido.rows[0].vacias});
        }
        if (body.accion === 'ingreso_remito') {
          const pid=String(body.producto_id||'');
          const trae=Number(body.trae_llenas)||0;
          const nuevosCompletos=Number(body.nuevos_completos)||0;
          const nuevosVacios=Number(body.nuevos_vacios)||0;
          const llevaVacias=Number(body.lleva_vacias)||0;
          const llevaCambio=Number(body.lleva_cambio)||0;
          const movId=String(body.movimiento_id||'');
          const enteros=[trae,nuevosCompletos,nuevosVacios,llevaVacias,llevaCambio];
          if(!['11','13','45','43.5'].includes(pid)||!movId||enteros.some(n=>!Number.isInteger(n)||n<0)) {
            return res.status(400).json({ok:false,error:'Datos de remito inválidos.'});
          }
          if(nuevosCompletos>trae||trae-nuevosCompletos!==llevaVacias+llevaCambio||enteros.every(n=>n===0)) {
            return res.status(400).json({ok:false,error:'El remito no está equilibrado o no contiene movimientos.'});
          }
          const proveedor=String(body.proveedor||'Proveedor');
          const numero=String(body.numero||'S/N');
          const obs='Proveedor: '+proveedor+'; Remito: '+numero+'; Compra completa: '+nuevosCompletos+'; Compra envase vacío: '+nuevosVacios+'; Recargas: '+(trae-nuevosCompletos)+'; Retira vacías: '+llevaVacias+'; Retira cambios: '+llevaCambio;
          const mov=await sql`
            WITH actualizado AS (
              INSERT INTO deposito (producto_id,llenas,vacias,kilos_en_uso,kilos_restantes,para_cambio,en_uso)
              SELECT ${pid},${trae},${nuevosVacios-llevaVacias},0,0,0,0
              WHERE ${llevaVacias}=0 AND ${llevaCambio}=0
                AND NOT EXISTS (SELECT 1 FROM movimientos_stock WHERE id=${movId})
              ON CONFLICT (producto_id) DO UPDATE
              SET llenas=COALESCE(deposito.llenas,0)+${trae},
                  vacias=COALESCE(deposito.vacias,0)-${llevaVacias}+${nuevosVacios},
                  para_cambio=COALESCE(deposito.para_cambio,0)-${llevaCambio}
              WHERE COALESCE(deposito.vacias,0)>=${llevaVacias}
                AND COALESCE(deposito.para_cambio,0)>=${llevaCambio}
                AND NOT EXISTS (SELECT 1 FROM movimientos_stock WHERE id=${movId})
              RETURNING llenas,vacias,para_cambio
            ),
            registrado AS (
              INSERT INTO movimientos_stock
                (id,tipo_mov,producto_id,repartidor_id,llenas,vacias,defectuosas,observaciones,referencia_id,fecha)
              SELECT ${movId},'ingreso_remito',${pid},'',${trae},${nuevosVacios-llevaVacias},-${llevaCambio},${obs},${numero},NOW()
              FROM actualizado
              ON CONFLICT (id) DO NOTHING
              RETURNING id
            )
            SELECT llenas,vacias,para_cambio FROM actualizado
          `;
          if(!mov.rows.length) {
            const duplicada=await sql`SELECT id FROM movimientos_stock WHERE id=${movId}`;
            if(duplicada.rows.length) return res.status(200).json({ok:true,duplicada:true});
            return res.status(409).json({ok:false,error:'Stock insuficiente para retirar vacías/cambios o no se pudo aplicar el remito.'});
          }
          const m=mov.rows[0];
          return res.status(200).json({ok:true,llenas:m.llenas,vacias:m.vacias,para_cambio:m.para_cambio});
        }
        if (body.accion === 'transferir_camioneta') {
          const pid=String(body.producto_id||'');
          const rep=device ? String(device.repartidor_id) : String(body.repartidor_id||'');
          if (device && body.repartidor_id && String(body.repartidor_id)!==rep) return res.status(403).json({ok:false,error:'El celular solo puede operar con su repartidor vinculado.'});
          if (device && pid === '45') return res.status(403).json({ok:false,error:'El tubo de 45 kg se carga únicamente desde la venta pendiente en Megalweb.'});
          const tipo=String(body.tipo_mov||'');
          const llenas=Number(body.llenas)||0;
          const vacias=Number(body.vacias)||0;
          const defectuosas=Number(body.defectuosas)||0;
          const movId=String(body.movimiento_id||'');
          if(!['11','13','45'].includes(pid)||!rep||!['carga_camioneta','recarga_camioneta','devolver_camioneta'].includes(tipo)||!movId||
             ![llenas,vacias,defectuosas].every(n=>Number.isInteger(n)&&n>=0)||
             (llenas+vacias+defectuosas===0)||
             (tipo==='carga_camioneta'&&(vacias!==0||defectuosas!==0))) {
            return res.status(400).json({ok:false,error:'Datos de transferencia inválidos. La camioneta solo admite 11, 13 y 45 kg.'});
          }
          const idCamioneta=String(body.id_camioneta||movId);
          const mov=await sql`
            WITH bloqueo AS MATERIALIZED (
              SELECT pg_advisory_xact_lock(hashtext(${rep} || '|' || ${pid}))
            ),
            deposito_estado AS MATERIALIZED (
              SELECT d.producto_id,d.llenas
              FROM deposito d,bloqueo
              WHERE d.producto_id=${pid}
              FOR UPDATE
            ),
            camion_estado AS MATERIALIZED (
              SELECT s.id,s.llenas,s.vacias,s.defectuosas
              FROM stock_camioneta s,bloqueo
              WHERE s.repartidor_id=${rep} AND s.producto_id=${pid}
              ORDER BY s.id
              LIMIT 1
              FOR UPDATE
            ),
            camion_cantidad AS MATERIALIZED (
              SELECT COUNT(*)::int AS cantidad
              FROM stock_camioneta s,bloqueo
              WHERE s.repartidor_id=${rep} AND s.producto_id=${pid}
            ),
            valido AS MATERIALIZED (
              SELECT d.producto_id,COALESCE(c.id,'') AS camion_id
              FROM deposito_estado d
              CROSS JOIN camion_cantidad cc
              LEFT JOIN camion_estado c ON TRUE
              WHERE cc.cantidad<=1
                AND NOT EXISTS (SELECT 1 FROM movimientos_stock WHERE id=${movId})
                AND (
                  (${tipo}='devolver_camioneta' AND cc.cantidad=1
                    AND COALESCE(c.llenas,0)>=${llenas}
                    AND COALESCE(c.vacias,0)>=${vacias}
                    AND COALESCE(c.defectuosas,0)>=${defectuosas})
                  OR
                  (${tipo}<>'devolver_camioneta' AND COALESCE(d.llenas,0)>=${llenas}
                    AND ((cc.cantidad=0 AND ${vacias}=0 AND ${defectuosas}=0)
                      OR (cc.cantidad=1 AND COALESCE(c.vacias,0)>=${vacias} AND COALESCE(c.defectuosas,0)>=${defectuosas})))
                )
            ),
            deposito_actualizado AS (
              UPDATE deposito d
              SET llenas=COALESCE(d.llenas,0)+CASE WHEN ${tipo}='devolver_camioneta' THEN ${llenas} ELSE (0 - (${llenas}::integer)) END,
                  vacias=COALESCE(d.vacias,0)+${vacias},
                  para_cambio=COALESCE(d.para_cambio,0)+${defectuosas}
              FROM valido v
              WHERE d.producto_id=v.producto_id
              RETURNING d.producto_id,d.llenas,d.vacias,d.para_cambio
            ),
            camion_actualizado AS (
              UPDATE stock_camioneta s
              SET llenas=COALESCE(s.llenas,0)+CASE WHEN ${tipo}='devolver_camioneta' THEN (0 - (${llenas}::integer)) ELSE ${llenas}::integer END,
                  vacias=COALESCE(s.vacias,0) - (${vacias}::integer),
                  defectuosas=COALESCE(s.defectuosas,0) - (${defectuosas}::integer)
              FROM valido v,deposito_actualizado d
              WHERE s.id=v.camion_id AND v.camion_id<>''
              RETURNING s.producto_id
            ),
            camion_creado AS (
              INSERT INTO stock_camioneta (id,repartidor_id,producto_id,llenas,vacias,defectuosas)
              SELECT ${idCamioneta},${rep},${pid},${llenas},0,0
              FROM valido v,deposito_actualizado d
              WHERE v.camion_id='' AND ${tipo}<>'devolver_camioneta'
              RETURNING producto_id
            ),
            aplicado AS (
              SELECT d.producto_id
              FROM deposito_actualizado d
              WHERE EXISTS (SELECT 1 FROM camion_actualizado c WHERE c.producto_id=d.producto_id)
                 OR EXISTS (SELECT 1 FROM camion_creado c WHERE c.producto_id=d.producto_id)
            ),
            registrado AS (
              INSERT INTO movimientos_stock
                (id,tipo_mov,producto_id,repartidor_id,llenas,vacias,defectuosas,observaciones,referencia_id,fecha)
              SELECT ${movId},${tipo},${pid},${rep},CASE WHEN ${tipo}='devolver_camioneta' THEN (0 - (${llenas}::integer)) ELSE ${llenas}::integer END,(0 - (${vacias}::integer)),(0 - (${defectuosas}::integer)),
                ${tipo==='carga_camioneta'?'Carga de inicio de jornada':tipo==='devolver_camioneta'?'Devolución al depósito':'Recarga desde depósito'},${movId},NOW()
              FROM aplicado
              ON CONFLICT (id) DO NOTHING
              RETURNING id
            )
            SELECT d.llenas,d.vacias,d.para_cambio
            FROM deposito_actualizado d
            JOIN aplicado a ON a.producto_id=d.producto_id
          `;
          if(!mov.rows.length) return res.status(409).json({ok:false,error:'No se pudo transferir: revisá stock del depósito, vacías/cambios en la camioneta y que no haya filas duplicadas.'});
          return res.status(200).json({ok:true,deposito:mov.rows[0]});
        }
        if (body.accion === 'cambiar_tubo_43') {
          const movId = 'MOV_TUBO43_' + Date.now();
          // Un solo statement: bloquea el balance, cambia unidades y gas, y registra el remanente perdido.
          const cambio = await sql`
            WITH estado AS (
              SELECT COALESCE(kilos_en_uso, kilos_restantes, 0) AS remanente
              FROM deposito
              WHERE producto_id='43.5' AND COALESCE(llenas,0)>0 AND COALESCE(en_uso,0)=1
              FOR UPDATE
            ),
            actualizado AS (
              UPDATE deposito d
              SET llenas=COALESCE(d.llenas,0)-1,
                  vacias=COALESCE(d.vacias,0)+1,
                  en_uso=1,
                  kilos_en_uso=43.5,
                  kilos_restantes=43.5
              FROM estado e
              WHERE d.producto_id='43.5'
              RETURNING e.remanente, d.llenas, d.vacias, d.en_uso
            ),
            registrado AS (
              INSERT INTO movimientos_stock
                (id,tipo_mov,producto_id,repartidor_id,llenas,vacias,defectuosas,observaciones,referencia_id,fecha)
              SELECT ${movId},'cambio_tubo_43','43.5','',-1,1,0,
                'Remanente perdido: ' || to_char(remanente,'FM999990.00') || ' kg',
                ${movId},NOW()
              FROM actualizado
              ON CONFLICT (id) DO NOTHING
              RETURNING id
            )
            SELECT remanente,llenas,vacias,en_uso FROM actualizado
          `;
          if (!cambio.rows.length) return res.status(409).json({ok:false,error:'No se pudo cambiar: verificá que haya un tubo lleno disponible y un tubo marcado en uso.'});
          const c=cambio.rows[0];
          return res.status(200).json({ok:true,remanente_perdido:Number(c.remanente)||0,llenas:c.llenas,vacias:c.vacias,en_uso:c.en_uso,kilos:43.5});
        }
        if (body.accion === 'reset_tubo_43' || body.accion === 'iniciar_tubo_43') {
          return res.status(400).json({ok:false,error:'No se permite reiniciar el tubo sin registrar el cambio físico y el remanente.'});
        }
        if (body.accion === 'venta_fraccionada') {
          return res.status(400).json({ok:false,error:'La recarga debe registrarse desde ventas para guardar venta y consumo de gas en una sola operación.'});
        }
        if (body.accion === 'balance_inicial') {
          const pid = String(body.producto_id || '');
          const llenas = body.llenas === undefined ? 0 : Number(body.llenas);
          const vacias = body.vacias === undefined ? 0 : Number(body.vacias);
          const para_cambio = body.para_cambio === undefined ? 0 : Number(body.para_cambio);
          const en_uso = body.en_uso === undefined ? 0 : Number(body.en_uso);
          const tieneKilos = body.kilos_en_uso !== undefined || body.kilos_restantes !== undefined;
          let kilos_en_uso = Number(body.kilos_en_uso ?? body.kilos_restantes ?? 0);
          let kilos_restantes = Number(body.kilos_restantes ?? body.kilos_en_uso ?? 0);
          if (!Number.isFinite(kilos_en_uso)) kilos_en_uso = 0;
          if (!Number.isFinite(kilos_restantes)) kilos_restantes = 0;
          if (!['11','13','45','43.5'].includes(pid) ||
              ![llenas,vacias,para_cambio].every(n=>Number.isInteger(n)&&n>=0)) {
            return res.status(400).json({ok:false,error:'El balance debe contener productos válidos y cantidades enteras no negativas.'});
          }
          if (pid === '43.5') {
            if (!tieneKilos) { kilos_en_uso = 0; kilos_restantes = 0; }
            if (en_uso < 0 || en_uso > 1) {
              return res.status(400).json({ok:false,error:'Solo puede existir un tubo de 43,5 kg en uso.'});
            }
            if (kilos_en_uso < 0 || kilos_en_uso > 43.5 || kilos_restantes < 0 || kilos_restantes > 43.5 ||
                Math.abs(kilos_en_uso-kilos_restantes)>0.001) {
              return res.status(400).json({ok:false,error:'Los dos campos de kilos deben coincidir y estar entre 0 y 43,5.'});
            }
            if (en_uso === 0 && (kilos_en_uso !== 0 || kilos_restantes !== 0)) {
              return res.status(400).json({ok:false,error:'Si no hay tubo en uso, los kilos restantes deben ser 0.'});
            }
            if (en_uso === 1 && llenas+vacias+en_uso<1) {
              return res.status(400).json({ok:false,error:'Registrá las unidades físicas del tubo de 43,5 kg.'});
            }
          } else if (en_uso !== 0 || kilos_en_uso !== 0 || kilos_restantes !== 0) {
            return res.status(400).json({ok:false,error:'El control de kilos y tubo en uso es exclusivo del producto 43.5.'});
          }
          const movId = String(body.movimiento_id || ('AJUSTE_' + Date.now() + '_' + Math.random().toString(36).slice(2,8)));
          const motivo = String(body.motivo || 'Ajuste manual desde Megalweb').trim().slice(0,240);
          const balance = await sql`
            WITH bloqueo AS MATERIALIZED (
              SELECT pg_advisory_xact_lock(hashtext(${movId}))
            ),
            previo AS MATERIALIZED (
              SELECT d.llenas,d.vacias,d.para_cambio,d.en_uso,d.kilos_en_uso,d.kilos_restantes
              FROM deposito d, bloqueo
              WHERE d.producto_id=${pid}
              FOR UPDATE
            ),
            actualizado AS (
              INSERT INTO deposito (producto_id,llenas,vacias,kilos_en_uso,kilos_restantes,para_cambio,en_uso)
              SELECT ${pid},${llenas},${vacias},${kilos_en_uso},${kilos_restantes},${para_cambio},${en_uso}
              FROM bloqueo
              WHERE NOT EXISTS (SELECT 1 FROM movimientos_stock WHERE id=${movId})
              ON CONFLICT (producto_id) DO UPDATE SET
                llenas=EXCLUDED.llenas,
                vacias=EXCLUDED.vacias,
                kilos_en_uso=EXCLUDED.kilos_en_uso,
                kilos_restantes=EXCLUDED.kilos_restantes,
                para_cambio=EXCLUDED.para_cambio,
                en_uso=EXCLUDED.en_uso
              RETURNING producto_id
            ),
            movimiento AS (
              INSERT INTO movimientos_stock (id,tipo_mov,producto_id,repartidor_id,llenas,vacias,defectuosas,observaciones,referencia_id,fecha)
              SELECT ${movId},
                CASE WHEN EXISTS (SELECT 1 FROM previo) THEN 'ajuste_manual' ELSE 'balance_inicial' END,
                ${pid},'',
                ${llenas},${vacias},${para_cambio},
                ${motivo} || CASE WHEN EXISTS (SELECT 1 FROM previo)
                  THEN ' | Anterior: llenas='||(SELECT llenas FROM previo)||', vacias='||(SELECT vacias FROM previo)||', para_cambio='||(SELECT para_cambio FROM previo)
                  ELSE ' | Alta inicial' END,
                ${movId},NOW()
              FROM actualizado
              ON CONFLICT (id) DO NOTHING
              RETURNING id
            )
            SELECT producto_id FROM actualizado
          `;
          if (!balance.rows.length) return res.status(409).json({ok:false,error:'Este ajuste ya fue registrado. Actualizá el stock para ver el saldo vigente.'});
          return res.status(200).json({ ok: true, inicializado: true, ajustado: true });
        }
      }

      // === VENTAS ===
      if (table === 'ventas') {
        if(body.accion==='cobrar_pendiente'){
          const ventaId=String(body.id||'');
          const metodo=String(body.metodo_pago||'');
          const total=Number(body.total);
          if(!ventaId||!['efectivo','transferencia','tarjeta_debito','tarjeta_credito','pago_local'].includes(metodo)||!Number.isFinite(total)||total<0){
            return res.status(400).json({ok:false,error:'Datos de cobro inválidos.'});
          }
          const cobro=await sql`
            WITH pendiente AS MATERIALIZED (
              SELECT id,producto_id,cliente_nombre
              FROM ventas
              WHERE id=${ventaId} AND estado='Pendiente'
              FOR UPDATE
            ),
            actualizado AS (
              UPDATE ventas v
              SET estado='Cobrado',metodo_pago=${metodo},pago=${metodo},total=${total}
              FROM pendiente p
              WHERE v.id=p.id
              RETURNING v.id,v.producto_id,v.cliente_nombre,v.total,v.metodo_pago
            ),
            finanza AS (
              INSERT INTO finanzas (fecha,tipo,categoria,descripcion,monto,metodo_pago)
              SELECT CURRENT_DATE,'ingreso','Cobro de venta fiada',
                ${'Cobro pendiente '+ventaId},total,metodo_pago
              FROM actualizado WHERE total<>0
              RETURNING id
            )
            SELECT id,total,metodo_pago FROM actualizado
          `;
          if(!cobro.rows.length){
            const existente=await sql`SELECT estado,total FROM ventas WHERE id=${ventaId}`;
            if(existente.rows[0]?.estado==='Cobrado') return res.status(200).json({ok:true,duplicada:true,total:existente.rows[0].total});
            return res.status(404).json({ok:false,error:'No se encontró una venta pendiente para cobrar.'});
          }
          return res.status(200).json({ok:true,id:ventaId,total:cobro.rows[0].total});
        }
        const vid = body.id || 'v_' + Date.now();
        const pidRaw = String(body.producto_id || '');
        const pidU = pidRaw.toUpperCase();
        const esFracc = pidU.includes('FRACC') || pidU === 'FRACCIONADO' || body.accion === 'venta_fraccionada';
        const esApp = body.origen === 'app' || body.canal === 'app';
        let kilosVend = Number(body.kilos);
        if (!Number.isFinite(kilosVend) || kilosVend === 0) {
          const m = pidU.match(/([\d]+(?:\.[\d]+)?)/);
          kilosVend = (esFracc && m) ? parseFloat(m[1]) : NaN;
        }
        const fechaParaGuardar = body.fecha || body.fecha_hora || new Date().toISOString();
        const fechaLocalParaGuardar = body.fecha_local || '';
        const hoyParaGuardar = body.hoy || fechaParaGuardar.split('T')[0];
        const canalParaGuardar = body.canal || body.origen || body.modo || 'mostrador';
        const tipoParaGuardar = body.tipo || body.tipo_venta || 'solo_gas';
        const cantParaGuardar = body.cantidad_llenas !== undefined || body.cantidad !== undefined ? Number(body.cantidad_llenas ?? body.cantidad) : 1;
        const pagoParaGuardar = body.metodo_pago || body.pago || 'contado';
        const clienteNombreParaGuardar = body.cliente_nombre || body.cliente || 'Cliente';
        if(!Number.isInteger(cantParaGuardar)||cantParaGuardar<1) return res.status(400).json({ok:false,error:'La cantidad de la venta debe ser un entero mayor que cero.'});
        const esStockCilindro = !esApp && !esFracc && ['11','13','45'].includes(pidRaw);
        if (!esApp && tipoParaGuardar === 'cambio_falla' && !['11','13','45'].includes(pidRaw)) return res.status(400).json({ ok: false, error: 'El cambio por falla solo admite garrafas de 11, 13 o tubos de 45 kg.' });
        let cantLlenasRegistro = parseInt(body.cantidad_llenas ?? body.cantidad) || 1;
        let cantVaciasRegistro = parseInt(body.cantidad_vacias) || 0;
        let cantCambioRegistro = parseInt(body.cantidad_defectuosas) || 0;
        let totalRegistro = parseFloat(body.total) || 0;
        let fleteRegistro = parseFloat(body.flete) || 0;

        // Precios y fletes oficiales: el servidor calcula el importe, no confía
        // en valores enviados por el navegador o por el teléfono.
        if (['11','13','45'].includes(pidRaw) && !['cambio_falla','solo_envase_vacio'].includes(tipoParaGuardar)) {
          const cfgRows = (await sql`SELECT clave, valor FROM configuraciones WHERE clave LIKE 'precio_%' OR clave LIKE 'flete_%'`).rows;
          const cfg = Object.fromEntries(cfgRows.map(x => [String(x.clave), Number(x.valor) || 0]));
          const tipoClienteRaw = String(body.tipo_cliente || 'consumidor_final');
          const tipoPrecio = tipoClienteRaw === 'consumidor_final' ? 'particular'
            : tipoClienteRaw === 'mides' ? 'particular_mides' : tipoClienteRaw;
          if (pidRaw === '11' && tipoPrecio === 'particular_mides') {
            return res.status(400).json({ok:false,error:'La garrafa de 11 kg no está habilitada para Particular MIDES.'});
          }
          const precioClienteConfigurado = Number(cfg['precio_' + pidRaw + '_' + tipoPrecio]) || 0;
          const productoBase = (await sql`SELECT precio_venta, precio FROM productos WHERE id=${pidRaw} LIMIT 1`).rows[0];
          const precioOficial = precioClienteConfigurado > 0
            ? precioClienteConfigurado
            : (Number(productoBase?.precio_venta ?? productoBase?.precio) || 0);
          if (precioOficial <= 0) {
            return res.status(400).json({ok:false,error:'El producto no tiene precio de venta cargado en Productos.'});
          }
          let fleteOficial = 0;
          const cobraFlete = esApp || String(body.modo || '') === 'domicilio';
          const leerFlete = (clave, defecto) => Object.prototype.hasOwnProperty.call(cfg,clave) ? (Number(cfg[clave])||0) : defecto;
          if (cobraFlete && tipoPrecio === 'particular' && pidRaw === '11') fleteOficial = leerFlete('flete_11_particular',151);
          if (cobraFlete && tipoPrecio === 'particular' && pidRaw === '13') fleteOficial = leerFlete('flete_13_particular',154);
          if (cobraFlete && tipoPrecio === 'particular_mides' && pidRaw === '13') fleteOficial = leerFlete('flete_13_particular_mides',152);
          const recargoTarjeta = pagoParaGuardar === 'tarjeta_credito' ? 100 * cantParaGuardar : 0;
          totalRegistro = precioOficial * cantParaGuardar + fleteOficial + recargoTarjeta;
          fleteRegistro = fleteOficial;
        }

        if (esFracc) {
          if (!Number.isFinite(kilosVend) || kilosVend < 1 || kilosVend > 3) {
            return res.status(400).json({ok:false,error:'La recarga fraccionada debe ser de 1 a 3 kg.'});
          }
          const existente = await sql`SELECT id FROM ventas WHERE id=${vid}`;
          if (existente.rows.length) return res.status(200).json({ok:true,id:vid,duplicada:true});
          const fracc = await sql`
            WITH tubo AS MATERIALIZED (
              SELECT kilos_en_uso
              FROM deposito
              WHERE producto_id='43.5' AND COALESCE(en_uso,0)=1
              FOR UPDATE
            ),
            venta AS (
              INSERT INTO ventas
                (id,fecha,fecha_hora,fecha_local,hoy,canal,tipo,tipo_venta,producto_id,cliente_nombre,cantidad,total,flete,pago,tipo_cliente,modo,repartidor_id,kilos,origen,cliente_id,cantidad_llenas,cantidad_vacias,cantidad_defectuosas,metodo_pago,estado)
              SELECT ${vid},${fechaParaGuardar},${fechaParaGuardar},${fechaLocalParaGuardar},${hoyParaGuardar},${canalParaGuardar},${tipoParaGuardar},${tipoParaGuardar},${pidRaw || 'FRACCIONADO'},${clienteNombreParaGuardar},${cantParaGuardar},${totalRegistro},${fleteRegistro},${pagoParaGuardar},${body.tipo_cliente || 'consumidor_final'},${body.modo || 'retira'},${body.repartidor_id || ''},${kilosVend},${body.origen || 'mostrador'},${body.cliente_id || ''},0,0,0,${pagoParaGuardar},${body.estado || 'Cobrado'}
              FROM tubo WHERE tubo.kilos_en_uso >= ${kilosVend}
              ON CONFLICT (id) DO NOTHING
              RETURNING id
            ),
            descuento AS (
              UPDATE deposito d
              SET kilos_en_uso=tubo.kilos_en_uso-${kilosVend},
                  kilos_restantes=tubo.kilos_en_uso-${kilosVend}
              FROM tubo, venta
              WHERE d.producto_id='43.5' AND d.en_uso=1
              RETURNING d.kilos_en_uso
            ),
            finanza AS (
              INSERT INTO finanzas (fecha,tipo,categoria,descripcion,monto,metodo_pago)
              SELECT CURRENT_DATE,'ingreso','Venta',${'Venta fraccionada '+pidRaw},${totalRegistro},${pagoParaGuardar}
              FROM descuento WHERE ${totalRegistro} <> 0 AND ${body.estado||'Cobrado'}<>'Pendiente' AND ${pagoParaGuardar}<>'fiado'
              RETURNING id
            )
            SELECT kilos_en_uso AS restante FROM descuento
          `;
          if (!fracc.rows.length) {
            const duplicada = await sql`SELECT id FROM ventas WHERE id=${vid}`;
            if (duplicada.rows.length) return res.status(200).json({ok:true,id:vid,duplicada:true});
            return res.status(409).json({ok:false,error:'Gas insuficiente o no hay un tubo 43,5 kg marcado en uso. La venta no fue registrada.'});
          }
          return res.status(200).json({ok:true,id:vid,fracc:true,kilos:kilosVend,restante:Number(fracc.rows[0].restante)});
        }

        if (esApp) {
          const rep=String(body.repartidor_id||'');
          const tipoApp=String(body.tipo_venta||body.tipo||'');
          const vaciasApp=parseInt(body.cantidad_vacias)||0;
          const cambioApp=parseInt(body.cantidad_defectuosas)||0;
          if(!['11','13','45'].includes(pidRaw)||!rep||!['intercambio','envase_gas','cambio_falla'].includes(tipoApp)||
             !Number.isInteger(cantParaGuardar)||cantParaGuardar<1||
             !Number.isInteger(vaciasApp)||vaciasApp<0||!Number.isInteger(cambioApp)||cambioApp<0||
             (tipoApp==='intercambio'&&(vaciasApp!==cantParaGuardar||cambioApp!==0))||
             (tipoApp==='envase_gas'&&(vaciasApp!==0||cambioApp!==0))||
             (tipoApp==='cambio_falla'&&(vaciasApp!==0||cambioApp!==cantParaGuardar))) {
            return res.status(400).json({ok:false,error:'Datos de venta de camioneta inválidos.'});
          }
          if(tipoApp==='cambio_falla'){ totalRegistro=0; fleteRegistro=0; }
          const movId='MOV_'+vid;
          const venta=await sql`
            WITH bloqueo AS MATERIALIZED (
              SELECT pg_advisory_xact_lock(hashtext(${rep} || '|' || ${pidRaw}))
            ),
            camion AS MATERIALIZED (
              SELECT s.id,s.llenas,s.vacias,s.defectuosas
              FROM stock_camioneta s,bloqueo
              WHERE s.repartidor_id=${rep} AND s.producto_id=${pidRaw}
              ORDER BY s.id
              LIMIT 1
              FOR UPDATE
            ),
            cantidad_filas AS MATERIALIZED (
              SELECT COUNT(*)::int AS n
              FROM stock_camioneta s,bloqueo
              WHERE s.repartidor_id=${rep} AND s.producto_id=${pidRaw}
            ),
            valido AS MATERIALIZED (
              SELECT c.id
              FROM camion c CROSS JOIN cantidad_filas f
              WHERE f.n=1 AND COALESCE(c.llenas,0)>=${cantParaGuardar}
                AND NOT EXISTS (SELECT 1 FROM ventas WHERE id=${vid})
                AND NOT EXISTS (SELECT 1 FROM movimientos_stock WHERE id=${movId})
            ),
            registrada AS (
              INSERT INTO ventas
                (id,fecha,fecha_hora,fecha_local,hoy,canal,tipo,tipo_venta,producto_id,cliente_nombre,cantidad,total,flete,pago,tipo_cliente,modo,repartidor_id,kilos,origen,cliente_id,cantidad_llenas,cantidad_vacias,cantidad_defectuosas,metodo_pago,estado)
              SELECT ${vid},${fechaParaGuardar},${fechaParaGuardar},${fechaLocalParaGuardar},${hoyParaGuardar},${canalParaGuardar},${tipoApp},${tipoApp},${pidRaw},${clienteNombreParaGuardar},${cantParaGuardar},${totalRegistro},${fleteRegistro},${pagoParaGuardar},${body.tipo_cliente||'consumidor_final'},${body.modo||'reparto'},${rep},0,${body.origen||'app'},${body.cliente_id||''},${cantParaGuardar},${vaciasApp},${cambioApp},${pagoParaGuardar},${body.estado||'Cobrado'}
              FROM valido
              ON CONFLICT (id) DO NOTHING
              RETURNING id
            ),
            actualizado AS (
              UPDATE stock_camioneta s
              SET llenas=COALESCE(s.llenas,0)-${cantParaGuardar},
                  vacias=COALESCE(s.vacias,0)+${vaciasApp},
                  defectuosas=COALESCE(s.defectuosas,0)+${cambioApp}
              FROM valido v,registrada r
              WHERE s.id=v.id
              RETURNING s.llenas,s.vacias,s.defectuosas
            ),
            movimiento AS (
              INSERT INTO movimientos_stock
             (id,tipo_mov,producto_id,repartidor_id,llenas,vacias,defectuosas,observaciones,referencia_id,fecha)
             SELECT ${movId},'venta_app',${pidRaw},${rep},(0 - (${cantParaGuardar}::integer)),${vaciasApp},${cambioApp},
             ${'Venta APK: '+tipoApp},${vid},${fechaParaGuardar}
              FROM actualizado
              RETURNING id
            ),
            finanza AS (
              INSERT INTO finanzas (fecha,tipo,categoria,descripcion,monto,metodo_pago)
              SELECT CURRENT_DATE,'ingreso','Venta',${'Venta APK '+pidRaw},${totalRegistro},${pagoParaGuardar}
              FROM actualizado WHERE ${totalRegistro}<>0 AND ${body.estado||'Cobrado'}<>'Pendiente' AND ${pagoParaGuardar}<>'fiado'
              RETURNING id
            )
            SELECT llenas,vacias,defectuosas FROM actualizado
          `;
          if(!venta.rows.length){
            const duplicada=await sql`SELECT id FROM ventas WHERE id=${vid}`;
            if(duplicada.rows.length) return res.status(200).json({ok:true,id:vid,duplicada:true});
            return res.status(409).json({ok:false,error:'Stock insuficiente en la camioneta o inventario duplicado. La venta no fue registrada.'});
          }
          return res.status(200).json({ok:true,id:vid,stock:venta.rows[0]});
        }

        // El tubo de 45 kg vendido en mostrador queda reservado hasta su carga física.
        // El lleno se descuenta al cargarlo; el vacío se suma al depósito al devolverlo desde la camioneta.
        if (pidRaw==='45' && !esApp && !esFracc && tipoParaGuardar!=='solo_envase_vacio' && tipoParaGuardar!=='cambio_falla') {
          const guardada=await sql`
            WITH venta AS (
              INSERT INTO ventas
                (id,fecha,fecha_hora,fecha_local,hoy,canal,tipo,tipo_venta,producto_id,cliente_nombre,cantidad,total,flete,pago,tipo_cliente,modo,repartidor_id,kilos,origen,cliente_id,cantidad_llenas,cantidad_vacias,cantidad_defectuosas,metodo_pago,estado,estado_entrega)
              VALUES
                (${vid},${fechaParaGuardar},${fechaParaGuardar},${fechaLocalParaGuardar},${hoyParaGuardar},${canalParaGuardar},${tipoParaGuardar},${tipoParaGuardar},'45',${clienteNombreParaGuardar},${cantParaGuardar},${totalRegistro},${fleteRegistro},${pagoParaGuardar},${body.tipo_cliente||'consumidor_final'},${body.modo||'reparto'},'',0,${body.origen||'mostrador'},${body.cliente_id||''},${cantParaGuardar},0,0,${pagoParaGuardar},${body.estado||'Cobrado'},'pendiente_carga')
              ON CONFLICT (id) DO NOTHING RETURNING id
            ),
            finanza AS (
              INSERT INTO finanzas (fecha,tipo,categoria,descripcion,monto,metodo_pago)
              SELECT CURRENT_DATE,'ingreso','Venta',${'Venta tubo 45 kg - '+clienteNombreParaGuardar},${totalRegistro},${pagoParaGuardar}
              FROM venta WHERE ${totalRegistro}<>0 AND ${body.estado||'Cobrado'}<>'Pendiente' AND ${pagoParaGuardar}<>'fiado'
              RETURNING id
            )
            SELECT id FROM venta
          `;
          if(!guardada.rows.length) return res.status(200).json({ok:true,id:vid,duplicada:true});
          return res.status(200).json({ok:true,id:vid,estado_entrega:'pendiente_carga'});
        }

        // La venta de mostrador mueve stock según lo que físicamente recibe el cliente.
        // La APK ya mueve stock_camioneta y no debe volver a descontar el depósito.
        if (esStockCilindro) {
          if (!['solo_gas','garrafa_completa','solo_envase_vacio','cambio_falla'].includes(tipoParaGuardar)) {
            return res.status(400).json({ok:false,error:'Tipo de operación de stock no reconocido.'});
          }
          if (tipoParaGuardar === 'cambio_falla') {
            totalRegistro = 0;
            fleteRegistro = 0;
          }
          cantLlenasRegistro = tipoParaGuardar === 'solo_envase_vacio' ? 0 : cantParaGuardar;
          cantVaciasRegistro = tipoParaGuardar === 'solo_gas' ? cantParaGuardar : 0;
          cantCambioRegistro = tipoParaGuardar === 'cambio_falla' ? cantParaGuardar : 0;
          const movLlenas = tipoParaGuardar === 'solo_envase_vacio' ? 0 : -cantParaGuardar;
          const movVacias = tipoParaGuardar === 'solo_gas' ? cantParaGuardar : (tipoParaGuardar === 'solo_envase_vacio' ? -cantParaGuardar : 0);
          const movCambio = tipoParaGuardar === 'cambio_falla' ? cantParaGuardar : 0;
          const guardada = await sql`
            WITH estado AS MATERIALIZED (
              SELECT producto_id,llenas,vacias,para_cambio
              FROM deposito
              WHERE producto_id=${pidRaw}
              FOR UPDATE
            ),
            venta AS (
              INSERT INTO ventas
                (id,fecha,fecha_hora,fecha_local,hoy,canal,tipo,tipo_venta,producto_id,cliente_nombre,cantidad,total,flete,pago,tipo_cliente,modo,repartidor_id,kilos,origen,cliente_id,cantidad_llenas,cantidad_vacias,cantidad_defectuosas,metodo_pago,estado)
              SELECT ${vid},${fechaParaGuardar},${fechaParaGuardar},${fechaLocalParaGuardar},${hoyParaGuardar},${canalParaGuardar},${tipoParaGuardar},${tipoParaGuardar},${pidRaw},${clienteNombreParaGuardar},${cantParaGuardar},${totalRegistro},${fleteRegistro},${pagoParaGuardar},${body.tipo_cliente||'consumidor_final'},${body.modo||'retira'},${body.repartidor_id||''},${kilosVend||0},${body.origen||'mostrador'},${body.cliente_id||''},${cantLlenasRegistro},${cantVaciasRegistro},${cantCambioRegistro},${pagoParaGuardar},${body.estado||'Cobrado'}
              FROM estado
              WHERE NOT EXISTS (SELECT 1 FROM movimientos_stock WHERE id=${'MOV_'+vid})
                AND (
                (${tipoParaGuardar} IN ('solo_gas','garrafa_completa','cambio_falla') AND COALESCE(estado.llenas,0)>=${cantParaGuardar})
                OR (${tipoParaGuardar}='solo_envase_vacio' AND COALESCE(estado.vacias,0)>=${cantParaGuardar})
              )
              ON CONFLICT (id) DO NOTHING
              RETURNING id
            ),
            actualizado AS (
              UPDATE deposito d
              SET llenas=COALESCE(d.llenas,0)-CASE WHEN ${tipoParaGuardar}='solo_envase_vacio' THEN 0 ELSE ${cantParaGuardar} END,
                  vacias=COALESCE(d.vacias,0)+CASE WHEN ${tipoParaGuardar}='solo_gas' THEN ${cantParaGuardar} WHEN ${tipoParaGuardar}='solo_envase_vacio' THEN ${-cantParaGuardar} ELSE 0 END,
                  para_cambio=COALESCE(d.para_cambio,0)+CASE WHEN ${tipoParaGuardar}='cambio_falla' THEN ${cantParaGuardar} ELSE 0 END
              FROM estado,venta
              WHERE d.producto_id=${pidRaw}
              RETURNING d.producto_id
            ),
            movimiento AS (
              INSERT INTO movimientos_stock
                (id,tipo_mov,producto_id,repartidor_id,llenas,vacias,defectuosas,observaciones,referencia_id,fecha)
              SELECT ${'MOV_'+vid},'venta_local',${pidRaw},'',${movLlenas},${movVacias},${movCambio},${'Operación local: '+tipoParaGuardar},${vid},${fechaParaGuardar}
              FROM actualizado
              ON CONFLICT (id) DO NOTHING
              RETURNING id
            ),
            finanza AS (
              INSERT INTO finanzas (fecha,tipo,categoria,descripcion,monto,metodo_pago)
              SELECT CURRENT_DATE,'ingreso','Venta',${'Venta '+pidRaw},${totalRegistro},${pagoParaGuardar}
              FROM actualizado WHERE ${totalRegistro}<>0 AND ${body.estado||'Cobrado'}<>'Pendiente' AND ${pagoParaGuardar}<>'fiado'
              RETURNING id
            )
            SELECT producto_id FROM actualizado
          `;
          if (!guardada.rows.length) {
            const duplicada=await sql`SELECT id FROM ventas WHERE id=${vid}`;
            if(duplicada.rows.length) return res.status(200).json({ok:true,id:vid,duplicada:true});
            return res.status(409).json({ok:false,error:'Stock insuficiente o producto sin balance en depósito. La venta no fue registrada.'});
          }
          return res.status(200).json({ok:true,id:vid,fracc:false,kilos:kilosVend,restante:null});
        }

        const ventaGuardada = await sql`
          WITH venta AS (
            INSERT INTO ventas (id, fecha, fecha_hora, fecha_local, hoy, canal, tipo, tipo_venta, producto_id, cliente_nombre, cantidad, total, flete, pago, tipo_cliente, modo, repartidor_id, kilos, origen, cliente_id, cantidad_llenas, cantidad_vacias, cantidad_defectuosas, metodo_pago, estado) VALUES (${vid}, ${fechaParaGuardar}, ${fechaParaGuardar}, ${fechaLocalParaGuardar}, ${hoyParaGuardar}, ${canalParaGuardar}, ${tipoParaGuardar}, ${tipoParaGuardar}, ${pidRaw || '13'}, ${clienteNombreParaGuardar}, ${cantParaGuardar}, ${totalRegistro}, ${fleteRegistro}, ${pagoParaGuardar}, ${body.tipo_cliente || 'consumidor_final'}, ${body.modo || 'retira'}, ${body.repartidor_id || ''}, ${kilosVend || 0}, ${body.origen || 'mostrador'}, ${body.cliente_id || ''}, ${cantLlenasRegistro}, ${cantVaciasRegistro}, ${cantCambioRegistro}, ${pagoParaGuardar}, ${body.estado || 'Cobrado'}) ON CONFLICT (id) DO NOTHING RETURNING id
          ),
          finanza AS (
            INSERT INTO finanzas (fecha,tipo,categoria,descripcion,monto,metodo_pago)
            SELECT CURRENT_DATE,'ingreso','Venta',${'Venta '+pidRaw},${totalRegistro},${pagoParaGuardar}
            FROM venta WHERE ${totalRegistro}<>0 AND ${body.estado||'Cobrado'}<>'Pendiente' AND ${pagoParaGuardar}<>'fiado'
            RETURNING id
          )
          SELECT id FROM venta
        `;
        if (!ventaGuardada.rows.length) return res.status(200).json({ok:true,id:vid,duplicada:true});

        let restante = null;

        if (esStockCilindro) {
          const movLlenas = tipoParaGuardar === 'solo_envase_vacio' ? 0 : -cantParaGuardar;
          const movVacias = tipoParaGuardar === 'solo_gas' ? cantParaGuardar : (tipoParaGuardar === 'solo_envase_vacio' ? -cantParaGuardar : 0);
          const movCambio = tipoParaGuardar === 'cambio_falla' ? cantParaGuardar : 0;
          await sql`INSERT INTO movimientos_stock (id, tipo_mov, producto_id, repartidor_id, llenas, vacias, defectuosas, observaciones, referencia_id, fecha) VALUES (${'MOV_'+vid}, 'venta_local', ${pidRaw}, '', ${movLlenas}, ${movVacias}, ${movCambio}, ${'Operación local: '+tipoParaGuardar}, ${vid}, ${fechaParaGuardar}) ON CONFLICT (id) DO NOTHING`;
        }
        return res.status(200).json({ ok: true, id: vid, fracc: esFracc, kilos: kilosVend, restante });
      }

      if (table === 'productos') {
        const idProd = String(body.id ?? body.producto_id ?? '');
        if (!idProd) return res.status(200).json({ ok: false, error: 'falta id' });
        const limpiar = (v) => { if (v === null || v === undefined || v === '') return null; const n = parseFloat(String(v).replace(/[^0-9.,-]/g, '').replace(',', '.')); return isNaN(n) ? null : n; };
        const ex = await sql`SELECT * FROM productos WHERE id=${idProd}`;
        const nombreFinal = body.nombre ?? ex.rows[0]?.nombre ?? '';
        const tipoFinal = body.tipo ?? ex.rows[0]?.tipo ?? 'gas';
        const pv = limpiar(body.precio_venta ?? body.precio ?? body.venta ?? body.precioVenta) ?? ex.rows[0]?.precio_venta ?? ex.rows[0]?.precio ?? 0;
        const pc = limpiar(body.precio_compra ?? body.compra ?? body.precioCompra) ?? ex.rows[0]?.precio_compra ?? 0;
        await sql`INSERT INTO productos (id, nombre, tipo, precio, precio_venta, precio_compra) VALUES (${idProd}, ${nombreFinal}, ${tipoFinal}, ${pv}, ${pv}, ${pc}) ON CONFLICT (id) DO UPDATE SET nombre=${nombreFinal}, tipo=${tipoFinal}, precio=${pv}, precio_venta=${pv}, precio_compra=${pc}`;
        return res.status(200).json({ ok: true });
      }

      if (table === 'clientes') { await sql`INSERT INTO clientes (id, nombre, telefono, direccion, tipo) VALUES (${body.id}, ${body.nombre}, ${body.telefono || ''}, ${body.direccion || ''}, ${body.tipo || 'consumidor_final'}) ON CONFLICT (id) DO UPDATE SET nombre=EXCLUDED.nombre, telefono=EXCLUDED.telefono, direccion=EXCLUDED.direccion, tipo=EXCLUDED.tipo`; return res.status(200).json({ ok: true }); }
      if (table === 'proveedores') { await sql`INSERT INTO proveedores (id, nombre, telefono, rut, direccion) VALUES (${body.id}, ${body.nombre}, ${body.telefono || ''}, ${body.rut || ''}, ${body.direccion || ''}) ON CONFLICT (id) DO UPDATE SET nombre=${body.nombre}`; return res.status(200).json({ ok: true }); }
      if (table === 'repartidores') { await sql`INSERT INTO repartidores (id, nombre, telefono) VALUES (${body.id}, ${body.nombre}, ${body.telefono || ''}) ON CONFLICT (id) DO UPDATE SET nombre=${body.nombre}, telefono=${body.telefono || ''}`; return res.status(200).json({ ok: true }); }

      if (table === 'gps_locations') {
        // CORREGIDO: acá faltaba el await sql`...`
        await sql`DELETE FROM gps_locations WHERE created_at < NOW() - INTERVAL '48 hours'`;
        const lat = parseFloat(body.lat ?? body.latitude ?? 0) || 0;
        const lng = parseFloat(body.lng ?? body.longitude ?? 0) || 0;
        const vel = parseFloat(body.velocidad ?? body.speed ?? 0) || 0;
        const bat = parseFloat(body.bateria ?? body.battery ?? 0) || 0;
        const repId = String(body.repartidor_id || body.device_id || body.repartidor || '');
        const eventId = typeof body.event_id === 'string' && body.event_id.length <= 80 ? body.event_id : null;
        let capturedAt = body.timestamp ? new Date(body.timestamp) : new Date();
        if (Number.isNaN(capturedAt.getTime()) || capturedAt.getTime() > Date.now() + 5 * 60 * 1000) capturedAt = new Date();
        // No conservar puntos cuya captura ya superó la ventana operativa de 48 horas.
        if (capturedAt.getTime() < Date.now() - 48 * 60 * 60 * 1000) {
          return res.status(200).json({ ok: true, event_id: eventId, expired: true });
        }
        const fechaLocal = body.fecha_local || body.hoy || capturedAt.toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' });
        await sql`INSERT INTO gps_locations (repartidor_id, device_id, lat, lng, latitude, longitude, velocidad, speed, bateria, battery, fecha_local, hoy, event_id, created_at) VALUES (${repId}, ${repId}, ${lat}, ${lng}, ${lat}, ${lng}, ${vel}, ${vel}, ${bat}, ${bat}, ${fechaLocal}, ${fechaLocal}, ${eventId}, ${capturedAt.toISOString()}) ON CONFLICT DO NOTHING`;
        return res.status(200).json({ ok: true, event_id: eventId });
      }

      if (table === 'puntos_ref') { await sql`INSERT INTO puntos_ref (id, nombre, direccion, lat, lng, latitud, longitud) VALUES (${body.id}, ${body.nombre}, ${body.direccion||''}, ${parseFloat(body.lat||body.latitud)||0}, ${parseFloat(body.lng||body.longitud)||0}, ${parseFloat(body.lat||body.latitud)||0}, ${parseFloat(body.lng||body.longitud)||0}) ON CONFLICT (id) DO UPDATE SET nombre=${body.nombre}, direccion=${body.direccion||''}`; return res.status(200).json({ ok: true }); }
      if (table === 'finanzas') { await sql`INSERT INTO finanzas (fecha, tipo, categoria, descripcion, monto, metodo_pago) VALUES (${body.fecha || new Date().toISOString().split('T')[0]}, ${body.tipo}, ${body.categoria}, ${body.descripcion}, ${parseFloat(body.monto) || 0}, ${body.metodo_pago || 'contado'})`; return res.status(200).json({ ok: true }); }
      if (table === 'cierres') { await sql`INSERT INTO cierres (id, repartidor_id, tipo, monto, detalle, total_vendido, fecha) VALUES (${body.id}, ${body.repartidor_id||''}, ${body.tipo||'parcial'}, ${parseFloat(body.monto)||0}, ${body.detalle||''}, ${parseFloat(body.total_vendido)||0}, ${body.fecha||new Date().toISOString()}) ON CONFLICT (id) DO UPDATE SET monto=${parseFloat(body.monto)||0}, tipo=${body.tipo||'parcial'}`; return res.status(200).json({ ok: true }); }
      if (table === 'stock_deposito_historial') {
        if (body.accion !== 'guardar_cierre') return res.status(400).json({ok:false,error:'Acción de historial no válida.'});
        const fecha=String(body.fecha_local||body.fecha||'');
        const tipo=String(body.tipo_cierre||'cierre');
        const guardado=await sql`
          INSERT INTO stock_deposito_historial (fecha_local,tipo_cierre,stock)
          SELECT ${fecha},${tipo},
            COALESCE(jsonb_agg(jsonb_build_object(
              'producto_id',producto_id,'llenas',COALESCE(llenas,0),
              'vacias',COALESCE(vacias,0),'defectuosas',COALESCE(defectuosas,0)
            ) ORDER BY producto_id),'[]'::jsonb)
          FROM stock_deposito
          RETURNING id,fecha_hora
        `;
        return res.status(200).json({ok:true,id:guardado.rows[0].id,fecha_hora:guardado.rows[0].fecha_hora});
      }
      if (table === 'cierres_caja') {
        await sql`INSERT INTO cierres_caja (tipo, fecha, fecha_local, hoy, total_ventas, cantidad_ventas, cambio_inicial, efectivo_esperado, efectivo_real, diferencia, nota, canal) VALUES (${body.tipo||'parcial'}, ${body.fecha||''}, ${body.fecha_local||''}, ${body.hoy||''}, ${parseFloat(body.total_ventas)||0}, ${parseInt(body.cantidad_ventas)||0}, ${parseFloat(body.cambio_inicial)||0}, ${parseFloat(body.efectivo_esperado)||0}, ${parseFloat(body.efectivo_real)||0}, ${parseFloat(body.diferencia)||0}, ${body.nota||''}, ${body.canal||'mostrador'})`;
        return res.status(200).json({ ok: true });
      }
      if (table === 'aperturas_camioneta') {
        const rep=String(body.repartidor_id||'');
        const fecha=String(body.fecha||'');
        const valor=Number(body.cambio_inicial);
        if(!rep||!fecha||!Number.isFinite(valor)||valor<0) return res.status(400).json({ok:false,error:'Apertura de camioneta inválida.'});
        await sql`INSERT INTO aperturas_camioneta (id,repartidor_id,fecha,cambio_inicial) VALUES (${String(body.id||('ap_'+rep+'_'+fecha))},${rep},${fecha},${valor}) ON CONFLICT (id) DO UPDATE SET cambio_inicial=EXCLUDED.cambio_inicial`;
        return res.status(200).json({ok:true});
      }
      if (table === 'arqueos_camioneta') {
        const rep=String(body.repartidor_id||'');
        const fecha=String(body.fecha||'');
        const real=Number(body.efectivo_real);
        if(!rep||!fecha||!Number.isFinite(real)||real<0) return res.status(400).json({ok:false,error:'Arqueo de camioneta inválido.'});
        await sql`INSERT INTO arqueos_camioneta (id,repartidor_id,fecha,fecha_hora,jornada_id,total_ventas,cantidad_ventas,efectivo_operaciones,efectivo_monto,tarjeta_operaciones,tarjeta_monto,transferencia_operaciones,transferencia_monto,fiado_operaciones,fiado_monto,cambio_inicial,efectivo_esperado,efectivo_real,diferencia,nota) VALUES (${String(body.id||('arq_'+rep+'_'+Date.now()))},${rep},${fecha},${body.fecha_hora||new Date().toISOString()},${body.jornada_id||''},${Number(body.total_ventas)||0},${parseInt(body.cantidad_ventas)||0},${parseInt(body.efectivo_operaciones)||0},${Number(body.efectivo_monto)||0},${parseInt(body.tarjeta_operaciones)||0},${Number(body.tarjeta_monto)||0},${parseInt(body.transferencia_operaciones)||0},${Number(body.transferencia_monto)||0},${parseInt(body.fiado_operaciones)||0},${Number(body.fiado_monto)||0},${Number(body.cambio_inicial)||0},${Number(body.efectivo_esperado)||0},${real},${Number(body.diferencia)||0},${String(body.nota||'')}) ON CONFLICT (id) DO NOTHING`;
        return res.status(200).json({ok:true});
      }
      if (table === 'jornadas') {
        const kmInicio=Number(body.km_inicio)||0;
        const kmFinal=Number(body.km_final)||0;
        const kmRecorridos=Number(body.km_recorridos)||0;
        if(String(body.estado||'')==='cerrada' && (!Number.isInteger(kmFinal)||kmFinal<kmInicio||kmFinal<=0||kmRecorridos!==kmFinal-kmInicio)) return res.status(400).json({ok:false,error:'Kilometraje final inválido: debe ser igual o mayor al inicial y coincidir con los kilómetros recorridos.'});
        await sql`INSERT INTO jornadas (id,repartidor_id,fecha,hora_salida,hora_cierre,km_inicio,km_final,km_recorridos,stock_11_inicial,stock_13_inicial,stock_45_inicial,cambio_inicial,estado)
          VALUES (${body.id},${body.repartidor_id||''},${body.fecha||''},${body.hora_salida||''},${body.hora_cierre||''},${Number.isInteger(kmInicio)?kmInicio:0},${Number.isInteger(kmFinal)?kmFinal:0},${Number.isInteger(kmRecorridos)?kmRecorridos:0},${parseInt(body.stock_11_inicial)||0},${parseInt(body.stock_13_inicial)||0},${parseInt(body.stock_45_inicial)||0},${parseFloat(body.cambio_inicial)||0},${body.estado||'abierta'})
          ON CONFLICT (id) DO UPDATE SET estado=${body.estado||'abierta'},hora_cierre=${body.hora_cierre||''},km_final=CASE WHEN EXCLUDED.km_final>0 THEN EXCLUDED.km_final ELSE jornadas.km_final END,km_recorridos=CASE WHEN EXCLUDED.km_final>0 THEN EXCLUDED.km_recorridos ELSE jornadas.km_recorridos END`;
        return res.status(200).json({ok:true});
      }
      if (table === 'stock_camioneta') return res.status(409).json({ok:false,error:'El stock de camioneta solo se modifica mediante transferencias registradas.'});
      if (table === 'stock_deposito') return res.status(409).json({ok:false,error:'El stock de depósito se modifica mediante operaciones auditadas.'});
      if (table === 'movimientos_stock') return res.status(409).json({ok:false,error:'Los movimientos de stock se generan automáticamente con cada operación.'});
      if (table === 'puntos_ruta') {
        // El origen no depende del texto enviado por el cliente: los dispositivos autorizados
        // de GasTrack quedan identificados como celular; las altas desde Megalweb, como web.
        const origenPunto = device ? 'celular' : (body.origen === 'web' ? 'web' : (body.origen || 'web'));
        await sql`INSERT INTO puntos_ruta (id, nombre, telefono, latitud, longitud, tipo, categoria, fecha, origen) VALUES (${body.id}, ${body.nombre||''}, ${body.telefono||''}, ${parseFloat(body.latitud)||0}, ${parseFloat(body.longitud)||0}, ${body.tipo||''}, ${body.categoria||body.tipo||''}, ${body.fecha||new Date().toISOString()}, ${origenPunto}) ON CONFLICT (id) DO UPDATE SET nombre=${body.nombre||''}, telefono=${body.telefono||''}, latitud=${parseFloat(body.latitud)||0}, longitud=${parseFloat(body.longitud)||0}, tipo=${body.tipo||''}, categoria=${body.categoria||body.tipo||''}, origen=${origenPunto}`;
        const telefonoEncontrado=String(body.telefono||'').trim();
        if (origenPunto === 'celular' && String(body.tipo||'').toLowerCase()==='encontrado' && telefonoEncontrado) {
          const digitos=telefonoEncontrado.replace(/[^0-9]/g,'');
          if (digitos) {
            const idCliente='cli_encontrado_'+String(body.id||Date.now()).replace(/[^a-zA-Z0-9_-]/g,'');
            await sql`UPDATE clientes SET tipo='comercio'
              WHERE regexp_replace(COALESCE(telefono,''),'[^0-9]','','g')=${digitos}
                AND lower(trim(COALESCE(tipo,''))) IN ('','consumidor_final')`;
            await sql`INSERT INTO clientes (id,nombre,telefono,direccion,tipo)
              SELECT ${idCliente},${String(body.nombre||'').trim()},${telefonoEncontrado},'', 'comercio'
              WHERE NOT EXISTS (
                SELECT 1 FROM clientes
                WHERE regexp_replace(COALESCE(telefono,''),'[^0-9]','','g')=${digitos}
              )`;
          }
        }
        return res.status(200).json({ ok: true });
      }

      // === FINANZAS - DEUDAS / TERCEROS / NOTAS / CHEQUES - NUEVO ===
      if (table === 'deudas') {
        await sql`INSERT INTO deudas (id, tipo, proveedor_id, proveedor_nombre, concepto, total, pagado, saldo, cuota_mensual, estado, fecha, vencimiento) VALUES (${body.id}, ${body.tipo||'proveedor'}, ${body.proveedor_id||''}, ${body.proveedor_nombre||''}, ${body.concepto||''}, ${parseFloat(body.total)||0}, ${parseFloat(body.pagado)||0}, ${parseFloat(body.saldo ?? body.total)||0}, ${parseFloat(body.cuota_mensual)||0}, ${body.estado||'abierta'}, ${body.fecha||''}, ${body.vencimiento||''}) ON CONFLICT (id) DO UPDATE SET pagado=${parseFloat(body.pagado)||0}, saldo=${parseFloat(body.saldo)||0}, estado=${body.estado||'abierta'}`;
        return res.status(200).json({ ok: true });
      }
      if (table === 'terceros') {
        await sql`INSERT INTO terceros (id, nombre, telefono, tipo) VALUES (${body.id}, ${body.nombre}, ${body.telefono||''}, ${body.tipo||'prestamista'}) ON CONFLICT (id) DO UPDATE SET nombre=${body.nombre}, telefono=${body.telefono||''}`;
        return res.status(200).json({ ok: true });
      }
      if (table === 'notas_credito') {
        await sql`INSERT INTO notas_credito (id, proveedor_id, proveedor_nombre, motivo, monto, fecha, aplicado) VALUES (${body.id}, ${body.proveedor_id||''}, ${body.proveedor_nombre||''}, ${body.motivo||''}, ${parseFloat(body.monto)||0}, ${body.fecha||''}, ${body.aplicado||'no'}) ON CONFLICT (id) DO NOTHING`;
        const dep = await sql`SELECT * FROM deudas WHERE tipo='proveedor' AND proveedor_nombre=${body.proveedor_nombre||''} AND estado='abierta'`;
        if (dep.rows[0]) {
          const nuevoSaldo = Math.max(0, (dep.rows[0].saldo||0) - (parseFloat(body.monto)||0));
          await sql`UPDATE deudas SET saldo=${nuevoSaldo}, pagado=${(dep.rows[0].pagado||0)+(parseFloat(body.monto)||0)}, estado=${nuevoSaldo===0?'cerrada':'abierta'} WHERE id=${dep.rows[0].id}`;
        }
        return res.status(200).json({ ok: true });
      }
      if (table === 'cheques') {
        const tercero = (body.tercero_nombre || body.tercero || '').trim();
        const monto = parseFloat(body.monto) || 0;
        if (body.accion === 'prestar') {
          if (!tercero) return res.status(200).json({ ok: false, error: 'falta tercero_nombre' });
          const cid = body.id || 'ch_' + Date.now();
          await sql`INSERT INTO cheques (id, tipo, numero, banco, tercero_nombre, monto, fecha_emision, fecha_vencimiento, estado) VALUES (${cid}, 'tercero_prestado', ${body.numero||''}, ${body.banco||''}, ${tercero}, ${monto}, ${body.fecha_emision||''}, ${body.fecha_vencimiento||''}, 'en_cartera') ON CONFLICT (id) DO NOTHING`;
          const ex = await sql`SELECT * FROM deudas WHERE tipo='tercero' AND proveedor_nombre=${tercero} AND estado='abierta'`;
          if (ex.rows[0]) {
            await sql`UPDATE deudas SET total=${(ex.rows[0].total||0)+monto}, saldo=${(ex.rows[0].saldo||0)+monto} WHERE id=${ex.rows[0].id}`;
          } else {
            await sql`INSERT INTO deudas (id, tipo, proveedor_nombre, concepto, total, pagado, saldo, estado, fecha) VALUES (${'deu_tercero_' + Date.now()}, 'tercero', ${tercero}, ${'Cheques prestados por ' + tercero}, ${monto}, 0, ${monto}, 'abierta', ${body.fecha_emision||new Date().toISOString().split('T')[0]})`;
          }
          return res.status(200).json({ ok: true, id: cid, tercero });
        }
        if (body.accion === 'entregar_a_proveedor') {
          const ch = await sql`SELECT * FROM cheques WHERE id=${body.id}`;
          if (!ch.rows[0]) return res.status(200).json({ ok: false, error: 'cheque no encontrado' });
          const montoCh = ch.rows[0].monto || 0;
          const prov = body.proveedor_nombre || body.proveedor || '';
          const dep = await sql`SELECT * FROM deudas WHERE tipo='proveedor' AND proveedor_nombre=${prov} AND estado='abierta'`;
          if (dep.rows[0]) {
            const nuevoSaldo = Math.max(0, (dep.rows[0].saldo||0) - montoCh);
            await sql`UPDATE deudas SET saldo=${nuevoSaldo}, pagado=${(dep.rows[0].pagado||0)+montoCh}, estado=${nuevoSaldo===0?'cerrada':'abierta'} WHERE id=${dep.rows[0].id}`;
          }
          await sql`UPDATE cheques SET estado='entregado_proveedor', proveedor_nombre=${prov} WHERE id=${body.id}`;
          return res.status(200).json({ ok: true });
        }
        if (body.accion === 'pagar_tercero') {
          if (!tercero) return res.status(200).json({ ok: false, error: 'falta tercero_nombre' });
          await sql`INSERT INTO finanzas (fecha, tipo, categoria, descripcion, monto, metodo_pago) VALUES (CURRENT_DATE,'egreso','Pago cheque tercero',${'Pago a ' + tercero + ' - cheque prestado'},${monto},'efectivo')`;
          const dep = await sql`SELECT * FROM deudas WHERE tipo='tercero' AND proveedor_nombre=${tercero} AND estado='abierta'`;
          if (dep.rows[0]) {
            const nuevoSaldo = Math.max(0, (dep.rows[0].saldo||0) - monto);
            await sql`UPDATE deudas SET saldo=${nuevoSaldo}, pagado=${(dep.rows[0].pagado||0)+monto}, estado=${nuevoSaldo===0?'cerrada':'abierta'} WHERE id=${dep.rows[0].id}`;
            if (nuevoSaldo === 0) {
              await sql`UPDATE cheques SET estado='pagado_total', fecha_pago=${new Date().toISOString().split('T')[0]} WHERE tercero_nombre=${tercero} AND estado='entregado_proveedor'`;
            }
          }
          return res.status(200).json({ ok: true });
        }
        return res.status(200).json({ ok: true });
      }

      if (table === 'configuraciones') { await sql`INSERT INTO configuraciones (id, clave, valor) VALUES (${body.id||body.clave}, ${body.clave||''}, ${String(body.valor||'')}) ON CONFLICT (id) DO UPDATE SET valor=${String(body.valor||'')}`; return res.status(200).json({ ok: true }); }
      return res.status(404).json({ok:false,error:'Tabla u operación no reconocida: '+table});
    }

    return res.status(200).json({ ok: true });

  } catch (e) {
    console.error('API POSTGRES ERROR:', e);
    return res.status(500).json({ ok: false, error: String(e.message || e) });
  }
}
