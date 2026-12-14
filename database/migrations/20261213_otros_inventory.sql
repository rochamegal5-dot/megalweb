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

COMMIT;
