# AgriTech Backend

Node.js/Express REST API with PostgreSQL, the `pg` driver and raw SQL migrations. **No Prisma or ORM.** This folder is the backend for the separate Next.js frontend.

## Set up locally (Windows PowerShell)

1. Install Node.js 20+ and PostgreSQL. Create a database in pgAdmin or psql:

   ```sql
   CREATE DATABASE agritech;
   ```

2. From the repository root run:

   ```powershell
   cd backend
   npm install
   Copy-Item .env.example .env
   ```

3. Edit `backend/.env` with your real local PostgreSQL password in `DATABASE_URL`, a random `JWT_SECRET` of at least 32 characters, and a strong `ADMIN_PASSWORD` of at least 12 characters. Never commit `.env`.

4. Run:

   ```powershell
   npm run migrate
   npm run seed:admin
   npm run dev
   ```

5. Check http://localhost:4000/health. Log in by POSTing to `/api/auth/login` with the configured admin email and password. Pass `Authorization: Bearer YOUR_TOKEN` to protected endpoints.

## API routes

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/api/auth/login` | Owner/staff login |
| GET | `/api/auth/me` | Current user |
| GET, POST | `/api/farmers` | List/create farmers |
| GET, POST | `/api/fields` | List/create fields |
| GET, POST | `/api/equipment` | List/create equipment |
| GET | `/api/equipment/availability` | Check availability |
| GET, POST | `/api/operators` | List/create operators |
| GET, POST | `/api/bookings` | List/request bookings |
| PATCH | `/api/bookings/:id` | Confirm/start/cancel booking |
| GET | `/api/schedules` | Active schedules |
| POST | `/api/jobs/:id/complete` | Complete a booking's job |
| POST | `/api/fuel-logs` | Fuel record |
| GET, POST | `/api/tools` | List/create tools |
| POST | `/api/tools/checkout` | Rent a tool |
| POST | `/api/tools/return` | Return a tool, calculate refund |
| POST | `/api/maintenance` | Service/breakdown record |
| GET, POST | `/api/spare-parts` | Inventory |
| GET, POST | `/api/invoices` | Invoice balances/create invoice |
| POST | `/api/payments` | Record a partial/full payment |
| GET | `/api/analytics/overview` | Dashboard counts and totals |

## Example requests

```bash
curl -X POST http://localhost:4000/api/auth/login -H "Content-Type: application/json" -d '{"email":"owner@example.com","password":"YOUR_ADMIN_PASSWORD"}'
```

Create a farmer:
```bash
curl -X POST http://localhost:4000/api/farmers -H "Content-Type: application/json" -H "Authorization: Bearer YOUR_TOKEN" -d '{"name":"Ravi","phone":"9876543210","village":"Village A"}'
```

For `POST /api/equipment`, example body: `{"name":"Tractor 1","category":"tractor","billing_unit":"hour","rate_paise":100000}`.

For `POST /api/bookings`, example body: `{"farmer_id":1,"equipment_id":1,"start_at":"2027-01-01T09:00:00+05:30","end_at":"2027-01-01T11:00:00+05:30"}`.

Then `PATCH /api/bookings/1` with `{"status":"confirmed"}`, then `{"status":"in_progress"}`, then `POST /api/jobs/1/complete` with `{"start_meter":100,"end_meter":102,"area_acres":1.5,"farmer_confirmed":true}`. Create invoice with `POST /api/invoices` body `{"booking_id":1,"quantity_thousandths":2000}`. Record payment with `POST /api/payments` body `{"invoice_id":1,"amount_paise":100000,"method":"upi"}`.

**Money and quantities:** all amounts are integer paise (₹1,000 = 100000); `quantity_thousandths` is the number of thousandths of a billing unit (1.5 = 1500). PostgreSQL BIGINT/NUMERIC values may be returned as strings in JSON.

## Frontend and hosting

Set `NEXT_PUBLIC_API_URL=http://localhost:4000` in the Next.js frontend's `.env.local`. The frontend calls the backend REST endpoints with a JWT bearer token; only the backend has database credentials. For deployment, use a managed PostgreSQL service such as Neon and an HTTPS host such as Render. Set `DATABASE_SSL=true` if TLS verification is supported by your managed database's certificates.

## Security and known limitations

JWT authentication, basic role checks, CORS, login rate limiting, password hashing, SQL parameterization, and PostgreSQL exclusion constraints are implemented. Booking requests do not reserve equipment until confirmation. Confirmed and in-progress bookings cannot overlap for the same equipment or operator.

This is an **initial MVP backend**, not a verified production deployment. Migrations, actual database queries, and full API integration tests still need to be run against PostgreSQL. Other planned work: farmer self-service, user administration, weather-triggered rescheduling, Hindi notifications, file upload storage, wage/EMI/subsidy accounting, advanced reports, explicit audit logs and real deposit collection/refund processing. Quantity and discounts on invoice requests currently require operator verification. Maintenance changes machine status but does not automatically repair or reschedule previously confirmed bookings.

Run offline pricing tests with `npm test`. Before real customer data, add backups, monitoring, policy reviews, more validation and integration tests.
