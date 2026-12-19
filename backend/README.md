# AgriTech Backend

Express REST API using **PostgreSQL directly via `pg`** with parameterized SQL and plain SQL migrations. **No Prisma or other ORM**.

## Windows setup (local PostgreSQL)

1. Install Node.js 20+ and PostgreSQL (with pgAdmin or psql).
2. Create a database called `agritech` in pgAdmin, or run `CREATE DATABASE agritech;` from a PostgreSQL superuser session.
3. In your terminal:

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

4. Edit `.env`, especially the PostgreSQL password in `DATABASE_URL` and strong values for `JWT_SECRET` and `SETUP_KEY`.
5. Run:

```powershell
npm run migrate
npm run dev
```

6. Open `http://localhost:4000/health`. It should say `database: connected`.

## First owner account

This one-time setup endpoint requires your private setup key.

```bash
curl -X POST http://localhost:4000/api/auth/setup -H "Content-Type: application/json" -H "x-setup-key: YOUR_SETUP_KEY" -d "{\"name\":\"Owner\",\"email\":\"owner@example.com\",\"password\":\"CHOOSE_A_LONG_PASSWORD\"}"
```

On Windows PowerShell invoke `curl.exe` explicitly if needed. Then use `POST /api/auth/login` and include the returned `Authorization: Bearer <token>` header on protected calls. Remove `SETUP_KEY` from your deployed environment after initialization.

## API endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | /api/auth/setup | Initialize first owner |
| POST | /api/auth/login | Get an 8-hour JWT |
| GET | /api/auth/me | Current identity |
| POST | /api/users | Admin creates role accounts |
| GET/POST | /api/villages | Villages and bigha conversion |
| GET/POST | /api/farmers | Farmers |
| POST | /api/groups | Farmer group discount |
| GET/POST | /api/fields | Registered plots |
| GET/POST | /api/equipment | Machines and tools |
| GET | /api/equipment/availability | Free machines/operators in date range |
| GET/POST | /api/operators | Operators |
| POST | /api/operators/:id/leave | Operator leave |
| GET/POST | /api/bookings | Booking requests and queue |
| PATCH | /api/bookings/:id | Assign operator/change status |
| GET | /api/schedules | Scheduled allocations |
| POST | /api/jobs/:bookingId/complete | Complete field job |
| POST | /api/fuel-logs | Fuel expenses |
| POST | /api/tools/checkout | Tool deposit and checkout |
| POST | /api/tools/return | Condition and deposit refund |
| GET | /api/tools/overdue | Overdue tools |
| POST | /api/maintenance | New repair or service |
| PATCH | /api/maintenance/:id/close | Close maintenance task |
| GET | /api/maintenance/due | Service-due machines |
| GET/POST | /api/spare-parts | Spare parts |
| POST/GET | /api/invoices | Job invoices |
| POST | /api/payments | Cash/UPI/card/bank payment |
| POST | /api/expenses | Other expenses |
| GET | /api/analytics/overview | Collected, dues, costs, revenue |

### Booking example

```json
{
  "farmer_id": 1,
  "field_id": 1,
  "equipment_id": 1,
  "desired_start": "2027-01-10T08:00:00+05:30",
  "desired_end": "2027-01-10T12:00:00+05:30",
  "source": "CALL"
}
```

Send to `POST /api/bookings`, then confirm with `PATCH /api/bookings/1`:

```json
{"status":"CONFIRMED","operator_id":1,"start":"2027-01-10T08:00:00+05:30","end":"2027-01-10T12:00:00+05:30"}
```

PostgreSQL exclusion constraints prevent simultaneous double booking, including concurrent requests.

## Implementation boundary

The backend provides a functional foundation for authentication, farmers, fields, villages, equipment, operators, bookings, job records, tool deposits, maintenance, invoicing, payments and basic analytics. **Not yet integrated:** WhatsApp, weather feeds, transport-time optimization, photo upload storage, automatic reminders, automated tool late fees, wage/EMI/subsidy APIs, grouped tractor/implement allocation, full machine utilization reports and background notifications. Some schema tables are reserved for future features. Tool rental invoicing is still planned.

## Development notes

- Store monetary amounts as integer **paise**; API input uses `*_rupees`.
- Use local PostgreSQL for development and a hosted PostgreSQL URL for deployment.
- Set `PGSSL=true` for hosts that require TLS, with trusted server certificates configured.
- `JWT_SECRET`, `DATABASE_URL` and `SETUP_KEY` must never be committed.
- `npm test` runs price/refund tests; database-backed integration tests are needed before production.
- Frontend (Next.js on Vercel) should call this API over HTTPS, never connect to PostgreSQL directly.
