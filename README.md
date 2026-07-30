# Telal Water storefront

Arabic-first bilingual ordering website for Telal Water, Rode Water and Hiteen Water. The site includes category-specific pricing, a persistent guest cart, a 10-case minimum, free delivery, guest and customer checkout, MongoDB Atlas order storage, staff dashboards, and queued email/WhatsApp notifications.

## Run locally

Requirements: Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

Local behavior is controlled by the ignored `.env.local` file. Set `ORDER_DEMO_MODE=true` only when you want checkout validation without MongoDB writes or notifications.

## Production configuration

Copy `.env.example` into your deployment environment and provide real values. Do not commit secrets.

- `MONGODB_URI`: MongoDB Atlas connection string.
- `MONGODB_DB`: database name; defaults to `telal_water`.
- `RESEND_API_KEY`: transactional email key when using Resend. On Cloudflare, a native
  `EMAIL` send binding can be used instead after `telalwater.com` is onboarded to Email Service.
- `ORDER_NOTIFICATION_EMAIL`: internal recipient for new orders; currently `a.zaky@telalwater.com`.
- `EMAIL_FROM`: visible sender; currently `Telal Water <noreply@telalwater.com>`.
- `EMAIL_REPLY_TO`: monitored reply address; currently `a.zaky@telalwater.com`.
- `REQUIRE_EMAIL_VERIFICATION`: enabled after a live Cloudflare Queue + Resend smoke test succeeded.
- `WHATSAPP_PHONE_NUMBER_ID`: Meta WhatsApp Business Platform sender ID.
- `WHATSAPP_ACCESS_TOKEN`: permanent system-user token.
- `WHATSAPP_NOTIFICATION_TO`: internal recipient, currently `966501118354`.
- `WHATSAPP_TEMPLATE_NAME`: approved Arabic utility template.
- `WHATSAPP_GRAPH_VERSION`: active Graph API version configured in Meta.
- `ORDER_DEMO_MODE`: must be `false` or omitted in production.
- `CATALOG_SEED_FALLBACK`: keeps the public catalog visible during a brief database outage;
  checkout still rejects any SKU or price that is not current in MongoDB.

The WhatsApp template expects eight body parameters in this order: order number, category, customer name, mobile, address, location link, item summary, and total.

Cloudflare Queues uses `telal-notifications` with `telal-notifications-dlq` as its dead-letter
queue. Order creation writes a notification outbox record before publishing. The queue retries
transient failures, and the five-minute cron recovers jobs that were not acknowledged.

## Customer accounts and checkout

- Customers can edit their name and Saudi mobile number.
- Customers can save up to ten delivery addresses and choose one default.
- Checkout prefills the customer profile and selected saved address.
- Delivery location is captured from the browser's GPS permission as coordinates; customers
  never have to paste a Google Maps URL into a text field.
- New orders store the authenticated customer's `userId`.
- Email verification is required for new signups; existing accounts were migrated safely before
  enforcement was enabled.

## Sales operations

Sales and Admin users can filter, paginate, inspect and export orders. The order detail screen
supports the operational states `new`, `contacted` and `done`, fulfillment notes, an event
timeline and optimistic conflict protection so two staff members cannot silently overwrite one
another.

## Commerce rules

The editable source of product, case and price information is `app/lib/catalog.ts`.

- 200 ml: 48 bottles per case.
- 330 ml: 40 bottles per case.
- 600 ml: 30 bottles per case.
- Minimum order: 10 cases across all items.
- Delivery fee: SAR 0.
- Homes: SAR 11 per case.
- Mosques, restaurants and hotels: SAR 10 per case.
- Prices include VAT.
- Payment: cash or debit card on delivery.

The cart has exactly one customer category. Switching category after adding an item requires clearing the current cart. This is validated in the interface, browser cart state and server order endpoint.

## Editing content

- Product catalog and prices: MongoDB through the Admin product editor; `app/lib/catalog.ts`
  is seed/fallback data.
- Arabic/English page copy: files under `app/components/`
- Colors, spacing, responsiveness and animation: `app/globals.css`
- Product images: `public/media/products/`
- Company film: `public/media/video/`
- Order validation: `app/api/orders/route.ts`
- Notification queue/recovery: `app/lib/notification-queue.ts` and `worker/index.ts`
- Notification/deployment variables: `.env.example`

Hiteen 200 ml and 600 ml currently reuse the Hiteen 330 ml photograph and are marked as illustrative images. Replace their `image` paths in `app/lib/catalog.ts` when final photographs arrive.

## Order safety

The server ignores all prices sent by the browser. It validates SKUs, consolidates repeated items, recalculates prices by category, verifies the 10-case minimum and stores immutable price snapshots. An idempotency key prevents accidental duplicate checkout submissions.

Orders are stored before notification jobs are queued. Email or WhatsApp failures are recorded
in the notification outbox and on the order, retried with backoff, and never delete a valid
customer order.

## Quality checks

```bash
npx tsc --noEmit
npm run lint
npm run build
npm test
```
