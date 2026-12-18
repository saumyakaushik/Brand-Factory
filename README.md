# Brand Factory

A full-stack apparel storefront with a customer catalogue, shopping bag, accounts, checkout, order tracking, and a management interface. Product illustrations are generated locally from SVG shapes.

## Requirements

Node.js 24 or later. The application uses built-in Node modules, including SQLite, and has no runtime package dependencies.

## Run locally

1. Copy `.env.example` to `.env` if you want to customize settings.
2. Run `npm start`.
3. Open http://localhost:3000.

The first launch creates a SQLite database in `data/` and seeds the catalogue. Set `DATABASE_FILE` to use another location. Keep the database on persistent storage and back it up for production.

## Store management

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your environment, then run `node --env-file-if-exists=.env server/create-admin.js`. The password must have at least 12 characters. This creates or updates the administrator and revokes their existing sessions. Remove the password from the environment after provisioning. Sign in through Account to access product and order management.

## Payments

Cash on delivery works by default. For Stripe Checkout, set `PUBLIC_ORIGIN` to the exact HTTPS site origin, `STRIPE_SECRET_KEY` to your Stripe secret key, and `STRIPE_WEBHOOK_SECRET` to the endpoint signing secret. Configure Stripe to send `checkout.session.completed` and `checkout.session.expired` events to `/api/payments/webhook`. Use test keys and verify the full flow before enabling live payments.

## Verification

Run `npm test` for security, ordering, API, and webhook tests. The server stores prices and checks stock at checkout. Sessions use HTTP-only cookies and hashed tokens. Use HTTPS and set `PUBLIC_ORIGIN` in production.
