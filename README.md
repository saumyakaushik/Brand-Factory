# Brand Factory

A full-stack apparel storefront with a customer catalogue, shopping bag, accounts, checkout, order tracking, and a management interface. Product illustrations are generated locally from SVG shapes.

## Requirements

Node.js 24 and npm. MongoDB Atlas provides persistent storage for hosted deployments. Local development can also use SQLite when no MongoDB URI is configured.

## Run locally

1. Copy `.env.example` to `.env` if you want to customize settings.
2. Run `npm install`, then `npm start`.
3. Open http://localhost:3000.

The first launch seeds the catalogue. Set `MONGODB_URI` to use MongoDB and optionally set `MONGODB_DATABASE` to select the database. Without a URI, local development creates a SQLite database in `data/`. MongoDB transactions require a replica set, as provided by Atlas.

## Deploy on Vercel

Import the repository as an Other project. The included `vercel.json` routes the API and illustrations to the Node function. Set `MONGODB_URI` in the Vercel project environment variables and allow Vercel to reach the Atlas cluster. Set `MONGODB_DATABASE` to `brand_factory` if desired. Redeploy after changing variables. Hosted deployments require MongoDB and never use local SQLite.

Set `PUBLIC_ORIGIN` to the production HTTPS origin when enabling Stripe. Keep database credentials and payment keys in environment variables.

## Store management

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your environment, then run `node --env-file-if-exists=.env server/create-admin.js`. The password must have at least 12 characters. This creates or updates the administrator and revokes their existing sessions. Remove the password from the environment after provisioning. Sign in through Account to access product and order management.

## Payments

Cash on delivery works by default. For Stripe Checkout, set `PUBLIC_ORIGIN` to the exact HTTPS site origin, `STRIPE_SECRET_KEY` to your Stripe secret key, and `STRIPE_WEBHOOK_SECRET` to the endpoint signing secret. Configure Stripe to send `checkout.session.completed` and `checkout.session.expired` events to `/api/payments/webhook`. Use test keys and verify the full flow before enabling live payments.

## Verification

Run `npm test` for security, ordering, API, and webhook tests. The server stores prices and checks stock at checkout. Sessions use HTTP-only cookies and hashed tokens. Use HTTPS and set `PUBLIC_ORIGIN` in production.
