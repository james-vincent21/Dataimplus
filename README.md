# Next.js + Express monorepo

pnpm workspace monorepo. The web app uses Next.js App Router, TypeScript, and Tailwind CSS; the API uses Express 5, TypeScript, and nodemon for automatic restarts during development.

## Requirements

- Node.js 20.9 or newer
- pnpm 10 or newer

From the repository root:

```sh
pnpm install
```

## Run locally

```sh
pnpm dev        # web :3000 and API :4000 together
pnpm dev:web    # web only
pnpm dev:api    # API only
```

The API health endpoint is `http://localhost:4000/api/health`.

## Build and typecheck

```sh
pnpm build
pnpm typecheck
```

## Products and orders (DataImpulse reseller)

1. Copy `apps/api/.env.example` to `apps/api/.env` and fill in the reseller API login/password and an `ADMIN_API_KEY`.
2. Open http://localhost:3000/admin and sign in with `ADMIN_API_KEY`. Add or edit products and packages there (saved to `apps/api/data/products.json`). A product with no packages shows "Coming soon". Blog posts are written in the same panel (Blog tab) and appear at /blog (saved to `apps/api/data/blogs.json`).
3. Customers order from the Products section on the home page. The order is stored as `pending_payment`.
4. After the payment is confirmed, press Activate on the order in /admin (or use the API below). This creates the sub-user and adds the GBs:

```sh
curl -X POST http://localhost:4000/api/admin/orders/<ORDER_ID>/fulfill -H "x-admin-key: $ADMIN_API_KEY"
curl http://localhost:4000/api/admin/orders -H "x-admin-key: $ADMIN_API_KEY"    # list orders
curl http://localhost:4000/api/admin/balance -H "x-admin-key: $ADMIN_API_KEY"   # your DataImpulse balance
```

The customer then sees the proxy login, password and traffic left on `/dashboard-user`. The web app forwards `/api/*` to the API (`API_URL`, default `http://localhost:4000`).
