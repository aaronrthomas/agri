# Agri Equipment Rental Management System – Backend

Production-oriented REST API backend built with **Node.js, Express.js, TypeScript, `pg` (`node-postgres`), and locally hosted PostgreSQL**. Designed for offline-capable, local-office-network deployment with zero cloud database dependencies.

---

## 1. System Architecture

```mermaid
flowchart LR
  AdminPortal["Admin Portal / Operator App (LAN)"] -->|HTTPS/HTTP + JWT| ExpressAPI["Express.js REST API"]
  ExpressAPI --> Middleware["Helmet · CORS · Rate Limit · Zod · Auth/RBAC"]
  Middleware --> Routes["18 Modular API Routes"]
  Routes --> Services["Business Logic Services"]
  Services --> PG["pg Pool + Parameterized SQL + Transactions + Row Locks"]
  PG --> LocalPG[("Local PostgreSQL 16 (btree_gist EXCLUDE)")]
  Services --> LocalFS[("Local Filesystem (/uploads)")]
  Services --> PDF["PDFKit Invoice & Receipt Generator"]
  Services --> Notify["Notification Engine (In-App + SMS/WA Hooks)"]
  Cron["Alert Scanner (node-cron)"] --> Services
  Backup["pg_dump / pg_restore Scripts"] --> LocalPG
```

---

## 2. Database ER Diagram (Core Entities)

```mermaid
erDiagram
  roles ||--o{ users : assigns
  users ||--o| operators : links
  villages ||--o{ farmers : locates
  farmer_groups ||--o{ farmers : groups
  farmers ||--o{ fields : owns
  villages ||--o{ fields : converts_bigha
  equipment_categories ||--o{ equipment : classifies
  equipment_categories ||--o{ rental_services : maps
  rental_services ||--o{ rate_cards : prices
  farmer_groups ||--o{ rate_cards : negotiates
  farmers ||--o{ bookings : requests
  fields ||--o{ bookings : targets
  rental_services ||--o{ bookings : books
  bookings ||--o{ booking_allocations : schedules
  equipment ||--o{ booking_allocations : allocated
  operators ||--o{ booking_allocations : assigned
  booking_allocations ||--o| jobs : creates
  jobs ||--o| job_measurements : measures
  jobs ||--o{ job_photos : documents
  jobs ||--o| farmer_confirmations : confirms
  jobs ||--o{ fuel_records : consumes
  equipment ||--o{ tool_rentals : checks_out
  farmers ||--o{ tool_rentals : borrows
  jobs ||--o{ invoices : bills
  tool_rentals ||--o{ invoices : settles
  invoices ||--o{ invoice_items : details
  invoices ||--o{ payments : collects
  farmers ||--o{ farmer_ledger : tracks
  equipment ||--o{ maintenance_records : repairs
  maintenance_records ||--o{ spare_part_usage : consumes
  spare_parts ||--o{ spare_part_usage : deducts
  equipment ||--o{ subsidy_claims : tracks_40pct
```

All **30 requested tables** plus `system_settings`, `document_sequences`, `village_travel_times`, `rental_services`, and `revoked_tokens` are defined in [`database/migrations/001_init.sql`](./database/migrations/001_init.sql).

### Database-Level Race-Condition Prevention
- `booking_allocations` uses PostgreSQL `btree_gist` with `EXCLUDE USING gist` constraints (`no_overlapping_equipment_allocations` and `no_overlapping_operator_allocations`) scoped to `WHERE (status = 'ACTIVE')` over `tsrange(blocked_start, blocked_end, '[)')`.
- `schedulingService.allocateBooking()` also acquires `SELECT ... FOR UPDATE` row locks on both `equipment` and `operators` inside a PostgreSQL transaction and applies inter-village travel time buffers before and after each booking.

---

## 3. Folder Structure

```text
src/
  config/         # Env validation (Zod), pg Pool (db.ts), logger, OpenAPI spec
  middleware/     # JWT auth + revocation + RBAC, Zod validation, Multer uploads, rate limit, errors
  routes/         # 18 modular Express routers (/api/auth ... /api/subsidies)
  services/       # Domain business logic (scheduling, billing, ledger, maintenance, analytics, etc.)
  validators/     # Zod schemas for all requests
  utils/          # Area conversion, document code generator, PDFKit, date ranges, error classes
  types/          # Shared TypeScript types & Express augmentations
  jobs/           # node-cron periodic alert scanner
  app.ts          # Express app composition & Swagger UI
  server.ts       # HTTP server & graceful shutdown
database/
  migrations/001_init.sql
  migrate.ts
  seed.ts
scripts/
  backup.sh
  restore.sh
tests/
  businessLogic.test.ts
  apiSecurity.test.ts
```

---

## 4. Local PostgreSQL Setup (No Cloud Database)

### Option A: Native macOS / Linux PostgreSQL
1. Install PostgreSQL 16 locally:
   - **macOS:** `brew install postgresql@16 && brew services start postgresql@16`
   - **Ubuntu/Debian:** `sudo apt install postgresql postgresql-contrib && sudo systemctl enable --now postgresql`
2. Create local database & user:
   ```sql
   CREATE USER agri_admin WITH PASSWORD 'change_me_strong_password';
   CREATE DATABASE agri_rental_db OWNER agri_admin;
   \c agri_rental_db
   CREATE EXTENSION IF NOT EXISTS "pgcrypto";
   CREATE EXTENSION IF NOT EXISTS "btree_gist";
   ```

### Option B: Local Docker Compose (Runs Locally on Office Server)
```bash
docker compose up -d
```

---

## 5. Installation, Migrations & Running

```bash
# 1. Configure environment
cp .env.example .env
# Edit .env with strong JWT_ACCESS_SECRET and local DATABASE_URL

# 2. Install dependencies
npm install

# 3. Apply SQL migrations & seed initial data (or run both via npm run db:setup)
npm run db:migrate
npm run db:seed

# 5. Start development server (binds 0.0.0.0:4000 for local network access)
npm run dev

# Or build and run production bundle
npm run build
npm start
```

> **Initial Seeded Accounts** (password: `Agri@12345` unless `SEED_DEFAULT_PASSWORD` is set):
> - `admin` (ADMIN)
> - `manager` (MANAGER)
> - `operator1` (OPERATOR)
> - `accountant` (ACCOUNTANT)
> - `vikram` (MANAGER) and `pooja` (ACCOUNTANT), added with the demo data
>
> The seed also loads demo data: 100 farmers with six months of bookings, jobs, invoices and payments.
> It is skipped if the database already has its own farmers or bookings. Set `SEED_DEMO_DATA=false` to leave it out.
>
> **Rotate these passwords immediately after first login.**

### Local Network (LAN) Access
The server listens on `HOST=0.0.0.0` (configurable). Authorized staff on the same office Wi-Fi/LAN can access the API at `http://<server-local-ip>:4000` (remember to add your admin portal's LAN origin to `CORS_ORIGINS` in `.env` and allow TCP port `4000` in the local firewall only). Keep PostgreSQL port `5432` bound to `127.0.0.1` so only the backend accesses the DB directly.

---

## 6. Database Backup & Restoration

```bash
# Create compressed PostgreSQL custom dump + local /uploads archive
npm run backup

# Restore a backup
npm run restore -- backups/agri_rental_db_YYYYMMDD_HHMMSS.dump backups/uploads_YYYYMMDD_HHMMSS.tar.gz
```

Schedule daily automatic backups via OS cron on the office server:
```cron
0 2 * * * cd /path/to/backend && /usr/bin/env bash scripts/backup.sh >> backups/backup.log 2>&1
```

---

## 7. API Documentation & Testing

- **Interactive Swagger UI:** `http://localhost:4000/api/docs`
- **Raw OpenAPI 3.0 JSON:** `http://localhost:4000/api/docs.json` (import directly into Postman)
- **Health Check:** `http://localhost:4000/health`

Run automated tests & type checking:
```bash
npm run typecheck
npm test
npm run build
```

---

## 8. Key Tax & Business Configuration Notes

- **No hardcoded business constants:** Default tool deposit (`₹1,000`), late fee (`₹100/day`), invoice due days (`15`), priority weights, maintenance intervals (`250h` / warning `25h`), default GST (`false` / `0%`), and subsidy % (`40%`) are stored in `system_settings`, `rate_cards`, and `villages` tables.
- **GST Assumption:** Tax is disabled by default (`0%`) for eligible agricultural machinery rentals; verify applicable tax classification for each service before production deployment and toggle per `rental_services` or `system_settings`.
- **Immutable Financial Audit Trail:** Completed payments cannot be deleted silently. Corrections use `POST /api/payments/:id/reverse`, which records a compensating reversal entry, restores invoice & farmer balances, appends to `farmer_ledger`, and writes to `audit_logs`.
- **Bigha → Acre Storage Rule:** Field areas are always stored permanently in `acres`. Inputs in `BIGHA` require a village/district-specific `bigha_to_acre_factor`.
