-- Agri Equipment Rental Management System - Initial PostgreSQL Migration
-- Includes btree_gist exclusion constraints to prevent double-booking at the database level

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- ============================================================
-- ENUMS
-- ============================================================

CREATE TYPE "RoleName" AS ENUM ('ADMIN', 'MANAGER', 'OPERATOR', 'ACCOUNTANT');
CREATE TYPE "Language" AS ENUM ('HI', 'EN', 'MR', 'GU');
CREATE TYPE "FarmerStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'BLOCKED');
CREATE TYPE "CropType" AS ENUM ('SOYBEAN', 'WHEAT', 'OTHERS');
CREATE TYPE "AreaUnit" AS ENUM ('ACRE', 'BIGHA');
CREATE TYPE "EquipmentStatus" AS ENUM ('AVAILABLE', 'RESERVED', 'IN_USE', 'UNDER_MAINTENANCE', 'OUT_OF_SERVICE');
CREATE TYPE "EquipmentCondition" AS ENUM ('EXCELLENT', 'GOOD', 'FAIR', 'POOR', 'DAMAGED');
CREATE TYPE "BillingUnit" AS ENUM ('HOUR', 'ACRE', 'DAY');
CREATE TYPE "EmploymentStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'INACTIVE', 'TERMINATED');
CREATE TYPE "WageType" AS ENUM ('MONTHLY_SALARY', 'HOURLY', 'DAILY');
CREATE TYPE "BookingStatus" AS ENUM ('PENDING', 'CONFIRMED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
CREATE TYPE "AllocationStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED');
CREATE TYPE "JobStatus" AS ENUM ('ASSIGNED', 'IN_PROGRESS', 'SUBMITTED', 'CONFIRMED', 'DISPUTED', 'COMPLETED', 'CANCELLED');
CREATE TYPE "ConfirmationStatus" AS ENUM ('APPROVED', 'DISPUTED');
CREATE TYPE "ToolRentalStatus" AS ENUM ('CHECKED_OUT', 'RETURNED', 'OVERDUE', 'CANCELLED');
CREATE TYPE "InvoiceSourceType" AS ENUM ('JOB', 'TOOL_RENTAL', 'MANUAL');
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED');
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'UPI', 'BANK_TRANSFER', 'DEFERRED', 'ADJUSTMENT');
CREATE TYPE "PaymentStatus" AS ENUM ('COMPLETED', 'REVERSED', 'PENDING');
CREATE TYPE "LedgerEntryType" AS ENUM ('INVOICE_DEBIT', 'PAYMENT_CREDIT', 'REVERSAL_DEBIT', 'ADJUSTMENT_CREDIT', 'ADJUSTMENT_DEBIT', 'DEPOSIT_COLLECTED', 'DEPOSIT_REFUNDED', 'DEPOSIT_FORFEITED');
CREATE TYPE "MaintenanceType" AS ENUM ('PREVENTIVE', 'BREAKDOWN', 'REPAIR', 'INSPECTION');
CREATE TYPE "MaintenanceStatus" AS ENUM ('REPORTED', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
CREATE TYPE "OperatorPaymentStatus" AS ENUM ('PENDING', 'PAID', 'CANCELLED');
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'SMS', 'WHATSAPP');
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'READ');
CREATE TYPE "NotificationType" AS ENUM ('BOOKING_CONFIRMED', 'BOOKING_RESCHEDULED', 'UPCOMING_JOB', 'JOB_COMPLETED', 'PAYMENT_DUE', 'PAYMENT_OVERDUE', 'TOOL_RETURN_DUE', 'TOOL_OVERDUE', 'MAINTENANCE_DUE', 'MACHINE_BREAKDOWN', 'SPARE_PART_LOW_STOCK', 'GENERAL');
CREATE TYPE "SubsidyStatus" AS ENUM ('DRAFT', 'APPLIED', 'UNDER_VERIFICATION', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'REJECTED');
CREATE TYPE "SeasonType" AS ENUM ('KHARIF', 'RABI', 'ZAID');

-- ============================================================
-- 1 & 2. ROLES & USERS
-- ============================================================

CREATE TABLE "roles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" "RoleName" NOT NULL,
    "description" TEXT,
    "permissions" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "role_id" UUID NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "username" VARCHAR(80) NOT NULL,
    "email" VARCHAR(150),
    "mobile_number" VARCHAR(20) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "language" "Language" NOT NULL DEFAULT 'HI',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "users_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "users_mobile_number_key" ON "users"("mobile_number");
CREATE INDEX "users_role_id_idx" ON "users"("role_id");
CREATE INDEX "users_is_active_idx" ON "users"("is_active");

CREATE TABLE "revoked_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "jti" VARCHAR(128) NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "revoked_tokens_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "revoked_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "revoked_tokens_jti_key" ON "revoked_tokens"("jti");
CREATE INDEX "revoked_tokens_expires_at_idx" ON "revoked_tokens"("expires_at");

-- ============================================================
-- SETTINGS & SEQUENCES
-- ============================================================

CREATE TABLE "system_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" VARCHAR(100) NOT NULL,
    "value" TEXT NOT NULL,
    "value_type" VARCHAR(30) NOT NULL DEFAULT 'STRING',
    "category" VARCHAR(50) NOT NULL DEFAULT 'GENERAL',
    "description" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "system_settings_key_key" ON "system_settings"("key");

CREATE TABLE "document_sequences" (
    "prefix" VARCHAR(20) NOT NULL,
    "year" INTEGER NOT NULL,
    "last_value" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "document_sequences_pkey" PRIMARY KEY ("prefix")
);

-- ============================================================
-- 3, 4, 5 & 6. VILLAGES, FARMER GROUPS, FARMERS & FIELDS
-- ============================================================

CREATE TABLE "villages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(120) NOT NULL,
    "district" VARCHAR(120) NOT NULL,
    "state" VARCHAR(100) NOT NULL DEFAULT 'Madhya Pradesh',
    "pin_code" VARCHAR(10),
    "bigha_to_acre_factor" DECIMAL(8,5) NOT NULL,
    "default_travel_mins" INTEGER NOT NULL DEFAULT 20,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "villages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "villages_bigha_factor_positive_chk" CHECK ("bigha_to_acre_factor" > 0),
    CONSTRAINT "villages_default_travel_nonneg_chk" CHECK ("default_travel_mins" >= 0)
);
CREATE UNIQUE INDEX "villages_name_district_state_key" ON "villages"("name", "district", "state");
CREATE INDEX "villages_district_idx" ON "villages"("district");

CREATE TABLE "village_travel_times" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "from_village_id" UUID NOT NULL,
    "to_village_id" UUID NOT NULL,
    "estimated_minutes" INTEGER NOT NULL,
    "distance_km" DECIMAL(6,2),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "village_travel_times_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "village_travel_times_from_fkey" FOREIGN KEY ("from_village_id") REFERENCES "villages"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "village_travel_times_to_fkey" FOREIGN KEY ("to_village_id") REFERENCES "villages"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "village_travel_times_mins_chk" CHECK ("estimated_minutes" >= 0)
);
CREATE UNIQUE INDEX "village_travel_times_from_to_key" ON "village_travel_times"("from_village_id", "to_village_id");

CREATE TABLE "farmer_groups" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "contact_person" VARCHAR(120),
    "contact_mobile" VARCHAR(20),
    "priority_weight" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "farmer_groups_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "farmer_groups_code_key" ON "farmer_groups"("code");
CREATE UNIQUE INDEX "farmer_groups_name_key" ON "farmer_groups"("name");

CREATE TABLE "farmers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "farmer_code" VARCHAR(40) NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "mobile_number" VARCHAR(20) NOT NULL,
    "village_id" UUID NOT NULL,
    "address" TEXT,
    "farmer_group_id" UUID,
    "preferred_language" "Language" NOT NULL DEFAULT 'HI',
    "registration_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "FarmerStatus" NOT NULL DEFAULT 'ACTIVE',
    "outstanding_balance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "farmers_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "farmers_village_id_fkey" FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "farmers_farmer_group_id_fkey" FOREIGN KEY ("farmer_group_id") REFERENCES "farmer_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "farmers_farmer_code_key" ON "farmers"("farmer_code");
CREATE UNIQUE INDEX "farmers_mobile_number_key" ON "farmers"("mobile_number");
CREATE INDEX "farmers_village_id_idx" ON "farmers"("village_id");
CREATE INDEX "farmers_farmer_group_id_idx" ON "farmers"("farmer_group_id");
CREATE INDEX "farmers_status_idx" ON "farmers"("status");
CREATE INDEX "farmers_full_name_idx" ON "farmers"("full_name");

CREATE TABLE "fields" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "field_code" VARCHAR(40) NOT NULL,
    "farmer_id" UUID NOT NULL,
    "village_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "area_acres" DECIMAL(10,4) NOT NULL,
    "original_input_value" DECIMAL(10,4) NOT NULL,
    "original_input_unit" "AreaUnit" NOT NULL,
    "conversion_factor_used" DECIMAL(8,5),
    "crop_type" "CropType" NOT NULL DEFAULT 'OTHERS',
    "location_notes" TEXT,
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fields_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fields_farmer_id_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "fields_village_id_fkey" FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fields_area_acres_positive_chk" CHECK ("area_acres" > 0),
    CONSTRAINT "fields_original_input_positive_chk" CHECK ("original_input_value" > 0)
);
CREATE UNIQUE INDEX "fields_field_code_key" ON "fields"("field_code");
CREATE INDEX "fields_farmer_id_idx" ON "fields"("farmer_id");
CREATE INDEX "fields_village_id_idx" ON "fields"("village_id");
CREATE INDEX "fields_crop_type_idx" ON "fields"("crop_type");

-- ============================================================
-- 7, 8 & 30. EQUIPMENT, CATEGORIES, SERVICES & RATE CARDS
-- ============================================================

CREATE TABLE "equipment_categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "is_small_tool" BOOLEAN NOT NULL DEFAULT false,
    "requires_hour_meter" BOOLEAN NOT NULL DEFAULT true,
    "default_service_interval_hrs" DECIMAL(10,2),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "equipment_categories_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "equipment_categories_code_key" ON "equipment_categories"("code");
CREATE UNIQUE INDEX "equipment_categories_name_key" ON "equipment_categories"("name");

CREATE TABLE "rental_services" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "equipment_category_id" UUID NOT NULL,
    "billing_unit" "BillingUnit" NOT NULL,
    "tax_applicable" BOOLEAN NOT NULL DEFAULT false,
    "tax_rate_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "rental_services_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "rental_services_category_fkey" FOREIGN KEY ("equipment_category_id") REFERENCES "equipment_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "rental_services_tax_pct_chk" CHECK ("tax_rate_percent" >= 0 AND "tax_rate_percent" <= 100)
);
CREATE UNIQUE INDEX "rental_services_code_key" ON "rental_services"("code");
CREATE UNIQUE INDEX "rental_services_name_key" ON "rental_services"("name");

CREATE TABLE "rate_cards" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "rental_service_id" UUID NOT NULL,
    "farmer_group_id" UUID,
    "billing_unit" "BillingUnit" NOT NULL,
    "rate_amount" DECIMAL(12,2) NOT NULL,
    "deposit_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "effective_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effective_to" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "rate_cards_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "rate_cards_service_fkey" FOREIGN KEY ("rental_service_id") REFERENCES "rental_services"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "rate_cards_group_fkey" FOREIGN KEY ("farmer_group_id") REFERENCES "farmer_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "rate_cards_amount_nonneg_chk" CHECK ("rate_amount" >= 0),
    CONSTRAINT "rate_cards_deposit_nonneg_chk" CHECK ("deposit_amount" >= 0)
);
CREATE INDEX "rate_cards_lookup_idx" ON "rate_cards"("rental_service_id", "farmer_group_id", "is_active");

CREATE TABLE "equipment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "equipment_code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "category_id" UUID NOT NULL,
    "registration_number" VARCHAR(80),
    "serial_number" VARCHAR(80),
    "brand" VARCHAR(80),
    "model_name" VARCHAR(80),
    "purchase_date" TIMESTAMP(3),
    "purchase_cost" DECIMAL(14,2),
    "condition" "EquipmentCondition" NOT NULL DEFAULT 'GOOD',
    "status" "EquipmentStatus" NOT NULL DEFAULT 'AVAILABLE',
    "current_location" VARCHAR(150),
    "current_village_id" UUID,
    "hour_meter_reading" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "service_interval_hrs" DECIMAL(10,2),
    "last_service_date" TIMESTAMP(3),
    "last_service_hours" DECIMAL(10,2),
    "next_service_due_hours" DECIMAL(10,2),
    "default_deposit_amt" DECIMAL(12,2),
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "equipment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "equipment_category_fkey" FOREIGN KEY ("category_id") REFERENCES "equipment_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "equipment_village_fkey" FOREIGN KEY ("current_village_id") REFERENCES "villages"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "equipment_hour_meter_nonneg_chk" CHECK ("hour_meter_reading" >= 0),
    CONSTRAINT "equipment_purchase_cost_nonneg_chk" CHECK ("purchase_cost" IS NULL OR "purchase_cost" >= 0)
);
CREATE UNIQUE INDEX "equipment_equipment_code_key" ON "equipment"("equipment_code");
CREATE UNIQUE INDEX "equipment_registration_number_key" ON "equipment"("registration_number");
CREATE UNIQUE INDEX "equipment_serial_number_key" ON "equipment"("serial_number");
CREATE INDEX "equipment_category_id_idx" ON "equipment"("category_id");
CREATE INDEX "equipment_status_idx" ON "equipment"("status");
CREATE INDEX "equipment_current_village_id_idx" ON "equipment"("current_village_id");

-- ============================================================
-- 9, 25 & 26. OPERATORS, WORK LOGS & PAYMENTS
-- ============================================================

CREATE TABLE "operators" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "operator_code" VARCHAR(40) NOT NULL,
    "user_id" UUID,
    "full_name" VARCHAR(150) NOT NULL,
    "mobile_number" VARCHAR(20) NOT NULL,
    "address" TEXT,
    "license_number" VARCHAR(60),
    "employment_status" "EmploymentStatus" NOT NULL DEFAULT 'ACTIVE',
    "wage_type" "WageType" NOT NULL DEFAULT 'MONTHLY_SALARY',
    "base_salary" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "hourly_wage" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "daily_wage" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "default_equipment_id" UUID,
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "joining_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "operators_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "operators_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "operators_default_equipment_fkey" FOREIGN KEY ("default_equipment_id") REFERENCES "equipment"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "operators_wages_nonneg_chk" CHECK ("base_salary" >= 0 AND "hourly_wage" >= 0 AND "daily_wage" >= 0)
);
CREATE UNIQUE INDEX "operators_operator_code_key" ON "operators"("operator_code");
CREATE UNIQUE INDEX "operators_user_id_key" ON "operators"("user_id");
CREATE UNIQUE INDEX "operators_mobile_number_key" ON "operators"("mobile_number");
CREATE INDEX "operators_employment_status_idx" ON "operators"("employment_status");
CREATE INDEX "operators_is_available_idx" ON "operators"("is_available");

CREATE TABLE "operator_payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "payment_code" VARCHAR(40) NOT NULL,
    "operator_id" UUID NOT NULL,
    "period_start" TIMESTAMP(3) NOT NULL,
    "period_end" TIMESTAMP(3) NOT NULL,
    "total_hours" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "base_amount" DECIMAL(12,2) NOT NULL,
    "bonus_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "deduction_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "net_amount" DECIMAL(12,2) NOT NULL,
    "payment_method" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "transaction_ref" VARCHAR(120),
    "status" "OperatorPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "paid_at" TIMESTAMP(3),
    "processed_by_id" UUID,
    "remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "operator_payments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "operator_payments_operator_fkey" FOREIGN KEY ("operator_id") REFERENCES "operators"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "operator_payments_processed_by_fkey" FOREIGN KEY ("processed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "operator_payments_period_chk" CHECK ("period_end" >= "period_start")
);
CREATE UNIQUE INDEX "operator_payments_payment_code_key" ON "operator_payments"("payment_code");
CREATE INDEX "operator_payments_operator_status_idx" ON "operator_payments"("operator_id", "status");

-- ============================================================
-- 10 & 11. BOOKINGS & ALLOCATIONS (WITH DB-LEVEL OVERLAP PREVENTION)
-- ============================================================

CREATE TABLE "bookings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_code" VARCHAR(40) NOT NULL,
    "farmer_id" UUID NOT NULL,
    "field_id" UUID NOT NULL,
    "village_id" UUID NOT NULL,
    "rental_service_id" UUID NOT NULL,
    "requested_equipment_id" UUID,
    "preferred_operator_id" UUID,
    "required_date" DATE NOT NULL,
    "preferred_start_time" TIMESTAMP(3) NOT NULL,
    "estimated_duration_mins" INTEGER NOT NULL DEFAULT 120,
    "preferred_end_time" TIMESTAMP(3) NOT NULL,
    "field_area_acres" DECIMAL(10,4) NOT NULL,
    "crop_type" "CropType" NOT NULL,
    "season" "SeasonType" NOT NULL DEFAULT 'KHARIF',
    "billing_unit" "BillingUnit" NOT NULL,
    "agreed_rate" DECIMAL(12,2) NOT NULL,
    "rate_source" VARCHAR(40) NOT NULL DEFAULT 'DEFAULT_RATE_CARD',
    "status" "BookingStatus" NOT NULL DEFAULT 'PENDING',
    "priority_score" DECIMAL(6,2) NOT NULL DEFAULT 50,
    "is_priority_overridden" BOOLEAN NOT NULL DEFAULT false,
    "priority_override_reason" TEXT,
    "priority_override_by_id" UUID,
    "special_instructions" TEXT,
    "cancellation_reason" TEXT,
    "cancelled_at" TIMESTAMP(3),
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "bookings_farmer_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "bookings_field_fkey" FOREIGN KEY ("field_id") REFERENCES "fields"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "bookings_village_fkey" FOREIGN KEY ("village_id") REFERENCES "villages"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "bookings_service_fkey" FOREIGN KEY ("rental_service_id") REFERENCES "rental_services"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "bookings_req_equip_fkey" FOREIGN KEY ("requested_equipment_id") REFERENCES "equipment"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bookings_pref_op_fkey" FOREIGN KEY ("preferred_operator_id") REFERENCES "operators"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bookings_override_by_fkey" FOREIGN KEY ("priority_override_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bookings_created_by_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bookings_time_window_chk" CHECK ("preferred_end_time" > "preferred_start_time"),
    CONSTRAINT "bookings_rate_nonneg_chk" CHECK ("agreed_rate" >= 0),
    CONSTRAINT "bookings_area_positive_chk" CHECK ("field_area_acres" > 0)
);
CREATE UNIQUE INDEX "bookings_booking_code_key" ON "bookings"("booking_code");
CREATE INDEX "bookings_farmer_id_idx" ON "bookings"("farmer_id");
CREATE INDEX "bookings_village_id_idx" ON "bookings"("village_id");
CREATE INDEX "bookings_required_date_idx" ON "bookings"("required_date");
CREATE INDEX "bookings_status_idx" ON "bookings"("status");
CREATE INDEX "bookings_priority_score_idx" ON "bookings"("priority_score");

CREATE TABLE "booking_allocations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,
    "operator_id" UUID NOT NULL,
    "scheduled_start" TIMESTAMP(3) NOT NULL,
    "scheduled_end" TIMESTAMP(3) NOT NULL,
    "travel_buffer_before_mins" INTEGER NOT NULL DEFAULT 0,
    "travel_buffer_after_mins" INTEGER NOT NULL DEFAULT 0,
    "blocked_start" TIMESTAMP(3) NOT NULL,
    "blocked_end" TIMESTAMP(3) NOT NULL,
    "status" "AllocationStatus" NOT NULL DEFAULT 'ACTIVE',
    "override_reason" TEXT,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "booking_allocations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "booking_allocations_booking_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "booking_allocations_equipment_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "booking_allocations_operator_fkey" FOREIGN KEY ("operator_id") REFERENCES "operators"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "booking_allocations_created_by_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "alloc_scheduled_window_chk" CHECK ("scheduled_end" > "scheduled_start"),
    CONSTRAINT "alloc_blocked_window_chk" CHECK ("blocked_end" > "blocked_start"),
    -- Database-level race-condition-proof overlap prevention for equipment
    CONSTRAINT "no_overlapping_equipment_allocations"
      EXCLUDE USING gist (
        "equipment_id" WITH =,
        tsrange("blocked_start", "blocked_end", '[)') WITH &&
      ) WHERE ("status" = 'ACTIVE'),
    -- Database-level race-condition-proof overlap prevention for operators
    CONSTRAINT "no_overlapping_operator_allocations"
      EXCLUDE USING gist (
        "operator_id" WITH =,
        tsrange("blocked_start", "blocked_end", '[)') WITH &&
      ) WHERE ("status" = 'ACTIVE')
);
CREATE INDEX "booking_allocations_equipment_blocked_idx" ON "booking_allocations"("equipment_id", "blocked_start", "blocked_end");
CREATE INDEX "booking_allocations_operator_blocked_idx" ON "booking_allocations"("operator_id", "blocked_start", "blocked_end");
CREATE INDEX "booking_allocations_booking_id_idx" ON "booking_allocations"("booking_id");
CREATE INDEX "booking_allocations_status_idx" ON "booking_allocations"("status");

-- ============================================================
-- 12, 13, 14 & 15. JOBS, MEASUREMENTS, PHOTOS & CONFIRMATIONS
-- ============================================================

CREATE TABLE "jobs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "job_code" VARCHAR(40) NOT NULL,
    "booking_id" UUID NOT NULL,
    "allocation_id" UUID,
    "equipment_id" UUID NOT NULL,
    "operator_id" UUID NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'ASSIGNED',
    "actual_start_time" TIMESTAMP(3),
    "actual_end_time" TIMESTAMP(3),
    "downtime_minutes" INTEGER NOT NULL DEFAULT 0,
    "downtime_reason" TEXT,
    "submitted_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "operator_remarks" TEXT,
    "ready_for_billing" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "jobs_booking_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "jobs_allocation_fkey" FOREIGN KEY ("allocation_id") REFERENCES "booking_allocations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "jobs_equipment_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "jobs_operator_fkey" FOREIGN KEY ("operator_id") REFERENCES "operators"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "jobs_downtime_nonneg_chk" CHECK ("downtime_minutes" >= 0)
);
CREATE UNIQUE INDEX "jobs_job_code_key" ON "jobs"("job_code");
CREATE UNIQUE INDEX "jobs_allocation_id_key" ON "jobs"("allocation_id");
CREATE INDEX "jobs_operator_status_idx" ON "jobs"("operator_id", "status");
CREATE INDEX "jobs_equipment_id_idx" ON "jobs"("equipment_id");
CREATE INDEX "jobs_booking_id_idx" ON "jobs"("booking_id");

CREATE TABLE "operator_work_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "operator_id" UUID NOT NULL,
    "job_id" UUID,
    "work_date" TIMESTAMP(3) NOT NULL,
    "hours_worked" DECIMAL(8,2) NOT NULL,
    "calculated_wage" DECIMAL(12,2) NOT NULL,
    "overtime_hours" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "remarks" TEXT,
    "is_settled" BOOLEAN NOT NULL DEFAULT false,
    "operator_payment_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "operator_work_logs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "operator_work_logs_operator_fkey" FOREIGN KEY ("operator_id") REFERENCES "operators"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "operator_work_logs_job_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "operator_work_logs_payment_fkey" FOREIGN KEY ("operator_payment_id") REFERENCES "operator_payments"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "operator_work_logs_hours_nonneg_chk" CHECK ("hours_worked" >= 0)
);
CREATE UNIQUE INDEX "operator_work_logs_job_id_key" ON "operator_work_logs"("job_id");
CREATE INDEX "operator_work_logs_operator_date_idx" ON "operator_work_logs"("operator_id", "work_date");
CREATE INDEX "operator_work_logs_is_settled_idx" ON "operator_work_logs"("is_settled");

CREATE TABLE "job_measurements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "job_id" UUID NOT NULL,
    "start_hour_meter" DECIMAL(10,2) NOT NULL,
    "end_hour_meter" DECIMAL(10,2),
    "total_operating_hours" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "billable_hours" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "completed_area_acres" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "billable_acres" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "original_area_input" DECIMAL(10,4),
    "original_area_unit" "AreaUnit",
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "job_measurements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "job_measurements_job_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "job_measurements_meter_chk" CHECK ("end_hour_meter" IS NULL OR "end_hour_meter" >= "start_hour_meter"),
    CONSTRAINT "job_measurements_area_nonneg_chk" CHECK ("completed_area_acres" >= 0)
);
CREATE UNIQUE INDEX "job_measurements_job_id_key" ON "job_measurements"("job_id");

CREATE TABLE "job_photos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "job_id" UUID NOT NULL,
    "file_path" TEXT NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "file_size" INTEGER NOT NULL,
    "caption" VARCHAR(255),
    "uploaded_by_id" UUID,
    "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "job_photos_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "job_photos_job_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "job_photos_uploaded_by_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "job_photos_job_id_idx" ON "job_photos"("job_id");

CREATE TABLE "farmer_confirmations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "job_id" UUID NOT NULL,
    "farmer_id" UUID NOT NULL,
    "status" "ConfirmationStatus" NOT NULL,
    "confirmed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dispute_reason" TEXT,
    "remarks" TEXT,
    "recorded_method" VARCHAR(40) NOT NULL DEFAULT 'IN_APP',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "farmer_confirmations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "farmer_confirmations_job_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "farmer_confirmations_farmer_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "farmer_confirmations_job_id_key" ON "farmer_confirmations"("job_id");
CREATE INDEX "farmer_confirmations_farmer_id_idx" ON "farmer_confirmations"("farmer_id");

-- ============================================================
-- 16. FUEL RECORDS
-- ============================================================

CREATE TABLE "fuel_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "fuel_code" VARCHAR(40) NOT NULL,
    "equipment_id" UUID NOT NULL,
    "job_id" UUID,
    "operator_id" UUID,
    "refill_date" TIMESTAMP(3) NOT NULL,
    "quantity_liters" DECIMAL(10,2) NOT NULL,
    "rate_per_liter" DECIMAL(10,2),
    "total_cost" DECIMAL(12,2) NOT NULL,
    "meter_reading" DECIMAL(10,2) NOT NULL,
    "supplier_name" VARCHAR(150),
    "receipt_photo_path" TEXT,
    "remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fuel_records_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fuel_records_equipment_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fuel_records_job_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "fuel_records_operator_fkey" FOREIGN KEY ("operator_id") REFERENCES "operators"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "fuel_records_qty_positive_chk" CHECK ("quantity_liters" > 0),
    CONSTRAINT "fuel_records_cost_nonneg_chk" CHECK ("total_cost" >= 0)
);
CREATE UNIQUE INDEX "fuel_records_fuel_code_key" ON "fuel_records"("fuel_code");
CREATE INDEX "fuel_records_equipment_date_idx" ON "fuel_records"("equipment_id", "refill_date");
CREATE INDEX "fuel_records_job_id_idx" ON "fuel_records"("job_id");

-- ============================================================
-- 17. TOOL RENTALS
-- ============================================================

CREATE TABLE "tool_rentals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "rental_code" VARCHAR(40) NOT NULL,
    "equipment_id" UUID NOT NULL,
    "farmer_id" UUID NOT NULL,
    "issue_date" TIMESTAMP(3) NOT NULL,
    "expected_return_date" TIMESTAMP(3) NOT NULL,
    "actual_return_date" TIMESTAMP(3),
    "daily_rate" DECIMAL(10,2) NOT NULL,
    "late_fee_per_day" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "deposit_amount" DECIMAL(12,2) NOT NULL,
    "checkout_condition" "EquipmentCondition" NOT NULL,
    "return_condition" "EquipmentCondition",
    "rental_days" INTEGER NOT NULL DEFAULT 1,
    "late_days" INTEGER NOT NULL DEFAULT 0,
    "base_rental_charge" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "late_fee_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "damage_charge" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_charges" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "deposit_deducted" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "refundable_balance" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "additional_due" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" "ToolRentalStatus" NOT NULL DEFAULT 'CHECKED_OUT',
    "checkout_remarks" TEXT,
    "return_remarks" TEXT,
    "issued_by_id" UUID,
    "returned_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tool_rentals_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tool_rentals_equipment_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "tool_rentals_farmer_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "tool_rentals_issued_by_fkey" FOREIGN KEY ("issued_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "tool_rentals_returned_by_fkey" FOREIGN KEY ("returned_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "tool_rentals_dates_chk" CHECK ("expected_return_date" >= "issue_date"),
    CONSTRAINT "tool_rentals_deposit_nonneg_chk" CHECK ("deposit_amount" >= 0)
);
CREATE UNIQUE INDEX "tool_rentals_rental_code_key" ON "tool_rentals"("rental_code");
CREATE INDEX "tool_rentals_equipment_status_idx" ON "tool_rentals"("equipment_id", "status");
CREATE INDEX "tool_rentals_farmer_id_idx" ON "tool_rentals"("farmer_id");
CREATE INDEX "tool_rentals_expected_return_status_idx" ON "tool_rentals"("expected_return_date", "status");

-- ============================================================
-- 18, 19, 20 & 21. INVOICES, ITEMS, PAYMENTS & LEDGER
-- ============================================================

CREATE TABLE "invoices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "invoice_number" VARCHAR(40) NOT NULL,
    "source_type" "InvoiceSourceType" NOT NULL,
    "farmer_id" UUID NOT NULL,
    "booking_id" UUID,
    "job_id" UUID,
    "tool_rental_id" UUID,
    "invoice_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "due_date" TIMESTAMP(3),
    "field_area_acres" DECIMAL(10,4),
    "total_operating_hours" DECIMAL(10,2),
    "applied_rate" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "billing_unit" "BillingUnit",
    "rental_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "additional_charges" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tax_applicable" BOOLEAN NOT NULL DEFAULT false,
    "tax_rate_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "tax_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "deposit_adjustment" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(14,2) NOT NULL,
    "amount_paid" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "outstanding_balance" DECIMAL(14,2) NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'ISSUED',
    "pdf_path" TEXT,
    "notes" TEXT,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "invoices_farmer_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "invoices_booking_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "invoices_job_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "invoices_tool_rental_fkey" FOREIGN KEY ("tool_rental_id") REFERENCES "tool_rentals"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "invoices_created_by_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "invoices_total_nonneg_chk" CHECK ("total_amount" >= 0),
    CONSTRAINT "invoices_paid_nonneg_chk" CHECK ("amount_paid" >= 0)
);
CREATE UNIQUE INDEX "invoices_invoice_number_key" ON "invoices"("invoice_number");
CREATE INDEX "invoices_farmer_status_idx" ON "invoices"("farmer_id", "status");
CREATE INDEX "invoices_invoice_date_idx" ON "invoices"("invoice_date");
CREATE INDEX "invoices_due_date_status_idx" ON "invoices"("due_date", "status");
CREATE INDEX "invoices_job_id_idx" ON "invoices"("job_id");
CREATE INDEX "invoices_tool_rental_id_idx" ON "invoices"("tool_rental_id");

CREATE TABLE "invoice_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "invoice_id" UUID NOT NULL,
    "description" VARCHAR(255) NOT NULL,
    "item_type" VARCHAR(40) NOT NULL DEFAULT 'RENTAL',
    "quantity" DECIMAL(10,4) NOT NULL,
    "unit" VARCHAR(30) NOT NULL,
    "unit_rate" DECIMAL(12,2) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "invoice_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "invoice_items_invoice_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "invoice_items_invoice_id_idx" ON "invoice_items"("invoice_id");

CREATE TABLE "payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "payment_code" VARCHAR(40) NOT NULL,
    "farmer_id" UUID NOT NULL,
    "invoice_id" UUID,
    "amount_paid" DECIMAL(14,2) NOT NULL,
    "payment_method" "PaymentMethod" NOT NULL,
    "transaction_ref" VARCHAR(120),
    "payment_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "PaymentStatus" NOT NULL DEFAULT 'COMPLETED',
    "recorded_by_id" UUID,
    "remarks" TEXT,
    "is_reversal" BOOLEAN NOT NULL DEFAULT false,
    "reverses_id" UUID,
    "reversed_at" TIMESTAMP(3),
    "reversed_by_id" UUID,
    "reversal_reason" TEXT,
    "receipt_pdf_path" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "payments_farmer_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payments_invoice_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "payments_recorded_by_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "payments_reversed_by_fkey" FOREIGN KEY ("reversed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "payments_reverses_fkey" FOREIGN KEY ("reverses_id") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "payments_amount_nonzero_chk" CHECK ("amount_paid" <> 0)
);
CREATE UNIQUE INDEX "payments_payment_code_key" ON "payments"("payment_code");
CREATE UNIQUE INDEX "payments_reverses_id_key" ON "payments"("reverses_id");
CREATE INDEX "payments_farmer_date_idx" ON "payments"("farmer_id", "payment_date");
CREATE INDEX "payments_invoice_id_idx" ON "payments"("invoice_id");
CREATE INDEX "payments_status_idx" ON "payments"("status");

CREATE TABLE "farmer_ledger" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "farmer_id" UUID NOT NULL,
    "entry_type" "LedgerEntryType" NOT NULL,
    "invoice_id" UUID,
    "payment_id" UUID,
    "debit_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "credit_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "balance_after" DECIMAL(14,2) NOT NULL,
    "description" TEXT NOT NULL,
    "entry_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "farmer_ledger_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "farmer_ledger_farmer_fkey" FOREIGN KEY ("farmer_id") REFERENCES "farmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "farmer_ledger_invoice_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "farmer_ledger_payment_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "farmer_ledger_created_by_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "farmer_ledger_farmer_date_idx" ON "farmer_ledger"("farmer_id", "entry_date");

-- ============================================================
-- 22, 23 & 24. MAINTENANCE, SPARE PARTS & USAGE
-- ============================================================

CREATE TABLE "maintenance_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "maintenance_code" VARCHAR(40) NOT NULL,
    "equipment_id" UUID NOT NULL,
    "maintenance_type" "MaintenanceType" NOT NULL DEFAULT 'BREAKDOWN',
    "problem_description" TEXT NOT NULL,
    "reported_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reported_by_id" UUID,
    "assigned_mechanic" VARCHAR(150),
    "mechanic_phone" VARCHAR(20),
    "status" "MaintenanceStatus" NOT NULL DEFAULT 'REPORTED',
    "meter_reading_at_report" DECIMAL(10,2),
    "labor_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "parts_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_repair_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "completion_date" TIMESTAMP(3),
    "next_service_due_hours" DECIMAL(10,2),
    "resolution_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "maintenance_records_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "maintenance_records_equipment_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_records_reported_by_fkey" FOREIGN KEY ("reported_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "maintenance_costs_nonneg_chk" CHECK ("labor_cost" >= 0 AND "parts_cost" >= 0 AND "total_repair_cost" >= 0)
);
CREATE UNIQUE INDEX "maintenance_records_maintenance_code_key" ON "maintenance_records"("maintenance_code");
CREATE INDEX "maintenance_records_equipment_status_idx" ON "maintenance_records"("equipment_id", "status");
CREATE INDEX "maintenance_records_reported_date_idx" ON "maintenance_records"("reported_date");

CREATE TABLE "spare_parts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "part_code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "category" VARCHAR(80),
    "unit" VARCHAR(20) NOT NULL DEFAULT 'PCS',
    "current_stock" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "min_stock_level" DECIMAL(12,2) NOT NULL DEFAULT 2,
    "unit_cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "supplier_name" VARCHAR(150),
    "storage_location" VARCHAR(100),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "spare_parts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "spare_parts_stock_nonneg_chk" CHECK ("current_stock" >= 0 AND "min_stock_level" >= 0)
);
CREATE UNIQUE INDEX "spare_parts_part_code_key" ON "spare_parts"("part_code");
CREATE INDEX "spare_parts_name_idx" ON "spare_parts"("name");

CREATE TABLE "spare_part_usage" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "maintenance_record_id" UUID NOT NULL,
    "spare_part_id" UUID NOT NULL,
    "quantity_used" DECIMAL(10,2) NOT NULL,
    "unit_cost" DECIMAL(12,2) NOT NULL,
    "total_cost" DECIMAL(12,2) NOT NULL,
    "used_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "remarks" TEXT,
    CONSTRAINT "spare_part_usage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "spare_part_usage_maint_fkey" FOREIGN KEY ("maintenance_record_id") REFERENCES "maintenance_records"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "spare_part_usage_part_fkey" FOREIGN KEY ("spare_part_id") REFERENCES "spare_parts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "spare_part_usage_qty_positive_chk" CHECK ("quantity_used" > 0)
);
CREATE INDEX "spare_part_usage_maint_idx" ON "spare_part_usage"("maintenance_record_id");
CREATE INDEX "spare_part_usage_part_idx" ON "spare_part_usage"("spare_part_id");

-- ============================================================
-- 27. NOTIFICATIONS
-- ============================================================

CREATE TABLE "notifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "type" "NotificationType" NOT NULL,
    "channel" "NotificationChannel" NOT NULL DEFAULT 'IN_APP',
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "recipient_user_id" UUID,
    "recipient_farmer_id" UUID,
    "recipient_phone" VARCHAR(20),
    "title" VARCHAR(200) NOT NULL,
    "message" TEXT NOT NULL,
    "language" "Language" NOT NULL DEFAULT 'HI',
    "entity_type" VARCHAR(60),
    "entity_id" VARCHAR(80),
    "provider_ref" VARCHAR(120),
    "error_message" TEXT,
    "sent_at" TIMESTAMP(3),
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "notifications_user_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "notifications_farmer_fkey" FOREIGN KEY ("recipient_farmer_id") REFERENCES "farmers"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "notifications_user_status_idx" ON "notifications"("recipient_user_id", "status");
CREATE INDEX "notifications_farmer_id_idx" ON "notifications"("recipient_farmer_id");
CREATE INDEX "notifications_type_created_idx" ON "notifications"("type", "created_at");

-- ============================================================
-- 28. SUBSIDY CLAIMS
-- ============================================================

CREATE TABLE "subsidy_claims" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "claim_code" VARCHAR(40) NOT NULL,
    "equipment_id" UUID NOT NULL,
    "scheme_name" VARCHAR(200) NOT NULL,
    "eligibility_basis" TEXT NOT NULL,
    "purchase_cost" DECIMAL(14,2) NOT NULL,
    "subsidy_percent" DECIMAL(5,2) NOT NULL DEFAULT 40,
    "claim_amount" DECIMAL(14,2) NOT NULL,
    "amount_received" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "pending_amount" DECIMAL(14,2) NOT NULL,
    "application_ref" VARCHAR(120),
    "application_date" TIMESTAMP(3),
    "approval_date" TIMESTAMP(3),
    "status" "SubsidyStatus" NOT NULL DEFAULT 'DRAFT',
    "remarks" TEXT,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "subsidy_claims_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subsidy_claims_equipment_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "subsidy_claims_created_by_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "subsidy_percent_chk" CHECK ("subsidy_percent" > 0 AND "subsidy_percent" <= 100),
    CONSTRAINT "subsidy_received_chk" CHECK ("amount_received" >= 0 AND "amount_received" <= "claim_amount")
);
CREATE UNIQUE INDEX "subsidy_claims_claim_code_key" ON "subsidy_claims"("claim_code");
CREATE INDEX "subsidy_claims_equipment_id_idx" ON "subsidy_claims"("equipment_id");
CREATE INDEX "subsidy_claims_status_idx" ON "subsidy_claims"("status");

-- ============================================================
-- 29. AUDIT LOGS
-- ============================================================

CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID,
    "action" VARCHAR(80) NOT NULL,
    "entity_type" VARCHAR(80) NOT NULL,
    "entity_id" VARCHAR(80),
    "old_values" JSONB,
    "new_values" JSONB,
    "ip_address" VARCHAR(60),
    "user_agent" TEXT,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "audit_logs_user_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "audit_logs_entity_idx" ON "audit_logs"("entity_type", "entity_id");
CREATE INDEX "audit_logs_user_created_idx" ON "audit_logs"("user_id", "created_at");
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");
