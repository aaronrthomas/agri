CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE users (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
 role TEXT NOT NULL CHECK (role IN ('owner','manager','staff','operator')),
 active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE farmers (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 name TEXT NOT NULL, phone TEXT NOT NULL, village TEXT NOT NULL, district TEXT,
 notes TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX farmers_phone_idx ON farmers(phone);
CREATE TABLE fields (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 farmer_id BIGINT NOT NULL REFERENCES farmers(id), name TEXT, village TEXT NOT NULL, crop TEXT,
 area_acres NUMERIC(12,3) NOT NULL CHECK (area_acres > 0), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE equipment (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 name TEXT NOT NULL, category TEXT NOT NULL, registration_number TEXT UNIQUE,
 status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','maintenance','retired')),
 billing_unit TEXT NOT NULL CHECK (billing_unit IN ('hour','acre','day')),
 rate_paise BIGINT NOT NULL CHECK (rate_paise >= 0), service_due_hours NUMERIC(12,2),
 engine_hours NUMERIC(12,2) NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE operators (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name TEXT NOT NULL,
 phone TEXT, active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE bookings (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 farmer_id BIGINT NOT NULL REFERENCES farmers(id), field_id BIGINT REFERENCES fields(id),
 equipment_id BIGINT NOT NULL REFERENCES equipment(id), operator_id BIGINT REFERENCES operators(id),
 start_at TIMESTAMPTZ NOT NULL, end_at TIMESTAMPTZ NOT NULL,
 period TSTZRANGE GENERATED ALWAYS AS (tstzrange(start_at,end_at,'[)')) STORED,
 status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','confirmed','in_progress','completed','cancelled')),
 group_name TEXT, priority INTEGER NOT NULL DEFAULT 0, notes TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), CHECK (end_at > start_at)
);
ALTER TABLE bookings ADD CONSTRAINT no_equipment_overlap EXCLUDE USING gist (equipment_id WITH =, period WITH &&) WHERE (status IN ('confirmed','in_progress'));
ALTER TABLE bookings ADD CONSTRAINT no_operator_overlap EXCLUDE USING gist (operator_id WITH =, period WITH &&) WHERE (status IN ('confirmed','in_progress') AND operator_id IS NOT NULL);
CREATE INDEX bookings_farmer_idx ON bookings(farmer_id);
CREATE INDEX bookings_dates_idx ON bookings(start_at,end_at);
CREATE TABLE jobs (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, booking_id BIGINT NOT NULL UNIQUE REFERENCES bookings(id),
 start_meter NUMERIC(12,2) NOT NULL CHECK (start_meter >= 0),
 end_meter NUMERIC(12,2) NOT NULL CHECK (end_meter >= start_meter),
 area_acres NUMERIC(12,3) CHECK (area_acres >= 0),
 downtime_hours NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (downtime_hours >= 0),
 farmer_confirmed BOOLEAN NOT NULL DEFAULT FALSE, photo_url TEXT, notes TEXT,
 completed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE fuel_logs (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 equipment_id BIGINT NOT NULL REFERENCES equipment(id), job_id BIGINT REFERENCES jobs(id),
 litres NUMERIC(12,3) NOT NULL CHECK (litres > 0),
 cost_paise BIGINT NOT NULL CHECK (cost_paise >= 0), filled_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE tools (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name TEXT NOT NULL, description TEXT,
 available BOOLEAN NOT NULL DEFAULT TRUE, rate_paise BIGINT NOT NULL DEFAULT 30000 CHECK (rate_paise >= 0)
);
CREATE TABLE tool_rentals (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 tool_id BIGINT NOT NULL REFERENCES tools(id), farmer_id BIGINT NOT NULL REFERENCES farmers(id),
 checkout_at TIMESTAMPTZ NOT NULL DEFAULT now(), due_at TIMESTAMPTZ NOT NULL, returned_at TIMESTAMPTZ,
 condition_out TEXT, condition_in TEXT,
 deposit_paise BIGINT NOT NULL DEFAULT 100000 CHECK (deposit_paise >= 0),
 late_fee_paise BIGINT NOT NULL DEFAULT 0 CHECK (late_fee_paise >= 0),
 damage_fee_paise BIGINT NOT NULL DEFAULT 0 CHECK (damage_fee_paise >= 0),
 refund_paise BIGINT CHECK (refund_paise >= 0),
 CHECK (returned_at IS NULL OR returned_at >= checkout_at)
);
CREATE UNIQUE INDEX one_active_tool_rental ON tool_rentals(tool_id) WHERE returned_at IS NULL;
CREATE TABLE maintenance (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, equipment_id BIGINT NOT NULL REFERENCES equipment(id),
 kind TEXT NOT NULL CHECK (kind IN ('service','breakdown','repair')),
 notes TEXT, mechanic TEXT, cost_paise BIGINT NOT NULL DEFAULT 0 CHECK (cost_paise >= 0),
 at_engine_hours NUMERIC(12,2), recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE spare_parts (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name TEXT NOT NULL UNIQUE,
 quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
 reorder_level INTEGER NOT NULL DEFAULT 0 CHECK (reorder_level >= 0)
);
CREATE TABLE invoices (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, booking_id BIGINT NOT NULL UNIQUE REFERENCES bookings(id),
 quantity_thousandths BIGINT NOT NULL CHECK (quantity_thousandths > 0),
 rate_paise BIGINT NOT NULL CHECK (rate_paise >= 0),
 discount_paise BIGINT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
 total_paise BIGINT NOT NULL CHECK (total_paise >= 0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE payments (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, invoice_id BIGINT NOT NULL REFERENCES invoices(id),
 amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
 method TEXT NOT NULL CHECK (method IN ('cash','upi','credit_adjustment')),
 reference TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX payments_invoice_idx ON payments(invoice_id);
CREATE VIEW invoice_balances AS
 SELECT i.id,i.booking_id,i.total_paise,
 COALESCE(SUM(p.amount_paise),0)::BIGINT AS paid_paise,
 (i.total_paise-COALESCE(SUM(p.amount_paise),0))::BIGINT AS outstanding_paise
 FROM invoices i LEFT JOIN payments p ON p.invoice_id=i.id GROUP BY i.id;
