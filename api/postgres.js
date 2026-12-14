// api/postgres.js - UNICO BACKEND - POSTGRES ONLY
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  const table = (req.query.table || '').toLowerCase();
  const id = req.query.id;
  let sql;
    try {
    process.env.POSTGRES_URL = process.env.NEON2_POSTGRES_URL || process.env.NEON2_DATABASE_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL;
    process.env.DATABASE_URL = process.env.POSTGRES_URL;
    const m = await import('@vercel/postgres');
    sql = m.sql;
  }
  catch (e) { return res.status(200).json({ data: [], ok: false, error: e.message }); } 
  
  

try {
    await sql`CREATE TABLE IF NOT EXISTS deposito (producto_id TEXT PRIMARY KEY, llenas INTEGER DEFAULT 0, vacias INTEGER DEFAULT 0, kilos_en_uso DOUBLE PRECISION DEFAULT 0, kilos_restantes DOUBLE PRECISION DEFAULT 0, para_cambio INTEGER DEFAULT 0, en_uso INTEGER DEFAULT 0)`;
    await sql`CREATE TABLE IF NOT EXISTS ventas (id TEXT PRIMARY KEY, fecha TIMESTAMP DEFAULT NOW(), producto_id TEXT, cliente_nombre TEXT, cantidad INTEGER DEFAULT 1, total DOUBLE PRECISION DEFAULT 0, flete DOUBLE PRECISION DEFAULT 0, pago TEXT DEFAULT 'contado', tipo_cliente TEXT DEFAULT 'consumidor_final', modo TEXT DEFAULT 'mostrador', repartidor_id TEXT, kilos DOUBLE PRECISION DEFAULT 0)`;
    await sql`CREATE TABLE IF NOT EXISTS productos (id TEXT PRIMARY KEY, nombre TEXT, tipo TEXT DEFAULT 'gas', precio DOUBLE PRECISION DEFAULT 0, proveedor_id TEXT, stock_minimo INTEGER DEFAULT 2)`;
    await sql`CREATE TABLE IF NOT EXISTS clientes (id TEXT PRIMARY KEY, nombre TEXT, telefono TEXT, direccion TEXT, tipo TEXT DEFAULT 'consumidor_final')`;
    await sql`CREATE TABLE IF NOT EXISTS proveedores (id TEXT PRIMARY KEY, nombre TEXT, telefono TEXT, rut TEXT, direccion TEXT)`;
    await sql`CREATE TABLE IF NOT EXISTS repartidores (id TEXT PRIMARY KEY, nombre TEXT, telefono TEXT)`;
    await sql`ALTER TABLE repartidores ADD COLUMN IF NOT EXISTS nombre TEXT DEFAULT ''`;
    await sql`ALTER TABLE repartidores ADD COLUMN IF NOT EXISTS telefono TEXT DEFAULT ''`;
    await sql`ALTER TABLE productos ADD COLUMN IF NOT EXISTS precio_venta DOUBLE PRECISION DEFAULT 0`;
    await sql`ALTER TABLE productos ADD COLUMN IF NOT EXISTS precio_compra DOUBLE PRECISION DEFAULT 0`;
    await sql`ALTER TABLE productos ADD COLUMN IF NOT EXISTS venta_repartidor BOOLEAN DEFAULT TRUE`;
    await sql`ALTER TABLE productos ADD COLUMN IF NOT EXISTS proveedor_id TEXT`;
    await sql`ALTER TABLE productos ADD COLUMN IF NOT EXISTS stock_minimo INTEGER DEFAULT 2`;
    await sql`CREATE TABLE IF NOT EXISTS stock_otros_deposito (producto_id TEXT PRIMARY KEY, cantidad INTEGER NOT NULL DEFAULT 0, actualizado_en TIMESTAMP DEFAULT NOW())`;
    await sql`CREATE TABLE IF NOT EXISTS stock_otros_repartidor (id UUID PRIMARY KEY, repartidor_id TEXT NOT NULL, producto_id TEXT NOT NULL, cantidad INTEGER NOT NULL DEFAULT 0, actualizado_en TIMESTAMP DEFAULT NOW(), UNIQUE(repartidor_id, producto_id))`;
    await sql`CREATE TABLE IF NOT EXISTS movimientos_stock_otros (id TEXT PRIMARY KEY, tipo_mov TEXT NOT NULL, producto_id TEXT NOT NULL, repartidor_id TEXT DEFAULT '', cantidad INTEGER NOT NULL DEFAULT 0, referencia_id TEXT DEFAULT '', observaciones TEXT DEFAULT '', fecha TIMESTAMP DEFAULT NOW())`;
    await sql`CREATE TABLE IF NOT EXISTS finanzas (id SERIAL PRIMARY KEY, fecha DATE DEFAULT CURRENT_DATE, tipo TEXT, categoria TEXT, descripcion TEXT, monto DOUBLE PRECISION DEFAULT 0, metodo_pago TEXT DEFAULT 'contado')`;
    await sql`ALTER TABLE deposito ADD COLUMN IF NOT EXISTS kilos_restantes DOUBLE PRECISION DEFAULT 0`;
    await sql`ALTER TABLE ventas ADD COLUMN IF NOT EXISTS kilos DOUBLE PRECISION DEFAULT 0`;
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
    await sql`ALTER TABLE gps_locations ADD COLUMN IF NOT EXISTS client_event_id TEXT`;
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS gps_locations_client_event_id_uidx ON gps_locations (client_event_id) WHERE client_event_id IS NOT NULL`;
    await sql`CREATE TABLE IF NOT EXISTS puntos_ref (id TEXT PRIMARY KEY, nombre TEXT, direccion TEXT, lat DOUBLE PRECISION, lng DOUBLE PRECISION, latitud DOUBLE PRECISION, longitud DOUBLE PRECISION)`;
    await sql`CREATE TABLE IF NOT EXISTS cierres (id TEXT PRIMARY KEY, repartidor_id TEXT DEFAULT '', tipo TEXT DEFAULT 'parcial', monto DOUBLE PRECISION DEFAULT 0, detalle TEXT DEFAULT '', total_vendido DOUBLE PRECISION DEFAULT 0, fecha TIMESTAMP DEFAULT NOW())`;
    await sql`CREATE TABLE IF NOT EXISTS jornadas (id TEXT PRIMARY KEY, repartidor_id TEXT DEFAULT '', fecha TEXT DEFAULT '', hora_salida TEXT DEFAULT '', hora_cierre TEXT DEFAULT '', km_inicio INTEGER DEFAULT 0, stock_11_inicial INTEGER DEFAULT 0, stock_13_inicial INTEGER DEFAULT 0, stock_45_inicial INTEGER DEFAULT 0, cambio_inicial DOUBLE PRECISION DEFAULT 0, estado TEXT DEFAULT 'abierta')`;
    await sql`CREATE TABLE IF NOT EXISTS stock_camioneta (id TEXT PRIMARY KEY, repartidor_id TEXT DEFAULT '', producto_id TEXT DEFAULT '', llenas INTEGER DEFAULT 0, vacias INTEGER DEFAULT 0, defectuosas INTEGER DEFAULT 0)`;
    await sql`CREATE TABLE IF NOT EXISTS stock_ (id TEXT PRIMARY KEY, producto_id TEXT DEFAULT '', llenas INTEGER DEFAULT 0, vacias INTEGER DEFAULT 0, defectuosas INTEGER DEFAULT 0)`;
    await sql`CREATE TABLE IF NOT EXISTS movimientos_stock (id TEXT PRIMARY KEY, tipo_mov TEXT DEFAULT '', producto_id TEXT DEFAULT '', repartidor_id TEXT DEFAULT '', llenas INTEGER DEFAULT 0, vacias INTEGER DEFAULT 0, defectuosas INTEGER DEFAULT 0, observaciones TEXT DEFAULT '', referencia_id TEXT DEFAULT '', fecha TIMESTAMP DEFAULT NOW())`;
    await sql`CREATE TABLE IF NOT EXISTS stock_deposito (id TEXT PRIMARY KEY, producto_id TEXT DEFAULT '', llenas INTEGER DEFAULT 0, vacias INTEGER DEFAULT 0, defectuosas INTEGER DEFAULT 0)`;
    await sql`CREATE TABLE IF NOT EXISTS cierres_caja (id SERIAL PRIMARY KEY, tipo TEXT, fecha TEXT, fecha_local TEXT, hoy TEXT, total_ventas DOUBLE PRECISION DEFAULT 0, cantidad_ventas INTEGER DEFAULT 0, cambio_inicial DOUBLE PRECISION DEFAULT 0, efectivo_esperado DOUBLE PRECISION DEFAULT 0, efectivo_real DOUBLE PRECISION DEFAULT 0, diferencia DOUBLE PRECISION DEFAULT 0, nota TEXT DEFAULT '', canal TEXT DEFAULT 'mostrador')`;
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

    // CORREGIDO: antes decía FROM sin tabla
    const c = await sql`SELECT COUNT(*) as c FROM deposito`;
    if (parseInt(c.rows[0].c) === 0) {
      // CORREGIDO: antes decía INSERT INTO sin tabla
      await sql`INSERT INTO deposito (producto_id, llenas, vacias, kilos_en_uso, kilos_restantes) VALUES ('11',5,3,0,0),('13',8,5,0,0),('45',2,1,0,0),('43.5',0,0,43.5,43.5) ON CONFLICT (producto_id) DO NOTHING`;
    }
       if (req.method === 'GET') {
      let rows = [];
      if (table === '') rows = (await sql`SELECT * FROM deposito ORDER BY producto_id`).rows;
      // CORREGIDO: faltaba el GET de deposito, por eso la App veía stock vacío
      else if (table === 'deposito') rows = (await sql`SELECT * FROM deposito ORDER BY producto_id`).rows;
      else if (table === 'ventas') rows = (await sql`SELECT * FROM ventas ORDER BY fecha DESC LIMIT 500`).rows;
      else if (table === 'productos') rows = (await sql`SELECT * FROM productos ORDER BY id`).rows;
      else if (table === 'clientes') rows = (await sql`SELECT * FROM clientes ORDER BY nombre`).rows;
      else if (table === 'proveedores') rows = (await sql`SELECT * FROM proveedores ORDER BY nombre`).rows;
      else if (table === 'repartidores') rows = (await sql`SELECT * FROM repartidores ORDER BY nombre`).rows;
      else if (table === 'gps_locations') {
        // Limpieza 48hs también al LEER, no solo al ESCRIBIR
        // Así aunque la camioneta esté apagada, nunca ves nada de más de 48hs
        try { await sql`DELETE FROM gps_locations WHERE created_at IS NULL OR created_at < NOW() - INTERVAL '48 hours'`; } catch(e) {}
        rows = (await sql`SELECT * FROM gps_locations ORDER BY created_at DESC LIMIT 5000`).rows;
      }
      else if (table === 'puntos_ref') rows = (await sql`SELECT * FROM puntos_ref ORDER BY nombre`).rows;
      else if (table === 'finanzas') rows = (await sql`SELECT * FROM finanzas ORDER BY fecha DESC LIMIT 200`).rows;
      else if (table === 'cierres') rows = (await sql`SELECT * FROM cierres ORDER BY fecha DESC LIMIT 200`).rows;
      else if (table === 'cierres_caja') rows = (await sql`SELECT * FROM cierres_caja ORDER BY id DESC LIMIT 200`).rows;
      else if (table === 'stock_deposito') rows = (await sql`SELECT * FROM stock_deposito ORDER BY producto_id`).rows;
      else if (table === 'jornadas') rows = (await sql`SELECT * FROM jornadas ORDER BY fecha DESC LIMIT 200`).rows;
      else if (table === 'stock_camioneta') rows = (await sql`SELECT * FROM stock_camioneta`).rows;
      else if (table === 'stock_otros_deposito') rows = (await sql`SELECT * FROM stock_otros_deposito ORDER BY producto_id`).rows;
      else if (table === 'stock_otros_repartidor') rows = (await sql`SELECT * FROM stock_otros_repartidor ORDER BY repartidor_id, producto_id`).rows;
      else if (table === 'movimientos_stock_otros') rows = (await sql`SELECT * FROM movimientos_stock_otros ORDER BY fecha DESC LIMIT 1000`).rows;
      else if (table === 'stock_') rows = (await sql`SELECT * FROM stock_`).rows;
      else if (table === 'movimientos_stock') rows = (await sql`SELECT * FROM movimientos_stock ORDER BY fecha DESC LIMIT 500`).rows;
      else if (table === 'puntos_ruta') rows = (await sql`SELECT * FROM puntos_ruta ORDER BY nombre`).rows;
      else if (table === 'configuraciones') rows = (await sql`SELECT * FROM configuraciones`).rows;
      // === FINANZAS - NUEVO ===
      else if (table === 'deudas') rows = (await sql`SELECT * FROM deudas ORDER BY fecha DESC LIMIT 200`).rows;
      else if (table === 'cheques') rows = (await sql`SELECT * FROM cheques ORDER BY fecha_vencimiento LIMIT 200`).rows;
      else if (table === 'notas_credito') rows = (await sql`SELECT * FROM notas_credito ORDER BY fecha DESC LIMIT 200`).rows;
      else if (table === 'terceros') rows = (await sql`SELECT * FROM terceros ORDER BY nombre`).rows;
      return res.status(200).json({ data: rows, ok: true });
    }

    if (req.method === 'DELETE') {
      if (!id) return res.status(200).json({ ok: false, error: 'falta id' });
      try {
        if (table === 'ventas') await sql`DELETE FROM ventas WHERE id=${id}`;
        else if (table === 'productos') await sql`DELETE FROM productos WHERE id=${id}`;
        else if (table === 'clientes') await sql`DELETE FROM clientes WHERE id=${id}`;
        else if (table === 'proveedores') await sql`DELETE FROM proveedores WHERE id=${id}`;
        else if (table === 'repartidores') await sql`DELETE FROM repartidores WHERE id=${id}`;
        else if (table === 'finanzas') await sql`DELETE FROM finanzas WHERE id=${parseInt(id)}`;
        else if (table === 'puntos_ref') await sql`DELETE FROM puntos_ref WHERE id=${id}`;
        else if (table === 'cierres') await sql`DELETE FROM cierres WHERE id=${id}`;
        else if (table === 'cierres_caja') await sql`DELETE FROM cierres_caja WHERE id=${parseInt(id)}`;
        else if (table === 'jornadas') await sql`DELETE FROM jornadas WHERE id=${id}`;
        else if (table === 'movimientos_stock') await sql`DELETE FROM movimientos_stock WHERE id=${id}`;
        else if (table === 'puntos_ruta') await sql`DELETE FROM puntos_ruta WHERE id=${id}`;
        else if (table === 'stock_camioneta') await sql`DELETE FROM stock_camioneta WHERE id=${id}`;
        else if (table === 'stock_deposito') await sql`DELETE FROM stock_deposito WHERE id=${id}`;
        // === FINANZAS - NUEVO ===
        else if (table === 'deudas') await sql`DELETE FROM deudas WHERE id=${id}`;
        else if (table === 'cheques') await sql`DELETE FROM cheques WHERE id=${id}`;
        else if (table === 'notas_credito') await sql`DELETE FROM notas_credito WHERE id=${id}`;
        else if (table === 'terceros') await sql`DELETE FROM terceros WHERE id=${id}`;
      } catch (e) {}
      return res.status(200).json({ ok: true });
    }
      if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});

      // === DEPOSITO ===
      if (table === 'deposito') {
        if (body.accion === 'reset_tubo_43' || body.accion === 'iniciar_tubo_43') {
          await sql`UPDATE deposito SET kilos_en_uso=43.5, kilos_restantes=43.5 WHERE producto_id='43.5'`;
          if (body.borrar_ventas) {
            await sql`DELETE FROM ventas WHERE producto_id LIKE 'FRACC%' OR producto_id='fraccionado' OR cliente_nombre='PRUEBA'`;
            await sql`DELETE FROM finanzas WHERE categoria='Venta' AND fecha = CURRENT_DATE`;
          }
          return res.status(200).json({ ok: true, kilos: 43.5, restante: 43.5 });
        }
        if (body.accion === 'venta_fraccionada') {
          const k = parseFloat(body.kilos) || 1;
          const dep = await sql`SELECT kilos_en_uso FROM deposito WHERE producto_id='43.5'`;
          let actual = parseFloat(dep.rows[0]?.kilos_en_uso);
          if (isNaN(actual)) actual = 43.5;
          const nuevo = Math.max(0, actual - k);
          await sql`UPDATE deposito SET kilos_en_uso=${nuevo}, kilos_restantes=${nuevo} WHERE producto_id='43.5'`;
          return res.status(200).json({ ok: true, restante: nuevo, fracc: true });
        }
        if (body.accion === 'balance_inicial' || body.producto_id) {
          const pid = String(body.producto_id || '');
          const llenas = parseInt(body.llenas) || 0;
          const vacias = parseInt(body.vacias) || 0;
          const para_cambio = parseInt(body.para_cambio) || 0;
          const en_uso = parseInt(body.en_uso) || 0;
          let kilos_en_uso = parseFloat(body.kilos_en_uso ?? body.kilos_restantes ?? 0) || 0;
          let kilos_restantes = parseFloat(body.kilos_restantes ?? body.kilos_en_uso ?? 0) || 0;
          if (pid.includes('43')) {
            if (!kilos_en_uso && !kilos_restantes) { kilos_en_uso = 43.5; kilos_restantes = 43.5; }
            if (!kilos_en_uso) kilos_en_uso = kilos_restantes;
            if (!kilos_restantes) kilos_restantes = kilos_en_uso;
          }
          await sql`INSERT INTO deposito (producto_id, llenas, vacias, kilos_en_uso, kilos_restantes, para_cambio, en_uso) VALUES (${pid}, ${llenas}, ${vacias}, ${kilos_en_uso}, ${kilos_restantes}, ${para_cambio}, ${en_uso}) ON CONFLICT (producto_id) DO UPDATE SET llenas=${llenas}, vacias=${vacias}, kilos_en_uso=${kilos_en_uso}, kilos_restantes=${kilos_restantes}, para_cambio=${para_cambio}, en_uso=${en_uso}`;
          return res.status(200).json({ ok: true });
        }
      }

      // === VENTAS ===
      if (table === 'ventas') {
        if (body.tipo_venta === 'venta_otro' && (body.origen === 'app' || body.canal === 'app')) {
          const fecha = body.fecha || body.fecha_hora || new Date().toISOString();
          const operacion = await sql`SELECT registrar_venta_otro(${String(body.id || '')}, ${fecha}, ${String(body.repartidor_id || '')}, ${String(body.producto_id || '')}, ${String(body.cliente_id || '')}, ${String(body.cliente_nombre || body.cliente || 'Cliente')}, ${String(body.tipo_cliente || 'consumidor_final')}, ${parseInt(body.cantidad) || 0}, ${parseFloat(body.total) || 0}, ${String(body.metodo_pago || body.pago || 'efectivo')}, ${String(body.estado || 'Cobrado')}) AS result`;
          const resultado = operacion.rows[0]?.result || { ok: false, error: 'No se pudo registrar la venta de Otros' };
          return res.status(resultado.ok ? 200 : 409).json(resultado);
        }
        const vid = body.id || 'v_' + Date.now();
        const pidRaw = String(body.producto_id || '');
        const pidU = pidRaw.toUpperCase();
        const esFracc = pidU.includes('FRACC') || pidU === 'FRACCIONADO' || body.accion === 'venta_fraccionada';
        const esApp = body.origen === 'app' || body.canal === 'app';
        let kilosVend = parseFloat(body.kilos);
        if (isNaN(kilosVend) || kilosVend === 0) {
          const m = pidU.match(/([\d]+(?:\.[\d]+)?)/);
          kilosVend = (esFracc && m) ? parseFloat(m[0]) : 0;
          if (esFracc && (!kilosVend || kilosVend > 10)) kilosVend = 1;
        }
        const fechaParaGuardar = body.fecha || body.fecha_hora || new Date().toISOString();
        const fechaLocalParaGuardar = body.fecha_local || '';
        const hoyParaGuardar = body.hoy || fechaParaGuardar.split('T')[0];
        const canalParaGuardar = body.canal || body.origen || body.modo || 'mostrador';
        const tipoParaGuardar = body.tipo || body.tipo_venta || 'solo_gas';
        const cantParaGuardar = parseInt(body.cantidad_llenas ?? body.cantidad) || 1;
        const pagoParaGuardar = body.metodo_pago || body.pago || 'contado';
        const clienteNombreParaGuardar = body.cliente_nombre || body.cliente || 'Cliente';
        await sql`INSERT INTO ventas (id, fecha, fecha_hora, fecha_local, hoy, canal, tipo, tipo_venta, producto_id, cliente_nombre, cantidad, total, flete, pago, tipo_cliente, modo, repartidor_id, kilos, origen, cliente_id, cantidad_llenas, cantidad_vacias, cantidad_defectuosas, metodo_pago, estado) VALUES (${vid}, ${fechaParaGuardar}, ${fechaParaGuardar}, ${fechaLocalParaGuardar}, ${hoyParaGuardar}, ${canalParaGuardar}, ${tipoParaGuardar}, ${tipoParaGuardar}, ${pidRaw || '13'}, ${clienteNombreParaGuardar}, ${cantParaGuardar}, ${parseFloat(body.total) || 0}, ${parseFloat(body.flete) || 0}, ${pagoParaGuardar}, ${body.tipo_cliente || 'consumidor_final'}, ${body.modo || 'mostrador'}, ${body.repartidor_id || ''}, ${kilosVend || 0}, ${body.origen || 'mostrador'}, ${body.cliente_id || ''}, ${parseInt(body.cantidad_llenas ?? body.cantidad) || 1}, ${parseInt(body.cantidad_vacias) || 0}, ${parseInt(body.cantidad_defectuosas) || 0}, ${pagoParaGuardar}, ${body.estado || 'Cobrado'}) ON CONFLICT (id) DO UPDATE SET total=${parseFloat(body.total)||0}, estado=${body.estado||'Cobrado'}, metodo_pago=${pagoParaGuardar}, pago=${pagoParaGuardar}`;
        let restante = null;
        if (esFracc) {
          const dep = await sql`SELECT kilos_en_uso FROM deposito WHERE producto_id='43.5'`;
          let actual = parseFloat(dep.rows[0]?.kilos_en_uso);
          if (isNaN(actual)) actual = 43.5;
          restante = Math.max(0, actual - kilosVend);
          await sql`UPDATE deposito SET kilos_en_uso=${restante}, kilos_restantes=${restante} WHERE producto_id='43.5'`;
        } else if (!esApp && pidRaw && pidRaw !== '43.5') {
          const dep = await sql`SELECT * FROM deposito WHERE producto_id=${pidRaw}`;
          if (dep.rows[0]) {
            const nl = Math.max(0, (dep.rows[0].llenas || 0) - cantParaGuardar);
            const nv = (dep.rows[0].vacias || 0) + cantParaGuardar;
            await sql`UPDATE deposito SET llenas=${nl}, vacias=${nv} WHERE producto_id=${pidRaw}`;
          }
        }
        try { await sql`INSERT INTO finanzas (fecha, tipo, categoria, descripcion, monto, metodo_pago) VALUES (CURRENT_DATE,'ingreso','Venta',${'Venta ' + pidRaw},${parseFloat(body.total) || 0},${pagoParaGuardar})`; } catch (e) {}
        return res.status(200).json({ ok: true, id: vid, fracc: esFracc, kilos: kilosVend, restante });
      }

      if (table === 'productos') {
        const idProd = String(body.id ?? body.producto_id ?? '');
        if (!idProd) return res.status(200).json({ ok: false, error: 'falta id' });
        const limpiar = (v) => { if (v === null || v === undefined || v === '') return null; const n = parseFloat(String(v).replace(/[^0-9.,-]/g, '').replace(',', '.')); return isNaN(n) ? null : n; };
        const ex = await sql`SELECT * FROM productos WHERE id=${idProd}`;
        const nombreFinal = body.nombre ?? ex.rows[0]?.nombre ?? '';
        const tipoFinal = body.tipo ?? ex.rows[0]?.tipo ?? 'gas';
        const ventaRepartidor = body.venta_repartidor === undefined ? (ex.rows[0]?.venta_repartidor ?? tipoFinal === 'gas') : Boolean(body.venta_repartidor);
        const pv = limpiar(body.precio_venta ?? body.precio ?? body.venta ?? body.precioVenta) ?? ex.rows[0]?.precio_venta ?? ex.rows[0]?.precio ?? 0;
        const pc = limpiar(body.precio_compra ?? body.compra ?? body.precioCompra) ?? ex.rows[0]?.precio_compra ?? 0;
        const proveedorFinal = body.proveedor_id === undefined ? (ex.rows[0]?.proveedor_id ?? null) : (body.proveedor_id || null);
        const stockMinimoFinal = Math.max(0, parseInt(body.stock_minimo ?? ex.rows[0]?.stock_minimo ?? 2) || 0);
        await sql`INSERT INTO productos (id, nombre, tipo, precio, precio_venta, precio_compra, venta_repartidor, proveedor_id, stock_minimo) VALUES (${idProd}, ${nombreFinal}, ${tipoFinal}, ${pv}, ${pv}, ${pc}, ${ventaRepartidor}, ${proveedorFinal}, ${stockMinimoFinal}) ON CONFLICT (id) DO UPDATE SET nombre=${nombreFinal}, tipo=${tipoFinal}, precio=${pv}, precio_venta=${pv}, precio_compra=${pc}, venta_repartidor=${ventaRepartidor}, proveedor_id=${proveedorFinal}, stock_minimo=${stockMinimoFinal}`;
        if (String(tipoFinal).trim().toLowerCase() === 'otro') {
          await sql`INSERT INTO stock_otros_deposito (producto_id, cantidad) VALUES (${idProd}, 0) ON CONFLICT (producto_id) DO NOTHING`;
        }
        return res.status(200).json({ ok: true });
      }

      if (table === 'clientes') { await sql`INSERT INTO clientes (id, nombre, telefono, direccion, tipo) VALUES (${body.id}, ${body.nombre}, ${body.telefono || ''}, ${body.direccion || ''}, ${body.tipo || 'consumidor_final'}) ON CONFLICT (id) DO UPDATE SET nombre=${body.nombre}`; return res.status(200).json({ ok: true }); }
      if (table === 'proveedores') { await sql`INSERT INTO proveedores (id, nombre, telefono, rut, direccion) VALUES (${body.id}, ${body.nombre}, ${body.telefono || ''}, ${body.rut || ''}, ${body.direccion || ''}) ON CONFLICT (id) DO UPDATE SET nombre=${body.nombre}`; return res.status(200).json({ ok: true }); }
      if (table === 'repartidores') { await sql`INSERT INTO repartidores (id, nombre, telefono) VALUES (${body.id}, ${body.nombre}, ${body.telefono || ''}) ON CONFLICT (id) DO UPDATE SET nombre=${body.nombre}, telefono=${body.telefono || ''}`; return res.status(200).json({ ok: true }); }

      if (table === 'gps_locations') {
        // CORREGIDO: acá faltaba el await sql`...`
        await sql`DELETE FROM gps_locations WHERE created_at IS NULL OR created_at < NOW() - INTERVAL '48 hours'`;
        const lat = parseFloat(body.lat ?? body.latitude ?? 0) || 0;
        const lng = parseFloat(body.lng ?? body.longitude ?? 0) || 0;
        const vel = parseFloat(body.velocidad ?? body.speed ?? 0) || 0;
        const bat = parseFloat(body.bateria ?? body.battery ?? 0) || 0;
        const repId = String(body.repartidor_id || body.device_id || body.repartidor || '');
        const fechaLocal = body.fecha_local || body.hoy || new Date().toLocaleDateString('en-CA',{timeZone:'America/Montevideo'});
        const eventId = typeof body.event_id === 'string' && body.event_id.trim() ? body.event_id.trim() : null;
        const capturedAt = body.timestamp ? new Date(body.timestamp) : new Date();
        const createdAt = Number.isNaN(capturedAt.getTime()) ? new Date() : capturedAt;
        // No recuperar ni insertar ubicaciones con más de 48 horas.
        // La respuesta OK permite que Android retire el evento vencido de su cola.
        if (createdAt.getTime() < Date.now() - 48 * 60 * 60 * 1000) {
          return res.status(200).json({ ok: true, expired: true });
        }
        const inserted = await sql`
          INSERT INTO gps_locations
            (client_event_id, repartidor_id, device_id, lat, lng, latitude, longitude,
             velocidad, speed, bateria, battery, fecha_local, hoy, created_at)
          VALUES
            (${eventId}, ${repId}, ${repId}, ${lat}, ${lng}, ${lat}, ${lng},
             ${vel}, ${vel}, ${bat}, ${bat}, ${fechaLocal}, ${fechaLocal}, ${createdAt.toISOString()})
          ON CONFLICT (client_event_id) WHERE client_event_id IS NOT NULL DO NOTHING
          RETURNING id
        `;
        return res.status(200).json({ ok: true, duplicate: inserted.rows.length === 0 });
      }

      if (table === 'puntos_ref') { await sql`INSERT INTO puntos_ref (id, nombre, direccion, lat, lng, latitud, longitud) VALUES (${body.id}, ${body.nombre}, ${body.direccion||''}, ${parseFloat(body.lat||body.latitud)||0}, ${parseFloat(body.lng||body.longitud)||0}, ${parseFloat(body.lat||body.latitud)||0}, ${parseFloat(body.lng||body.longitud)||0}) ON CONFLICT (id) DO UPDATE SET nombre=${body.nombre}, direccion=${body.direccion||''}`; return res.status(200).json({ ok: true }); }
      if (table === 'finanzas') { await sql`INSERT INTO finanzas (fecha, tipo, categoria, descripcion, monto, metodo_pago) VALUES (${body.fecha || new Date().toISOString().split('T')[0]}, ${body.tipo}, ${body.categoria}, ${body.descripcion}, ${parseFloat(body.monto) || 0}, ${body.metodo_pago || 'contado'})`; return res.status(200).json({ ok: true }); }
      if (table === 'cierres') { await sql`INSERT INTO cierres (id, repartidor_id, tipo, monto, detalle, total_vendido, fecha) VALUES (${body.id}, ${body.repartidor_id||''}, ${body.tipo||'parcial'}, ${parseFloat(body.monto)||0}, ${body.detalle||''}, ${parseFloat(body.total_vendido)||0}, ${body.fecha||new Date().toISOString()}) ON CONFLICT (id) DO UPDATE SET monto=${parseFloat(body.monto)||0}, tipo=${body.tipo||'parcial'}`; return res.status(200).json({ ok: true }); }
      if (table === 'cierres_caja') {
        await sql`INSERT INTO cierres_caja (tipo, fecha, fecha_local, hoy, total_ventas, cantidad_ventas, cambio_inicial, efectivo_esperado, efectivo_real, diferencia, nota, canal) VALUES (${body.tipo||'parcial'}, ${body.fecha||''}, ${body.fecha_local||''}, ${body.hoy||''}, ${parseFloat(body.total_ventas)||0}, ${parseInt(body.cantidad_ventas)||0}, ${parseFloat(body.cambio_inicial)||0}, ${parseFloat(body.efectivo_esperado)||0}, ${parseFloat(body.efectivo_real)||0}, ${parseFloat(body.diferencia)||0}, ${body.nota||''}, ${body.canal||'mostrador'})`;
        return res.status(200).json({ ok: true });
      }
      if (table === 'jornadas') { await sql`INSERT INTO jornadas (id, repartidor_id, fecha, hora_salida, hora_cierre, km_inicio, stock_11_inicial, stock_13_inicial, stock_45_inicial, cambio_inicial, estado) VALUES (${body.id}, ${body.repartidor_id||''}, ${body.fecha||''}, ${body.hora_salida||''}, ${body.hora_cierre||''}, ${parseInt(body.km_inicio)||0}, ${parseInt(body.stock_11_inicial)||0}, ${parseInt(body.stock_13_inicial)||0}, ${parseInt(body.stock_45_inicial)||0}, ${parseFloat(body.cambio_inicial)||0}, ${body.estado||'abierta'}) ON CONFLICT (id) DO UPDATE SET estado=${body.estado||'abierta'}, hora_cierre=${body.hora_cierre||''}`; return res.status(200).json({ ok: true }); }
      if (table === 'stock_camioneta') { await sql`INSERT INTO stock_camioneta (id, repartidor_id, producto_id, llenas, vacias, defectuosas) VALUES (${body.id}, ${body.repartidor_id||''}, ${String(body.producto_id||'')}, ${parseInt(body.llenas)||0}, ${parseInt(body.vacias)||0}, ${parseInt(body.defectuosas)||0}) ON CONFLICT (id) DO UPDATE SET llenas=${parseInt(body.llenas)||0}, vacias=${parseInt(body.vacias)||0}, defectuosas=${parseInt(body.defectuosas)||0}`; return res.status(200).json({ ok: true }); }
      // El ajuste de depósito usa una función SQL para guardar saldo y movimiento atómicamente.
      if (table === 'stock_otros_deposito') {
        if (body.accion === 'cargar_jornada') {
          const referencia=String(body.referencia_id||''), repartidor=String(body.repartidor_id||'');
          const items=Array.isArray(body.items)?body.items:[];
          if(!referencia||!repartidor||!items.length)
            return res.status(400).json({ok:false,error:'Datos de carga de jornada incompletos'});
          const operacion=await sql`SELECT cargar_otros_jornada(${referencia},${repartidor},${JSON.stringify(items)}::jsonb) AS result`;
          const resultado=operacion.rows[0]?.result||{ok:false,error:'No se pudo cargar el inventario Otros'};
          return res.status(resultado.ok?200:409).json(resultado);
        }
        if (body.accion === 'ajustar') {
          const pid=String(body.producto_id||''), movId=String(body.id||'');
          const cantidad=Number(body.cantidad);
          if(!pid||!movId||!Number.isInteger(cantidad)||cantidad<0)
            return res.status(400).json({ok:false,error:'Datos de ajuste inválidos'});
          const operacion=await sql`SELECT ajustar_stock_otros_deposito(${movId},${pid},${cantidad},${String(body.observaciones||'Ajuste desde web')},${body.fecha||new Date().toISOString()}) AS result`;
          const resultado=operacion.rows[0]?.result||{ok:false,error:'No se pudo ajustar el inventario'};
          return res.status(resultado.ok?200:409).json(resultado);
        }
        const pid=String(body.producto_id||'');
        if(!pid) return res.status(400).json({ok:false,error:'falta producto_id'});
        const cantidad=Math.max(0,parseInt(body.cantidad)||0);
        await sql`INSERT INTO stock_otros_deposito (producto_id,cantidad,actualizado_en) VALUES (${pid},${cantidad},NOW()) ON CONFLICT (producto_id) DO UPDATE SET cantidad=${cantidad},actualizado_en=NOW()`;
        return res.status(200).json({ok:true});
      }
      if (table === 'stock_otros_repartidor') {
        const rid=String(body.repartidor_id||''), pid=String(body.producto_id||'');
        if(!rid||!pid) return res.status(400).json({ok:false,error:'faltan repartidor_id/producto_id'});
        const cantidad=Math.max(0,parseInt(body.cantidad)||0);
        await sql`INSERT INTO stock_otros_repartidor (id,repartidor_id,producto_id,cantidad,actualizado_en) VALUES (${body.id},${rid},${pid},${cantidad},NOW()) ON CONFLICT (repartidor_id,producto_id) DO UPDATE SET cantidad=${cantidad},actualizado_en=NOW()`;
        return res.status(200).json({ok:true});
      }
      if (table === 'movimientos_stock_otros') {
        await sql`INSERT INTO movimientos_stock_otros (id,tipo_mov,producto_id,repartidor_id,cantidad,referencia_id,observaciones,fecha) VALUES (${body.id},${body.tipo_mov||''},${String(body.producto_id||'')},${body.repartidor_id||''},${parseInt(body.cantidad)||0},${body.referencia_id||''},${body.observaciones||''},${body.fecha||new Date().toISOString()}) ON CONFLICT (id) DO NOTHING`;
        return res.status(200).json({ok:true});
      }
      if (table === 'stock_deposito') { await sql`INSERT INTO stock_deposito (id, producto_id, llenas, vacias, defectuosas) VALUES (${body.id}, ${String(body.producto_id||'')}, ${parseInt(body.llenas)||0}, ${parseInt(body.vacias)||0}, ${parseInt(body.defectuosas)||0}) ON CONFLICT (id) DO UPDATE SET llenas=${parseInt(body.llenas)||0}, vacias=${parseInt(body.vacias)||0}, defectuosas=${parseInt(body.defectuosas)||0}`; return res.status(200).json({ ok: true }); }
      if (table === 'movimientos_stock') { await sql`INSERT INTO movimientos_stock (id, tipo_mov, producto_id, repartidor_id, llenas, vacias, defectuosas, observaciones, referencia_id, fecha) VALUES (${body.id}, ${body.tipo_mov||''}, ${String(body.producto_id||'')}, ${body.repartidor_id||''}, ${parseInt(body.llenas)||0}, ${parseInt(body.vacias)||0}, ${parseInt(body.defectuosas)||0}, ${body.observaciones||''}, ${body.referencia_id||''}, ${body.fecha||new Date().toISOString()}) ON CONFLICT (id) DO NOTHING`; return res.status(200).json({ ok: true }); }
      if (table === 'puntos_ruta') { await sql`INSERT INTO puntos_ruta (id, nombre, telefono, latitud, longitud, tipo, categoria, fecha) VALUES (${body.id}, ${body.nombre||''}, ${body.telefono||''}, ${parseFloat(body.latitud)||0}, ${parseFloat(body.longitud)||0}, ${body.tipo||''}, ${body.categoria||body.tipo||''}, ${body.fecha||new Date().toISOString()}) ON CONFLICT (id) DO UPDATE SET nombre=${body.nombre||''}`; return res.status(200).json({ ok: true }); }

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
      return res.status(200).json({ ok: true });
    }

    return res.status(200).json({ ok: true });

  } catch (e) {
    console.error('API POSTGRES ERROR:', e);
    return res.status(500).json({ ok: false, error: String(e.message || e) });
  }
}
