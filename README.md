# Dataimplus

Official DataImpulse reseller site, live at **https://dataimplus.com**.

Customers buy residential, mobile and datacenter proxy traffic (GB packages), choose the country, state or city their proxy connects from (with live IP counts), and get their proxy login in their dashboard. The owner runs everything from the admin panel: orders and payments, invoices, customers, products, reviews, blog, admins and live notifications.

## How it is built

pnpm monorepo with two apps:

| App | Path | Stack | Port (dev / production) |
|---|---|---|---|
| Website | `apps/web` | Next.js 16 (App Router), React 19, TypeScript | 3000 or 3001 / 3101 |
| API | `apps/api` | Express 5, TypeScript, Better Auth, MongoDB driver, pdfkit | 4000 / 4100 |

The browser only talks to the website. Next.js forwards every `/api/*` request to the API (set by `API_URL`, default `http://localhost:4000`).

**Data** lives in MongoDB (collections `orders`, `products`, `reviews`, `activity`, `blogs`, `admins`, `wallets`, plus Better Auth's `user`, `session`, `account`, `verification`). The API keeps each collection in memory and writes changes through, so **only one API process may use a given database**. Local development uses `dataimplus_dev`; production uses `dataimplus`. Without `MONGODB_URI` the API falls back to JSON files in `apps/api/data/` and SQLite for accounts.

## Run it locally

Requirements: Node.js 22 or newer, pnpm 10 (`corepack enable` gives you the right version).

```sh
pnpm install
cp apps/api/.env.example apps/api/.env   # then fill it in (see below)
pnpm dev                                 # website and API together
```

- Website: http://localhost:3000 (Next picks 3001 if 3000 is taken). Set `SITE_URL` in `apps/api/.env` to the address you actually use, or sign-in will fail.
- API health check: http://localhost:4000/api/health
- `pnpm dev:web` or `pnpm dev:api` runs one app; `pnpm typecheck` and `pnpm build` check and build both.

## Settings (`apps/api/.env`)

Never commit `.env`. `apps/api/.env.example` lists every setting with comments.

| Setting | What it does |
|---|---|
| `MONGODB_URI`, `MONGODB_DB` | Database connection. Use a separate `MONGODB_DB` for local development. |
| `SITE_URL` | The website address (`https://dataimplus.com` in production). Used by sign-in and Google. |
| `BETTER_AUTH_SECRET` | Long random string that signs login sessions (`openssl rand -hex 32`). |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in. Redirect URI: `<SITE_URL>/api/auth/callback/google`. |
| `SUPER_ADMIN_EMAILS` | Google accounts that are always admins (comma separated). They add other admins in the panel. |
| `ADMIN_API_KEY` | Backup admin login (counts as super admin). Use a long random value. |
| `RESELLER_API_LOGIN`, `RESELLER_API_PASSWORD` | DataImpulse reseller API: creates the customer's proxy and adds traffic after payment. |
| `POOL_STATS_LOGIN`, `POOL_STATS_PASSWORD` | A DataImpulse proxy plan login, used for live IP counts per country, state and city at checkout. |
| `PROXY_HOST`, `PROXY_PORT`, `DEFAULT_THREADS` | Proxy gateway shown to customers and threads per new proxy user. |
| `INVOICE_COMPANY`, `INVOICE_DETAILS`, `INVOICE_EMAIL` | Text printed on PDF invoices. |
| `PORT` | API port (4000 locally, 4100 on the server). |

## How an order works

1. The customer picks a package and location on `/checkout`. Browsing and the cart work without an account; **placing the order needs a login**.
2. The order is `pending_payment` and its stock is **reserved for 20 minutes**. Unpaid orders are cancelled automatically and the stock goes back.
3. When the payment arrives, the admin presses **Confirm payment**. The order gets an invoice number (`INV-YYYY-NNNNN`) and a unique 12-character payment code; customer and admin can download the PDF invoice.
4. With the reseller API configured, the proxy is created and the traffic added automatically (otherwise press **Activate**). The customer sees the proxy login on `/dashboard-user`.
5. State or city targeting costs 2× the price per GB; the location is built into the proxy username (e.g. `login__cr.bd;city.dhaka`).

## Admin panel (`/admin`)

Sign in with Google using an admin email, or with `ADMIN_API_KEY`. Admin emails cannot use a password, only Google.

- **Dashboard**: earnings, sales chart, best sellers, top customers, items waiting for action; filter everything by customer name, email, account ID or order ID.
- **Orders**: confirm payment, activate, cancel, download invoices; search by name, email, order ID, invoice or code.
- **Customers**: everyone who signed up or ordered, with their purchase history; CSV export.
- **Products**: products and packages, prices, stock.
- **History**: every order, payment, product change, review, sign-up and admin action.
- **Blog** and **Reviews** (reply, hide, delete).
- **Admins**: super admins add or remove admins by email.
- **Notifications**: live, with a count and sound. "Send test" in the bell menu checks that they work.

## Deploying (production server)

The site runs on a VPS (Ubuntu, Node 22) next to other sites, so keep everything under its own names:

| Part | Where |
|---|---|
| Code | `/opt/dataimplus` |
| Settings | `/opt/dataimplus/apps/api/.env` (production values, kept only on the server) |
| Processes | pm2 apps `dataimplus-api` and `dataimplus-web`, defined in `/opt/dataimplus-deploy/ecosystem.config.cjs` |
| Web server | nginx site `/etc/nginx/sites-available/dataimplus-com` with a Let's Encrypt certificate (renews automatically) |

To deploy a new version, get the code into `/opt/dataimplus`, then on the server:

```sh
cd /opt/dataimplus
cp /opt/dataimplus-deploy/ecosystem.config.cjs .
corepack pnpm install --frozen-lockfile
(cd apps/api && corepack pnpm run build)
(cd apps/web && API_URL=http://127.0.0.1:4100 corepack pnpm run build)
pm2 restart dataimplus-api dataimplus-web
```

Always run `nginx -t` before reloading nginx: other sites on the same server depend on it.
