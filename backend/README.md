# AgriTech Backend

Node.js / Express REST API with PostgreSQL (`pg` driver) and raw SQL migrations (**no Prisma or ORM**).

## Local Setup (Windows PowerShell)

1. Install **Node.js 20+** and **PostgreSQL**.
2. Create the database:
   ```sql
   CREATE DATABASE agritech;
   ```
3. Install dependencies and create `.env`:
   ```powershell
   cd backend
   npm install
   Copy-Item .env.example .env
   ```
4. Update `backend/.env` with your local `DATABASE_URL`, a random `JWT_SECRET` (32+ characters), and a strong `ADMIN_PASSWORD` (12+ characters). Never commit `.env`.
5. Run migrations, create owner account, and optionally load Dharti Agri Rentals demo data:
   ```powershell
   npm run migrate
   npm run seed:admin
   npm run seed:demo   # Optional demonstration data
   npm run dev
   ```
6. Verify health at `http://localhost:4000/health`.

## Connecting Production Neon PostgreSQL & Render

- **Neon PostgreSQL:** Copy your Neon connection string into `DATABASE_URL` and set `DATABASE_SSL=true`.
- **Render Web Service:**
  - Root directory: `backend`
  - Build command: `npm install`
  - Start command: `npm run migrate && npm start` (or run `npm run migrate` as a release step)
  - Environment variables: `DATABASE_URL`, `DATABASE_SSL=true`, `TRUST_PROXY=true`, `JWT_SECRET`, `FRONTEND_ORIGIN=https://your-vercel-app.vercel.app`, `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`

## Migrations

| File | Description |
| --- | --- |
| `sql/001_init.sql` | Core tables, `btree_gist` exclusion constraints for equipment & operator overlap, views & indexes |
| `sql/002_booking_integrity.sql` | `agreed_rate_paise`, `agreed_billing_unit`, `needs_rescheduling` on `bookings` |
| `sql/003_enhancements.sql` | `operators.user_id`, `bookings.actual_start_at`, fuel & spare-part metadata, `spare_part_usage` table |

## API Endpoints

All `/api/*` routes except `POST /api/auth/login` require `Authorization: Bearer <token>`.

### Authentication & Users
| Method | Endpoint | Roles | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | Public | Authenticate with email/password, returns JWT (201) |
| GET | `/api/auth/me` | All | Current authenticated user & linked `operator_id` |
| POST | `/api/auth/logout` | All | Logout acknowledgment |
| GET, POST | `/api/users` | Owner | List or create user accounts (optionally link operator profile) |
| PATCH | `/api/users/:id` | Owner | Update name, role, active flag, or password |

### Farmers & Fields
| Method | Endpoint | Roles | Purpose |
| --- | --- | --- | --- |
| GET | `/api/farmers` | Office | Search/filter/paginate farmers (`?search=&village=&limit=&offset=`), returns `X-Total-Count` and financial totals |
| GET | `/api/farmers/:id` | Office | Full farmer profile with fields, bookings, invoices & tool rentals |
| POST | `/api/farmers` | Office | Register farmer |
| PATCH, DELETE | `/api/farmers/:id` | Manager/Owner | Edit or delete (returns 409 if historical references exist) |
| GET, POST | `/api/fields` | Office | List (with `?farmer_id=&village=&crop=&search=`) or create fields |
| PATCH, DELETE | `/api/fields/:id` | Manager/Owner | Edit or delete field |

### Equipment & Operators
| Method | Endpoint | Roles | Purpose |
| --- | --- | --- | --- |
| GET | `/api/equipment` | All | List fleet with derived `effective_status` (`available`/`rented`/`maintenance`/`retired`), `service_overdue`, job & fuel totals |
| POST | `/api/equipment` | Manager/Owner | Add equipment |
| PATCH, DELETE | `/api/equipment/:id` | Manager/Owner | Update details, rates, status, meter/service hours (`billing_unit` locked if active bookings exist) |
| GET | `/api/equipment/availability` | All | Check slot availability for `?equipment_id=&start_at=&end_at=` |
| GET | `/api/operators` | Office | List operators with assignment & completed job counts |
| GET | `/api/operators/me` | All | Linked operator profile for logged-in operator user |
| GET | `/api/operators/availability` | Office | Check operator slot availability |
| POST, PATCH, DELETE | `/api/operators` / `/:id` | Manager/Owner | Manage operators |

### Bookings, Schedules & Jobs
| Method | Endpoint | Roles | Purpose |
| --- | --- | --- | --- |
| GET | `/api/bookings` | All* | Enriched list (`?status=&farmer_id=&equipment_id=&operator_id=&search=&from=&to=`). *Operators see only their assigned bookings. |
| POST | `/api/bookings` | Office | Create booking request (validates field ownership & active operator) |
| PATCH | `/api/bookings/:id` | Manager/Owner | Transition status; locks `agreed_rate_paise` & `agreed_billing_unit` on confirm |
| PATCH | `/api/bookings/:id/reschedule` | Manager/Owner | Reschedule confirmed booking to compatible available machine while preserving agreed rate |
| GET | `/api/schedules` | All* | Confirmed and in-progress schedule slots |
| GET | `/api/jobs` | All* | Completed jobs with computed `billable_hours` and invoice link |
| POST | `/api/jobs/:id/complete` | All* | Complete in-progress job, validate meter/downtime, update equipment `engine_hours` |
| PATCH | `/api/jobs/:id` | Manager/Owner | Verify or adjust unbilled job record |

### Fuel, Maintenance, Tools & Inventory
| Method | Endpoint | Roles | Purpose |
| --- | --- | --- | --- |
| GET, POST | `/api/fuel-logs` | All* | List or log diesel refills (validates job belongs to selected equipment) |
| GET | `/api/fuel-logs/summary` | Office | Aggregate litres, cost, and per-machine breakdown |
| GET | `/api/maintenance` | Office | Service, breakdown, and repair history |
| POST | `/api/maintenance` | Manager/Owner | Log maintenance (`breakdown` marks machine `maintenance` & flags affected bookings; `repair` restores `available`) |
| GET | `/api/alerts/maintenance` | Manager/Owner | Active bookings flagged `needs_rescheduling=true` |
| GET | `/api/tools` | Office | Tool catalog with active borrower & overdue status |
| POST, PATCH, DELETE | `/api/tools` / `/:id` | Manager/Owner | Manage tools |
| GET | `/api/tools/rentals` | Office | Rental history with `is_overdue` & `days_overdue` |
| POST | `/api/tools/checkout` | Office | Check out tool with deposit |
| POST | `/api/tools/return` | Office | Return tool and compute refund (`max(0, deposit - late - damage)`) |
| GET | `/api/spare-parts` | Office | Inventory list with `is_low_stock` flag |
| POST, PATCH, DELETE | `/api/spare-parts` / `/:id` | Manager/Owner | Manage spare parts |
| GET | `/api/spare-parts/usage` | Office | Spare part usage log |
| POST | `/api/spare-parts/:id/usage` | Manager/Owner | Atomically deduct stock and record usage |

### Billing, Payments & Analytics
| Method | Endpoint | Roles | Purpose |
| --- | --- | --- | --- |
| GET | `/api/invoices` | Office | Enriched `invoice_balances` with payment status (`paid`/`partial`/`unpaid`) |
| GET | `/api/invoices/:id` | Office | Full itemized printable invoice payload including payment history |
| POST | `/api/invoices` | Office | Issue invoice from verified job using locked `agreed_rate_paise` (`discount_paise > 0` requires owner/manager) |
| GET | `/api/payments` | Office | Payment history with farmer & invoice details |
| POST | `/api/payments` | Office | Record partial or full payment (prevents exceeding outstanding balance) |
| GET | `/api/analytics/overview` | Manager/Owner | KPI totals, 6-month revenue/cost chart series, fleet status, utilization, village dues, low-stock & service reminders |

## Testing

```powershell
# Offline unit tests (pricing)
npm test

# Full integration test suite (against a dedicated PostgreSQL test database)
$env:TEST_API_URL = "http://127.0.0.1:4000"
$env:ADMIN_EMAIL = "owner@dhartiagri.in"
$env:ADMIN_PASSWORD = "your-test-admin-password"
npm test
```

## Notes on API Contract Changes

All original endpoints remain backward compatible:
- Existing columns of `invoice_balances`, `bookings`, `equipment`, `farmers`, `tools`, `spare_parts`, and `payments` are preserved.
- `GET /api/equipment` adds `effective_status` (`rented` when an `in_progress` booking exists) without modifying the database `status` enum.
- `POST /api/auth/login` continues to return HTTP `201` for compatibility, now also including `email` and `operator_id` on `user`.
- Strict login rate limiting applies only to `POST /api/auth/login`, preventing `GET /api/auth/me` from exhausting login attempts.
- `discount_paise > 0` on `POST /api/invoices` is restricted to `owner` and `manager` roles (`403` for `staff`).
- `23P01` exclusion errors now return specific messages distinguishing equipment vs operator conflicts.
