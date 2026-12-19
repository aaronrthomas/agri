# AgriTech — Full-Stack Agricultural Equipment Rental Management System

**Dharti Agri Rentals** full-stack platform built with **Next.js (TypeScript + Tailwind CSS + Recharts)**, **Node.js / Express.js**, and **PostgreSQL (`pg` + raw SQL migrations)**. No ORM (Prisma/Sequelize) or BaaS replacements are used.

## Architecture

- **`backend/`** — Express.js REST API, `node-postgres` (`pg`), raw SQL migrations, JWT + bcryptjs auth, Zod validation, integer-paise monetary arithmetic, PostgreSQL `btree_gist` exclusion constraints for zero double-bookings.
- **`frontend/`** — Next.js App Router, TypeScript, Tailwind CSS, Recharts analytics dashboard, responsive green/white/neutral sidebar layout, printable itemized invoices.

## Implemented Features

1. **Authentication & RBAC** — JWT login/logout, role-based access for `owner`, `manager`, `staff`, and `operator`, owner user administration (`/users`), protected routes.
2. **Farmer Management** — CRUD, search, village filter, pagination, detailed farmer profile drawer with fields, bookings, invoices, tool rentals & outstanding khata balance.
3. **Field Management** — Associate fields with farmers, track village, crop & acreage, search/filter/CRUD.
4. **Equipment Management** — Tractors, seed drills, combine harvesters, straw reapers; `available` / `rented` / `maintenance` / `retired` statuses; engine hours & service-due alerts; rate editing (preserves locked booking rates).
5. **Operator Management** — Profiles, active toggle, conflict-free assignment enforcement, operator schedule drawer.
6. **Bookings & Scheduling** — List & calendar scheduling views, live equipment & operator availability checks, confirm/start/cancel/reschedule workflows, rate locking on confirm, breakdown rescheduling alerts.
7. **Job Management** — Complete ongoing jobs with start/end meter, downtime, area acres, farmer confirmation; verify/adjust unbilled records.
8. **Fuel Management** — Record diesel refills linked to equipment & jobs (validated server-side), fuel expense summaries & Recharts bar chart.
9. **Maintenance Management** — Service, breakdown & repair logging; automatic maintenance status & booking rescheduling alerts; direct compatible-equipment rescheduling.
10. **Small Tool Rentals** — Tool catalog, checkout with security deposit, return workflow with live late/damage fee & refund calculation, overdue tracking & rental history.
11. **Spare Parts Inventory** — Stock tracking, reorder thresholds, low-stock alerts, atomic usage deduction & usage history.
12. **Billing & Invoicing** — Auto-calculated from verified jobs using locked `agreed_rate_paise`, authorized discounts (owner/manager only), duplicate invoice prevention, printable receipt layout.
13. **Payments & Credit Management** — Partial & full payments (`cash`, `upi`, `credit_adjustment`), over-payment prevention, paid/partial/unpaid statuses, payment history.
14. **Analytics Dashboard** — 12 live KPI cards + Recharts charts (6-month revenue vs costs, fleet status donut, booking status bar, village outstanding dues) + equipment utilization table + alert panels.

## Local Setup

### 1. Database & Backend

```powershell
# Ensure PostgreSQL is running and create database:
# CREATE DATABASE agritech;

cd backend
npm install
Copy-Item .env.example .env
# Edit backend/.env with your real DATABASE_URL, JWT_SECRET (32+ chars), ADMIN_PASSWORD (12+ chars)

npm run migrate
npm run seed:admin
npm run seed:demo   # optional realistic Dharti Agri Rentals demo data
npm run dev         # runs on http://localhost:4000
```

Check health: `http://localhost:4000/health`

### 2. Frontend

```powershell
cd frontend
npm install
# Create frontend/.env.local:
# NEXT_PUBLIC_API_URL=http://localhost:4000

npm run dev         # runs on http://localhost:3000
```

## Deployment Guide

- **Database (Neon PostgreSQL):** Create a Neon project/database, copy its pooled connection string to Render's `DATABASE_URL`, and set `DATABASE_SSL=true`.
- **Backend (Render):** Deploy `backend/` as a Web Service with `npm install`, start command `npm start` (run `npm run migrate` & `npm run seed:admin` during initial setup). Set `DATABASE_URL`, `DATABASE_SSL=true`, `TRUST_PROXY=true`, `JWT_SECRET`, and `FRONTEND_ORIGIN=https://<your-vercel-domain>`.
- **Frontend (Vercel):** Deploy `frontend/` with `NEXT_PUBLIC_API_URL=https://<your-render-backend-url>`.

## Verified Test Results

Executed locally against an isolated **PostgreSQL 18.6** database:
- All SQL migrations (`001_init.sql`, `002_booking_integrity.sql`, `003_enhancements.sql`) applied cleanly.
- `npm run seed:admin` and `npm run seed:demo` executed cleanly.
- Backend `node --test tests/*.test.js` passed **4/4** test suites (including full end-to-end PostgreSQL integration test covering health, auth, RBAC, field ownership, equipment/operator overlap exclusion constraints, rate locking, maintenance alerts & rescheduling, job verification, fuel validation, invoice math, discount authorization, over-payment guard, tool checkout/return refund, spare-parts atomic usage, historical delete protection, and analytics aggregation).
- Frontend `npx tsc --noEmit` and `npx next build` verified (see final report).

## Remaining Limitations

- Field photo uploads currently store a URL string (`photo_url`) rather than uploading binary files to object storage.
- Weather-triggered rescheduling, WhatsApp/SMS Hindi notifications, operator wages, EMI tracking, and harvester subsidy claims are planned future enhancements.
- Report CSV/PDF export (beyond printable invoices) is not yet implemented.
- Demo user passwords in `seed-demo.js` default to `DEMO_USER_PASSWORD` or `Dharti@12345` — only run `seed:demo` in development/demo environments.

For full API endpoint documentation, see [`backend/README.md`](backend/README.md).
