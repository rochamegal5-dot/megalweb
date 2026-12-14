-- MegalRocha: migración aditiva para catálogo e inventario de Otros.
-- Ejecutar SOLO en Neon Preview después de confirmar la conexión de Preview.
-- No borra ni sobrescribe existencias existentes; crea saldo 0 únicamente si falta.

BEGIN;

ALTER TABLE productos
  ADD COLUMN IF NOT EXISTS proveedor_id TEXT,
  ADD COLUMN IF NOT EXISTS stock_minimo INTEGER DEFAULT 2;

UPDATE productos
SET stock_minimo = 2
WHERE stock_minimo IS NULL OR stock_minimo < 0;

CREATE TABLE IF NOT EXISTS stock_otros_deposito (
  producto_id TEXT PRIMARY KEY,
  cantidad INTEGER NOT NULL DEFAULT 0 CHECK (cantidad >= 0),
  actualizado_en TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_otros_repartidor (
  id UUID PRIMARY KEY,
  repartidor_id TEXT NOT NULL,
  producto_id TEXT NOT NULL,
  cantidad INTEGER NOT NULL DEFAULT 0 CHECK (cantidad >= 0),
  actualizado_en TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (repartidor_id, producto_id)
);

CREATE TABLE IF NOT EXISTS movimientos_stock_otros (
  id TEXT PRIMARY KEY,
  tipo_mov TEXT NOT NULL,
  producto_id TEXT NOT NULL,
  repartidor_id TEXT DEFAULT '',
  cantidad INTEGER NOT NULL DEFAULT 0,
  referencia_id TEXT DEFAULT '',
  observaciones TEXT DEFAULT '',
  fecha TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_otros_repartidor_producto
  ON stock_otros_repartidor (repartidor_id, producto_id);
CREATE INDEX IF NOT EXISTS idx_movimientos_stock_otros_fecha
  ON movimientos_stock_otros (fecha DESC);
CREATE INDEX IF NOT EXISTS idx_movimientos_stock_otros_referencia
  ON movimientos_stock_otros (referencia_id);

INSERT INTO stock_otros_deposito (producto_id, cantidad)
SELECT id, 0
FROM productos
WHERE LOWER(COALESCE(tipo, 'gas')) = 'otro'
ON CONFLICT (producto_id) DO NOTHING;


-- Registra una venta de Otros y descuenta stock en una única transacción SQL.
-- La llamada es idempotente por ventas.id: reintentar no vuelve a descontar.
-- Asegurar las columnas utilizadas por la operación atómica sin alterar datos existentes.
ALTER TABLE ventas
  ADD COLUMN IF NOT EXISTS fecha_hora TIMESTAMP DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS fecha_local TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS hoy TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS canal TEXT DEFAULT 'mostrador',
  ADD COLUMN IF NOT EXISTS tipo TEXT DEFAULT 'solo_gas',
  ADD COLUMN IF NOT EXISTS tipo_venta TEXT DEFAULT 'mostrador',
  ADD COLUMN IF NOT EXISTS producto_id TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS cliente_nombre TEXT DEFAULT 'Cliente',
  ADD COLUMN IF NOT EXISTS cantidad INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS total DOUBLE PRECISION DEFAULT 0,
  ADD COLUMN IF NOT EXISTS flete DOUBLE PRECISION DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pago TEXT DEFAULT 'contado',
  ADD COLUMN IF NOT EXISTS tipo_cliente TEXT DEFAULT 'consumidor_final',
  ADD COLUMN IF NOT EXISTS modo TEXT DEFAULT 'mostrador',
  ADD COLUMN IF NOT EXISTS repartidor_id TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS kilos DOUBLE PRECISION DEFAULT 0,
  ADD COLUMN IF NOT EXISTS origen TEXT DEFAULT 'mostrador',
  ADD COLUMN IF NOT EXISTS cliente_id TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS cantidad_llenas INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cantidad_vacias INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cantidad_defectuosas INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS metodo_pago TEXT DEFAULT 'efectivo',
  ADD COLUMN IF NOT EXISTS estado TEXT DEFAULT 'Cobrado';

CREATE TABLE IF NOT EXISTS finanzas (
  id BIGSERIAL PRIMARY KEY,
  fecha DATE DEFAULT CURRENT_DATE,
  tipo TEXT,
  categoria TEXT,
  descripcion TEXT,
  monto DOUBLE PRECISION DEFAULT 0,
  metodo_pago TEXT DEFAULT 'contado'
);

CREATE OR REPLACE FUNCTION registrar_venta_otro(
  p_id TEXT,
  p_fecha TIMESTAMP,
  p_repartidor_id TEXT,
  p_producto_id TEXT,
  p_cliente_id TEXT,
  p_cliente_nombre TEXT,
  p_tipo_cliente TEXT,
  p_cantidad INTEGER,
  p_total DOUBLE PRECISION,
  p_metodo_pago TEXT,
  p_estado TEXT
) RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_stock INTEGER;
BEGIN
  IF COALESCE(p_id, '') = '' OR COALESCE(p_repartidor_id, '') = ''
     OR COALESCE(p_producto_id, '') = '' OR COALESCE(p_cantidad, 0) <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Datos de venta de Otros incompletos');
  END IF;

  IF EXISTS (SELECT 1 FROM ventas WHERE id = p_id) THEN
    RETURN jsonb_build_object('ok', true, 'duplicate', true);
  END IF;

  SELECT cantidad INTO v_stock
  FROM stock_otros_repartidor
  WHERE repartidor_id = p_repartidor_id AND producto_id = p_producto_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'No hay stock de este producto en la camioneta');
  END IF;
  IF v_stock < p_cantidad THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Stock insuficiente. Disponible: ' || v_stock);
  END IF;

  INSERT INTO ventas (
    id, fecha, fecha_hora, fecha_local, hoy, canal, tipo, tipo_venta,
    producto_id, cliente_nombre, cantidad, total, flete, pago, tipo_cliente,
    modo, repartidor_id, kilos, origen, cliente_id, cantidad_llenas,
    cantidad_vacias, cantidad_defectuosas, metodo_pago, estado
  ) VALUES (
    p_id, COALESCE(p_fecha, NOW()), COALESCE(p_fecha, NOW()),
    COALESCE(p_fecha, NOW())::date::text, COALESCE(p_fecha, NOW())::date::text,
    'app', 'venta_otro', 'venta_otro', p_producto_id,
    COALESCE(p_cliente_nombre, 'Cliente'), p_cantidad, COALESCE(p_total, 0),
    0, COALESCE(p_metodo_pago, 'efectivo'), COALESCE(p_tipo_cliente, 'consumidor_final'),
    'repartidor', p_repartidor_id, 0, 'app', COALESCE(p_cliente_id, ''),
    p_cantidad, 0, 0, COALESCE(p_metodo_pago, 'efectivo'), COALESCE(p_estado, 'Cobrado')
  );

  UPDATE stock_otros_repartidor
  SET cantidad = cantidad - p_cantidad, actualizado_en = NOW()
  WHERE repartidor_id = p_repartidor_id AND producto_id = p_producto_id;

  INSERT INTO movimientos_stock_otros (
    id, tipo_mov, producto_id, repartidor_id, cantidad, referencia_id, observaciones, fecha
  ) VALUES (
    p_id || '_stock', 'venta', p_producto_id, p_repartidor_id, -p_cantidad,
    p_id, 'Venta desde APK (operación atómica)', COALESCE(p_fecha, NOW())
  ) ON CONFLICT (id) DO NOTHING;

  INSERT INTO finanzas (fecha, tipo, categoria, descripcion, monto, metodo_pago)
  VALUES (
    COALESCE(p_fecha, NOW())::date, 'ingreso', 'Venta',
    'Venta ' || p_producto_id, COALESCE(p_total, 0),
    COALESCE(p_metodo_pago, 'efectivo')
  );

  RETURN jsonb_build_object(
    'ok', true, 'duplicate', false, 'stock_restante', v_stock - p_cantidad
  );
END;
$$;

-- Atomic stock adjustment for the Otros warehouse.
CREATE OR REPLACE FUNCTION ajustar_stock_otros_deposito(p_id TEXT,p_producto_id TEXT,p_cantidad INTEGER,p_observaciones TEXT DEFAULT '',p_fecha TIMESTAMPTZ DEFAULT NOW()) RETURNS JSONB LANGUAGE plpgsql AS $ DECLARE v_anterior INTEGER; v_diferencia INTEGER; BEGIN IF COALESCE(p_id,'')='' OR COALESCE(p_producto_id,'')='' OR COALESCE(p_cantidad,-1)<0 THEN RETURN jsonb_build_object('ok',false,'error','Datos de ajuste incompletos'); END IF; IF EXISTS(SELECT 1 FROM movimientos_stock_otros WHERE id=p_id) THEN RETURN jsonb_build_object('ok',true,'duplicate',true); END IF; IF NOT EXISTS(SELECT 1 FROM productos WHERE id=p_producto_id AND LOWER(COALESCE(tipo,'gas'))='otro') THEN RETURN jsonb_build_object('ok',false,'error','El producto no existe o no pertenece a Otros'); END IF; INSERT INTO stock_otros_deposito(producto_id,cantidad) VALUES(p_producto_id,0) ON CONFLICT(producto_id) DO NOTHING; SELECT cantidad INTO v_anterior FROM stock_otros_deposito WHERE producto_id=p_producto_id FOR UPDATE; v_diferencia:=p_cantidad-v_anterior; UPDATE stock_otros_deposito SET cantidad=p_cantidad,actualizado_en=COALESCE(p_fecha,NOW()) WHERE producto_id=p_producto_id; INSERT INTO movimientos_stock_otros(id,tipo_mov,producto_id,repartidor_id,cantidad,referencia_id,observaciones,fecha) VALUES(p_id,'ajuste_deposito',p_producto_id,'',v_diferencia,p_id,COALESCE(p_observaciones,'Ajuste de inventario'),COALESCE(p_fecha,NOW())); RETURN jsonb_build_object('ok',true,'duplicate',false,'stock_anterior',v_anterior,'stock_actual',p_cantidad,'diferencia',v_diferencia); END; $;

-- Carga completa de Otros al repartidor: todo o nada e idempotente por jornada.
CREATE OR REPLACE FUNCTION cargar_otros_jornada(
  p_referencia_id TEXT,
  p_repartidor_id TEXT,
  p_items JSONB
) RETURNS JSONB
LANGUAGE plpgsql
AS $
DECLARE
  v_item JSONB;
  v_producto_id TEXT;
  v_cantidad INTEGER;
  v_disponible INTEGER;
BEGIN
  IF COALESCE(p_referencia_id,'')='' OR COALESCE(p_repartidor_id,'')=''
     OR jsonb_typeof(p_items) <> 'array' THEN
    RETURN jsonb_build_object('ok',false,'error','Datos de carga incompletos');
  END IF;

  IF EXISTS (
    SELECT 1 FROM movimientos_stock_otros
    WHERE referencia_id=p_referencia_id AND tipo_mov='carga_camioneta'
  ) THEN
    RETURN jsonb_build_object('ok',true,'duplicate',true);
  END IF;

  -- Validar y bloquear todos los saldos de depósito antes de modificar cualquiera.
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) ORDER BY value->>'producto_id'
  LOOP
    v_producto_id := COALESCE(v_item->>'producto_id','');
    v_cantidad := COALESCE((v_item->>'cantidad')::INTEGER,0);
    IF v_producto_id='' OR v_cantidad<=0 THEN
      RETURN jsonb_build_object('ok',false,'error','Producto o cantidad inválidos en la carga');
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM productos
      WHERE id=v_producto_id AND LOWER(COALESCE(tipo,'gas'))='otro'
        AND COALESCE(venta_repartidor,TRUE)=TRUE
    ) THEN
      RETURN jsonb_build_object('ok',false,'error','Producto no habilitado para reparto: '||v_producto_id);
    END IF;
    SELECT cantidad INTO v_disponible
    FROM stock_otros_deposito WHERE producto_id=v_producto_id FOR UPDATE;
    IF NOT FOUND OR v_disponible<v_cantidad THEN
      RETURN jsonb_build_object('ok',false,'error','Stock insuficiente en depósito para '||v_producto_id);
    END IF;
  END LOOP;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) ORDER BY value->>'producto_id'
  LOOP
    v_producto_id := v_item->>'producto_id';
    v_cantidad := (v_item->>'cantidad')::INTEGER;

    UPDATE stock_otros_deposito
    SET cantidad=cantidad-v_cantidad, actualizado_en=NOW()
    WHERE producto_id=v_producto_id;

    INSERT INTO stock_otros_repartidor(id,repartidor_id,producto_id,cantidad,actualizado_en)
    VALUES(gen_random_uuid(),p_repartidor_id,v_producto_id,v_cantidad,NOW())
    ON CONFLICT(repartidor_id,producto_id)
    DO UPDATE SET cantidad=stock_otros_repartidor.cantidad+EXCLUDED.cantidad,
      actualizado_en=NOW();

    INSERT INTO movimientos_stock_otros
      (id,tipo_mov,producto_id,repartidor_id,cantidad,referencia_id,observaciones,fecha)
    VALUES
      (p_referencia_id||'_'||v_producto_id,'carga_camioneta',v_producto_id,
       p_repartidor_id,v_cantidad,p_referencia_id,'Carga inicial de jornada',NOW());
  END LOOP;

  RETURN jsonb_build_object('ok',true,'duplicate',false);
END;
$;

COMMIT;
