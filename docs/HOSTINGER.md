# Hosting on Hostinger (Web App, Business plan)

The whole shop runs as **one** Hostinger Web App on one address: the website, `/admin` and the API, behind a small
router (`scripts/hostinger/start.mjs`), the same split `vercel.json` makes. Without `DATABASE_URL`, the app runs its
own PostgreSQL 16 beside it (`scripts/hostinger/db.mjs`, the `embedded-postgres` binaries), with its data in
`~/sahyadri-db` (outside the app folder, so redeploys keep it) and a password generated on the server. Set
`DATABASE_URL` instead to use an outside database (for example the Neon one Vercel uses).

## Upload instead of Git

While a collaborator manages the account, Hostinger switches Git deployment off. Then make an archive with
`bash scripts/hostinger/pack.sh` (add `NO_VIDEOS=1` to stay under a 10 MB upload) and choose **Upload your files**.
Inside the archive, `npm run build` runs `scripts/hostinger/build.sh`, because the form only offers the standard script
names; the entry file is `scripts/hostinger/start.mjs`.

## Create the app (hPanel → Websites → Web Apps → Get started)

1. Domain: **Use temporary domain** to test first (a real domain such as `shop.sahyadripearls.com` can be connected later).
2. Source: **GitHub**, repository `Pearl2026-app/pearl-2026`, branch `ring-box` (later `main`). The owner authorises
   Hostinger's GitHub access himself.
3. Build settings:
   - Node.js version: **22** (20.11 or newer)
   - Root directory: the repository root (`/` or empty)
   - Install command: `npx -y pnpm@9.12.0 install --frozen-lockfile` (if the form has one; otherwise leave it to the build)
   - Build command: `npm run hostinger:build`
   - Start command / entry file: `npm start` (runs `scripts/hostinger/start.mjs`)
4. Environment variables: copy them from Vercel (project `sahyadri-pearls-demo` → Settings → Environment Variables,
   Production) and add:

| Variable | Value |
| --- | --- |
| `PUBLIC_URL` | the app's address, e.g. `https://<temporary-domain>` (no trailing slash) |
| `DATABASE_URL` | optional: an outside database; leave it out to use the app's own PostgreSQL |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `APP_SECRET` | demo: leave out (derived from the database address); live shop: required, 16+ characters each |
| `DEMO_MODE` / `SETUP_ON_START` | as on Vercel (`DEMO_MODE=true` for the demo) |
| everything else set on Vercel | the same values (payments, storage, mail, Redis if used) |

Do **not** set `DEV_FIXED_OTP` (refused in production), `API_INTERNAL_URL`, `WEB_URL`, `ADMIN_URL` or `API_URL`:
the start script sets those from `PUBLIC_URL`. Uploaded images go to `~/sahyadri-media` unless `STORAGE_LOCAL_DIR`
or S3 settings say otherwise.

## Check

`/` (shop), `/admin` (sign-in), `/api/v1/site` (JSON), `/pearl-stories/the-farm`. Tested locally on 11 Nov 2026:
all four answer 200 from the one app.

## Razorpay in test mode (demo store)

The demo store (`DEMO_MODE=true`) runs the real Razorpay checkout when it is given Razorpay **test** keys; live keys
are refused at start-up, so no real money can move.

1. Razorpay Dashboard → switch to **Test mode** → Account & Settings → API keys → Generate test key.
2. In hPanel → the Node.js app → Environment variables, add:
   - `PAYMENT_PROVIDER=razorpay`
   - `RAZORPAY_KEY_ID=rzp_test_…`
   - `RAZORPAY_KEY_SECRET=…` (server only; never put it in a `NEXT_PUBLIC_` variable)
   - optional `RAZORPAY_WEBHOOK_SECRET=…`, with a test-mode webhook to
     `https://<site>/api/v1/payments/webhook` for `payment.captured`, `payment.failed`, `refund.processed`.
3. Redeploy. Pay with Razorpay's test methods (e.g. UPI `success@razorpay` / `failure@razorpay`, or a test card from
   Razorpay's docs).

How an order becomes paid: the browser's checkout callback is signature-checked on the server, then the payment is
looked up on Razorpay (captured if only authorised) and must match the order and amount; the webhook does the same
independently, and whichever arrives first confirms the order. A closed or failed payment leaves the order waiting,
with **Complete payment** on its confirmation page while the piece is held.
