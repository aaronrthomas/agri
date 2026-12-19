-- Link optional operator login account to operator profile
ALTER TABLE operators
  ADD COLUMN IF NOT EXISTS user_id BIGINT UNIQUE REFERENCES users(id) ON DELETE SET NULL;

-- Track actual start time when a booking moves to in_progress
ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS actual_start_at TIMESTAMPTZ;

-- Enrich fuel logs with optional notes and derived unit rate
ALTER TABLE fuel_logs
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS rate_per_litre_paise BIGINT CHECK (rate_per_litre_paise >= 0);

-- Enrich spare parts with optional metadata
ALTER TABLE spare_parts
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS unit TEXT NOT NULL DEFAULT 'pcs',
  ADD COLUMN IF NOT EXISTS unit_cost_paise BIGINT NOT NULL DEFAULT 0 CHECK (unit_cost_paise >= 0);

-- Track spare parts usage against equipment or maintenance events
CREATE TABLE IF NOT EXISTS spare_part_usage (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  spare_part_id BIGINT NOT NULL REFERENCES spare_parts(id),
  equipment_id BIGINT REFERENCES equipment(id),
  maintenance_id BIGINT REFERENCES maintenance(id),
  quantity_used INTEGER NOT NULL CHECK (quantity_used > 0),
  notes TEXT,
  used_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS spare_part_usage_part_idx ON spare_part_usage(spare_part_id);
CREATE INDEX IF NOT EXISTS spare_part_usage_equipment_idx ON spare_part_usage(equipment_id);
