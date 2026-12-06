# Pant Fabric Calculator

Fabric calculation, issue and production tracking for pant manufacturing.

## 1. Plan

| Layer | Choice |
|---|---|
| Frontend | React, React Router, Tailwind CSS, Recharts (built with Vite, pages loaded on demand) |
| Backend | Node.js, Express REST API, Zod validation |
| Database | PostgreSQL with indexes and constraints |
| Security | bcrypt, server-side sessions in HTTP-only SameSite cookies, CSRF header, Helmet, rate limit |
| Reports | Excel (ExcelJS) and PDF (PDFKit), created on the server |

Build order: database -> calculation -> login and roles -> owner features -> employee features -> reports -> deployment and backup.

## 2. Folder structure

```
pant-fabric-calculator/
  client/                 React app
    public/theme.js       applies dark/light mode before first paint
    src/
      main.jsx  App.jsx  api.js  auth.jsx  hooks.js  index.css
      components/         ui.jsx  Layout.jsx  Filters.jsx  Charts.jsx
      pages/              Login  OwnerDashboard  Issues  Designs  Employees
                          WorkHistory  Logins  EmployeeDashboard  Account
  server/                 Express API
    db/schema.sql         tables, indexes, default designs
    src/
      index.js  app.js  config.js  db.js
      lib/                calc.js  queries.js  filters.js  session.js  validate.js
      middleware/         auth.js  error.js
      routes/             auth  employees  designs  issues  production  dashboard  reports
    scripts/              migrate.js  reset-owner.js
    test/                 calc.test.js  api.test.js
  scripts/                backup.sh  restore.sh
  Dockerfile  docker-compose.yml  .env.example  package.json
```

## 3. Run on your computer

Needs Node.js 22.12 or newer and PostgreSQL 14 or newer.

```bash
createdb -U postgres pantcalc          # or create the database in pgAdmin
npm run setup                          # installs server and client packages
cp server/.env.example server/.env     # edit DATABASE_URL
npm run dev:server                     # terminal 1
npm run dev:client                     # terminal 2
```

Open http://localhost:5173 and create the Owner account. Tables and the two default designs are created automatically.

Production mode on one port:

```bash
npm run build && npm start             # http://localhost:4000
```

## 4. Deploy

### Option A: your own server (VPS) with Docker - recommended

1. Point your domain's DNS A record to the server and open ports 80 and 443.
2. Copy the project to the server.
3. `cp .env.example .env`, then set `POSTGRES_PASSWORD`, `SETUP_TOKEN` and `DOMAIN`.
4. `docker compose --profile https up -d --build`
5. Open `https://your-domain` and create the Owner using the setup token.

Trial on your own computer without a domain: set `COOKIE_SECURE=false`, run `docker compose up -d --build`, open http://localhost:4000.

Update later: replace the files and run the same `up -d --build` command. Data stays in the `pgdata` volume.
`docker compose down -v` DELETES the database.

### Option B: managed hosting (Render, Railway and similar)

1. Push the project to a private Git repository.
2. Create a PostgreSQL database.
3. Create a web service:
   - Build command: `npm run setup && npm run build`
   - Start command: `npm start`
4. Environment variables: `NODE_ENV=production`, `DATABASE_URL`, `SETUP_TOKEN`, `TRUST_PROXY=1`, `APP_TZ=Asia/Kolkata`, `NODE_VERSION=22`.
   Add `DB_SSL=true` only if your provider requires SSL with a trusted certificate.

Check the provider's current plans: free tiers may sleep or expire databases.

### Option C: Netlify frontend with the Render API

The Netlify build runs from the `client` directory, publishes `dist`, and proxies `/api/*` to
`https://fabric-calculation.onrender.com`. The proxy keeps API requests on the
Netlify origin so the session cookie works without cross-origin browser settings.
The Render service must have its database and server environment variables
configured as in Option B. After pushing changes, trigger a Netlify deploy and
open the site again.

## 5. Backup and restore

- Docker: a backup is written to `./backups` when the service starts and then every 24 hours (14 days kept).
- Backup now: `docker compose exec -T db pg_dump -U postgres -Fc pantcalc > manual.dump`
- Restore (replaces data):

```bash
docker compose stop app
docker compose exec -T db pg_restore -U postgres -d pantcalc --clean --if-exists --single-transaction < backups/FILE.dump
docker compose start app
```

- Without Docker: `DATABASE_URL=... sh scripts/backup.sh` (daily cron example: `0 2 * * * cd /path/app && DATABASE_URL=... sh scripts/backup.sh`).
- Copy backups to another machine or cloud drive, and test a restore occasionally. On managed hosting, also enable the provider's backups.

## 6. How the calculation works

- Average meters per pc = sum(ratio x meters per pc) / total ratio
- Total pcs = fabric / average, rounded down
- Size pcs = total x ratio / total ratio. Remaining pieces go to the sizes with the largest fraction (ties: first listed size)
- If sizes use different meters, the total is reduced until the size-wise fabric fits

| Flex Pant | M | L | XL | XXL | 3XL | 4XL | 5XL | Total |
|---|---|---|---|---|---|---|---|---|
| 100 m | 5 | 8 | 13 | 7 | 7 | 5 | 5 | 50 |

| Silk Pant D-2033 | L | XL | XXL | 3XL | 4XL | 5XL | Total |
|---|---|---|---|---|---|---|---|
| 100 m | 8 | 12 | 10 | 10 | 5 | 5 | 50 |

## 7. Rules in the app

- Targets are saved when fabric is issued. Editing a design affects new issues only.
- Employees cannot enter more than the pending pieces and can move their own history entries to the Recycle Bin. The Owner can restore or permanently delete entries there.
- Employees can estimate pieces for active Owner-configured designs in Fabric calculator; estimates do not issue fabric.
- A fabric issue can be cancelled only if no work is recorded on it.
- Leftover fabric = fabric issued - fabric needed for the targets.
- Dashboard and report date filters use the issue date; Work entries filters use the work date.
- 5 wrong passwords lock the account for 15 minutes. Auto logout after 30 idle minutes (12 hours maximum).
- Forgot password (login page): an employee sends a request and the Owner resets it. The Owner uses a one-time recovery code, created in Account.
- Owner lost both password and recovery code (run on the server): `NEW_PASSWORD='NewPass123' npm run reset-owner --prefix server`
  With Docker: `docker compose exec -e NEW_PASSWORD='NewPass123' app node scripts/reset-owner.js`
- Reports are limited to 5000 fabric issues; use date filters for more.

## 8. Tests

```bash
npm test                                                     # calculation tests
createdb -U postgres pantcalc_test
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/pantcalc_test npm test
```

WARNING: the API test erases all tables in `TEST_DATABASE_URL`. Never point it at real data.
