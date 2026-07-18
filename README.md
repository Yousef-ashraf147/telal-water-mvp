# Telal Water storefront

Arabic-first bilingual ordering website for Telal Water, Rode Water and Hiteen Water. The site includes category-specific pricing, a persistent guest cart, a 10-case minimum, free delivery, guest checkout, MongoDB Atlas order storage, and email/WhatsApp notifications.

## Run locally

Requirements: Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

The local preview uses `ORDER_DEMO_MODE=true` from the ignored `.env.local` file. Demo checkout validates the complete order but does not write to MongoDB or send notifications.

## Production configuration

Copy `.env.example` into your deployment environment and provide real values. Do not commit secrets.

- `MONGODB_URI`: MongoDB Atlas connection string.
- `MONGODB_DB`: database name; defaults to `telal_water`.
- `RESEND_API_KEY`: transactional email key.
- `ORDER_NOTIFICATION_EMAIL`: internal recipient for new orders; currently `yramzy@sumerge.com`.
- `EMAIL_FROM`: verified sending address on the deployed domain.
- `WHATSAPP_PHONE_NUMBER_ID`: Meta WhatsApp Business Platform sender ID.
- `WHATSAPP_ACCESS_TOKEN`: permanent system-user token.
- `WHATSAPP_NOTIFICATION_TO`: internal recipient, currently `966560782897`.
- `WHATSAPP_TEMPLATE_NAME`: approved Arabic utility template.
- `WHATSAPP_GRAPH_VERSION`: active Graph API version configured in Meta.
- `ORDER_DEMO_MODE`: must be `false` or omitted in production.

The WhatsApp template expects eight body parameters in this order: order number, category, customer name, mobile, address, location link, item summary, and total.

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

- Product catalog and prices: `app/lib/catalog.ts`
- Arabic/English page copy: files under `app/components/`
- Colors, spacing, responsiveness and animation: `app/globals.css`
- Product images: `public/media/products/`
- Company film: `public/media/video/`
- Order validation and notifications: `app/api/orders/route.ts`
- Notification/deployment variables: `.env.example`

Hiteen 200 ml and 600 ml currently reuse the Hiteen 330 ml photograph and are marked as illustrative images. Replace their `image` paths in `app/lib/catalog.ts` when final photographs arrive.

## Order safety

The server ignores all prices sent by the browser. It validates SKUs, consolidates repeated items, recalculates prices by category, verifies the 10-case minimum and stores immutable price snapshots. An idempotency key prevents accidental duplicate checkout submissions.

Orders are stored before notifications are attempted. Email or WhatsApp failures are recorded on the order and do not delete a valid customer order.

## Quality checks

```bash
npx tsc --noEmit
npm run lint
npm run build
npm test
```
