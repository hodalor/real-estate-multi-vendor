# HeepHomes

Multivendor real-estate platform (adapted from the multivendor ecommerce stack).

## Apps

| Folder | Stack | Port | Role |
|--------|--------|------|------|
| `Backend` | Express + MongoDB | 5000 | API |
| `web` | React + Vite | 5173 | Public site (browse / inquire / list) |
| `admin` | React + Vite | 5174 | Ops: approve listers & listings |
| `mobile` | Flutter | — | Buyer / lister mobile |

## Domain model

- **Users** register as buyers.
- **Home owners / agencies** apply via **List property** (`/sell`) with extra profile info → account stays **pending** until admin approves (same flow as “Sell” on ecommerce).
- **Listings (properties)** use the products API; if `marketplace.requireProductApproval` is on, listings start as `pending_approval` and stay hidden until approved.
- **Inquiries** replace cart/checkout as the primary lead flow (`POST /api/inquiries`).

## Quick start

1. Put your Mongo connection string in `Backend/.env` as `MONGODB_URI` (keep the existing database name so live listings stay available).
2. Install & run:

```bash
cd Backend && npm i && npm run seed && npm run dev
cd web && npm i && npm run dev
cd admin && npm i && npm run dev
```

Default seed admin: see `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `Backend/.env`.

## Key settings

In Admin → Settings → Marketplace:

- **Require listing approval** (`requireProductApproval`) — when on, new owner listings need moderation before public visibility.
