# 🌾 AgriTech — Agricultural Equipment Rental Management System

> A unified platform to manage agricultural machinery rentals, from a farmer's first booking request to job completion, payment collection, and equipment maintenance.

**Status:** 🚧 Initial backend scaffold implemented. Many integrations and workflows are still planned. PostgreSQL database and complete end-to-end tests are not yet verified.

## Overview

AgriTech addresses operational challenges faced by agricultural equipment rental businesses. The project is based on **Dharti Agri Rentals**, a case study of a business supporting approximately **1,200 farmers across 40 villages** near Indore, with **8 tractors, 5 seed drills, 2 combine harvesters, 2 straw reapers, small tools, and 10 operators**.

The business currently depends on calls, WhatsApp messages, handwritten schedules and a *khata* (credit book). AgriTech aims to centralize farmer records, bookings, scheduling, field work verification, fuel logs, tool returns, maintenance, invoices and reports.

## Problems We Aim to Solve

- **Lost requests:** Booking enquiries arrive via calls, missed calls and WhatsApp without reliable tracking.
- **Scheduling conflicts:** Machines and operators may be promised to multiple farmers during peak demand.
- **Billing disputes:** Hours worked, area covered, downtime and diesel consumption lack consistent records.
- **Tool losses:** Small tools may be returned late or damaged, with deposits handled informally.
- **Unplanned downtime:** Missed servicing and missing spare parts can interrupt critical jobs.
- **Uncollected dues:** Cash, UPI and harvest-time credit payments are difficult to reconcile.
- **Limited visibility:** The owner cannot compare machine utilization, revenue, costs and outstanding amounts.

## Planned Features

### 1. Farmers, Fields & Enquiries

- Farmer profiles, village, phone number, crop and field details.
- Store field area in acres with district-specific bigha conversion.
- Individual and farmer-group booking requests and group rates.
- Track requests entered by staff from calls, missed calls or WhatsApp.
- Hindi booking confirmations (notification integration planned).

### 2. Equipment & Operator Scheduling

- Availability calendar for machines and operators.
- Prevent overlapping assignments and account for travel between villages.
- Fair booking queues, with an audit trail for priority changes.
- Operator leave, machine downtime and weather-triggered rescheduling.

### 3. Field Job & Fuel Logs

- Record start/end engine hour-meter readings and area covered.
- Track downtime and agreed billing adjustments.
- Upload completed-field photos and capture farmer confirmation.
- Log diesel refills against equipment and jobs.
- Generate itemized bills from verified work records.

### 4. Small Tool Rentals

- Tool checkout/check-in, farmer details and condition reports.
- Track due dates, late fees, damages and overdue tools.
- Record the ₹1,000 security deposit and calculate refunds.

### 5. Maintenance & Inventory

- Engine-hour-based service reminders and maintenance history.
- Breakdown alerts, mechanic assignment and affected-booking notifications.
- Spare-parts inventory and seasonal stock preparation.
- Offer straw reaper follow-up bookings after harvest.

### 6. Billing, Credit & Analytics

- Hourly, per-acre and per-day equipment rental calculations.
- Cash/UPI payments, partial payments and outstanding balances (*digital khata*).
- Itemized invoices and payment reminders.
- Operator wages, machinery EMIs and harvester subsidy claim tracking.
- Machine-wise revenue, costs and utilization, plus village-wise dues.
- Exportable daily, weekly and seasonal reports.

## Equipment & Reference Prices

| Service | Reference rental rate | Unit |
| --- | ---: | --- |
| Tractor + Rotavator | ₹1,000 | Hour |
| Seed Drill | ₹900 | Acre |
| Combine Harvester | ₹2,000 | Acre |
| Small Tools | ₹300 | Day |
| Straw Reaper | Configurable | To be defined |

Reference prices originate from the problem statement; production pricing should be configurable. Downtime billing, late penalties and group discounts require agreed policies.

## Technology Stack

The planned solution separates a **Next.js frontend repository** from this repository's **Express.js backend**, connected through HTTPS REST APIs.

| Layer | Technology | Planned hosting |
| --- | --- | --- |
| Frontend | Next.js, TypeScript, Tailwind CSS | Vercel |
| Backend | Node.js, Express.js | Render |
| Database | PostgreSQL | Neon |
| Database access & migrations | Node.js `pg` driver + raw SQL migrations (no ORM) | Backend |
| Authentication | JWT + password hashing | Backend |
| API | REST / JSON over HTTPS | Backend |
| Charts | Recharts | Frontend |
| Testing | Unit, API and integration tests | CI / local |

**Repository note:** This repository, [`pathrossse/agri`](https://github.com/pathrossse/agri), contains the backend under `backend/`. The frontend will live in a separate repository.

## System Architecture

```mermaid
flowchart TD
    U[Farmers / Operators / Managers / Owner] --> F[Next.js Frontend - Vercel]
    F -->|HTTPS REST API + Auth Token| B[Node.js / Express Backend - Render]
    B --> A[Authentication & Authorization]
    B --> S[Bookings & Scheduling]
    B --> J[Jobs, Fuel & Tool Rentals]
    B --> M[Maintenance & Inventory]
    B --> P[Billing & Analytics]
    A --> O[PostgreSQL SQL driver]
    S --> O
    J --> O
    M --> O
    P --> O
    O --> D[(PostgreSQL - Neon)]
    B -.-> W[Weather / Notifications - Planned]
```

**Security:** Only the backend connects to PostgreSQL. Database passwords and JWT signing secrets must never be exposed via frontend environment variables.

## Implemented Backend REST API (initial foundation)

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Authenticate a user |
| `GET`, `POST` | `/api/farmers` | List or register farmers |
| `POST` | `/api/fields` | Save field details |
| `GET`, `POST` | `/api/equipment` | List or manage equipment |
| `GET` | `/api/equipment/availability` | Check resource availability |
| `GET`, `POST` | `/api/bookings` | View or request bookings |
| `PATCH` | `/api/bookings/:id` | Update booking status/details |
| `GET` | `/api/schedules` | View scheduled allocations |
| `POST` | `/api/jobs/:id/complete` | Record completed work |
| `POST` | `/api/fuel-logs` | Record diesel usage |
| `POST` | `/api/tools/checkout` | Issue small tools |
| `POST` | `/api/tools/return` | Return and inspect tools |
| `POST` | `/api/maintenance` | Record maintenance |
| `POST` | `/api/invoices` | Generate an invoice |
| `POST` | `/api/payments` | Record payment |
| `GET` | `/api/analytics/overview` | Owner dashboard summary |

The initial routes are implemented in `backend/src/routes.js`; they still need database integration tests. Validate requests, authorize actions by role, and use transactions/constraints to prevent conflicting assignments.

## Proposed Repository Layouts

**Frontend**

```text
agritech-frontend/
├── src/
│   ├── app/
│   ├── components/
│   ├── services/
│   ├── hooks/
│   └── types/
├── public/
├── .env.example
└── package.json
```

**Backend (implemented initial structure)**

```text
agri/
└── backend/
    ├── src/
    │   ├── server.js
    │   ├── routes.js
    │   ├── db.js
    │   ├── migrate.js
    │   └── pricing.js
    ├── sql/
    │   └── 001_init.sql
    ├── tests/
    │   └── pricing.test.js
    ├── .env.example
    ├── package.json
    └── README.md
```

## Local Backend Development

1. Install Node.js LTS and Git.
2. Clone and configure the frontend and backend repositories separately.
3. Provision PostgreSQL and set up the SQL migrations in the backend.
4. Add backend environment variables, then start the Express API.
5. Set the frontend API URL and start Next.js.
6. Test the booking, scheduling, work-completion, billing and payment flow.

Example frontend `.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```

Example backend `.env` (**placeholders, not real credentials**):

```env
PORT=4000
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DB_NAME
JWT_SECRET=replace-with-a-strong-secret
FRONTEND_ORIGIN=http://localhost:3000
```

Keep real `.env` files out of version control. The backend should enforce CORS, authentication, authorization and validation. Exact install commands will be added after the apps are scaffolded.

## Development Roadmap

- [ ] Establish frontend and backend repositories
- [x] Define initial PostgreSQL schema and SQL migrations
- [x] Implement initial authentication and role-based access
- [x] Build initial farmer, field, equipment and operator endpoints
- [x] Add booking requests and database-enforced conflict-free resource reservations
- [x] Implement job completion, fuel logs and farmer confirmation fields
- [x] Build initial small-tool rentals, deposits and damage handling
- [x] Add maintenance, breakdowns and spare parts endpoints
- [x] Implement initial invoices, payments and outstanding-balance queries
- [ ] Create analytics dashboard and report exports
- [ ] Integrate weather and Hindi notifications
- [ ] Test, deploy and document the live services

## Development Principles

- Deliver the **MVP first**: registration → booking → scheduling → job completion → invoice → payment.
- Keep rental rates, group pricing, units and billing policies configurable.
- Use precise decimal/integer currency representations rather than floating-point assumptions.
- Make allocation changes transactional to prevent concurrent double booking.
- Protect farmer data, field photos and financial records.
- Consider AI forecasting, GPS and multilingual voice booking as future improvements, not prerequisites.

---

**AgriTech — making agricultural machinery rentals more transparent, reliable and efficient.**
