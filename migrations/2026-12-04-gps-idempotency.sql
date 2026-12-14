-- GasTrack GPS idempotency and query indexes
-- Run manually in the Neon SQL Editor only after reviewing and approving this migration.
-- This file is intentionally NOT executed by the application or deployment.

ALTER TABLE public.gps_locations
  ADD COLUMN IF NOT EXISTS client_event_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_gps_locations_client_event_id
  ON public.gps_locations (client_event_id);

CREATE INDEX IF NOT EXISTS idx_gps_locations_created_at
  ON public.gps_locations (created_at);

CREATE INDEX IF NOT EXISTS idx_gps_locations_repartidor_fecha
  ON public.gps_locations (repartidor_id, created_at DESC);
