# Rivantoq

Rivantoq is a café ordering and management web app built with React, Vite, TypeScript and Supabase.

## Current working areas

- Public Rivantoq landing page with English/Hindi language toggle
- Supabase email authentication and owner workspace
- Restaurant, first-branch and dining-table setup
- Guest-facing table QR, digital menu, cart and staff-PIN-protected order submission
- Owner menu tools for categories, photos, availability, selling prices and private preparation costs
- Order dashboard with status updates, Supabase Realtime and a 15-second polling fallback
- Optional browser notifications while the owner dashboard is open
- UPI QR subscription requests with transaction-reference submission and manual Super Admin verification
- Reservation requests and walk-in waitlist management with a public café booking link
- Menu-item option groups, paid add-ons and server-validated guest order customizations
- Café-created promo codes with branch targeting, date windows, minimum order, usage caps and one-use-per-mobile enforcement
- Kitchen display, waiter floor plan, staff invitations, shifts, attendance, leave management and role-scoped staff workspaces
- Customer loyalty points, guest feedback collection and branch-aware business insights

## Still planned / integration-dependent

- Provider-backed AI business assistant and AI-generated menu/marketing content (requires a secured AI provider configuration)
- Automated payment gateway checkout, refunds, settlement reconciliation and full tax workflows; restaurant UPI QR payments still require staff verification
- Paid gift-card issuance and redemption, which must be connected to a real payment and liability ledger before being offered for sale
- Reliable offline order queuing and conflict-safe multi-device synchronization
- Background push notifications and external messaging integrations

Do not represent these integration-dependent capabilities as active until their providers, security controls and end-to-end tests are configured.

## Supabase configuration

Set these Vite environment variables for every build context:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Use only the Supabase publishable/anon key in the browser. Never put a service-role key, database password, or other server secret in frontend environment variables.

## Database migrations

For a new Supabase project, review and apply migrations in numeric order:

1. `0001_initial_schema.sql`
2. `0002_subscription_payment_requests.sql`
3. `0003_super_admin_payment_review.sql`
4. `0004_owner_onboarding.sql`
5. `0005_menu_item_costs_and_storage.sql`
6. `0006_table_qr_foundation.sql`
7. `0007_guest_ordering.sql`
8. `0008_super_admin_cafe_moderation_and_realtime.sql`
9. `0009_restrict_internal_security_definer_rpcs.sql`
10. `0010_version_public_qr_menu_rpcs.sql`
11. `0011_remove_legacy_menu_image_policies.sql`
12. `0012_restore_owner_menu_image_policies.sql`
13. `0013_pos_order_creation.sql`
14. `0014_pos_discounts_and_payments.sql`
15. `0015_table_sessions_and_guest_order_tracking.sql`
16. `0016_secure_session_codes_disable_legacy_pin.sql`
17. `0017_subscription_plan_pricing_update.sql`
18. `0018_restaurant_upi_and_pos_customer_contact.sql`
19. `0019_guest_digital_bills_and_upi_qr.sql`
20. `0020_restrict_pos_rpc_anon_access.sql`
21. `20261211163000_marketing_promotions.sql`
22. `20261211164500_promo_public_usage_rule.sql`
23. `20261211183000_reservations_waitlist.sql`
24. `20261211190000_reservation_branch_indexes.sql`
25. `20261211200000_restaurant_site_branding.sql`

For an existing project, inspect its migration history and schema first. Do not replay `0001_initial_schema.sql` or blindly rerun the entire sequence on a live database. Apply only missing migrations after verifying that equivalent tables, functions and policies are not already present. In particular, `0007_guest_ordering.sql` has already been applied to the current project; do not apply it again just because it appears in this list.

The POS screen supports item search, quantity changes, dine-in/takeaway/delivery, server-validated discounts, manual cash/card/UPI payment records (including split tenders), UPI QR generation from each restaurant's saved UPI ID, customer WhatsApp bill sharing, and printable receipts. Bills and payment records are stored in the database. UPI QR generation does not verify or collect money: staff must independently verify a payment before recording it as paid. Tax configuration, refunds and payment reconciliation remain future work.

### Menu customizations

Owners and managers can add option groups to each menu item, configure required minimum and maximum selections, and define free or paid options such as size, milk choice, toppings or extras. The public QR menu exposes only active guest-safe options. Guest checkout sends option IDs only; a server-side RPC validates that selections belong to the item, checks group limits, calculates add-on prices from the database, and stores a customization snapshot with the order line.

### Guest feedback

Guests can submit one 1–5 star rating and optional comment after their QR order is completed. Feedback is linked to the original order and validated against the table QR token. Owner and manager users can review feedback for their selected branch in Operations → Guest feedback. Each order can receive one feedback submission.

### Installable app and offline shell

Rivantoq now includes a web app manifest and a service worker that caches the app shell and same-origin static assets. Previously opened application routes can fall back to the cached app shell during a connection outage. Authentication, Supabase APIs, bookings, ordering and payment operations remain online-only; the interface displays an offline warning and never reports a queued order as sent. Guest QR carts also preserve quantities, selected menu options, promo code and preparation notes in device-local storage per table QR. A saved cart can be restored after a reload or temporary connection loss; customers must reconnect and deliberately submit the order, so stale prices or duplicate background submissions are avoided. Guest checkout now also uses a server-backed idempotency key: when a network interruption makes the result uncertain, retrying the same unchanged order payload can return the original order rather than creating a second one. This protects retries but does not queue or submit orders while offline. Keyboard focus, forced-colour focus and reduced-motion defaults are included.

### Public restaurant mini-site and website settings
Owners can edit the public café profile from Operations → Website settings: tagline, description, logo, brand colour, public contact details, website and social links, plus the selected branch's public address and phone. These details are rendered on the restaurant mini-site. Café branding updates are owner-only under the existing database policy; branch detail updates follow existing owner/manager branch permissions.


Owners can edit the public café profile from Operations → Website settings: tagline, description, logo, brand colour, public contact details, website and social links, plus the selected branch's public address and phone. These details are rendered on the restaurant mini-site. Café branding updates remain owner-only under the existing database policy; branch details follow the branch manager permissions.


Every approved café can share a public website URL at `?cafe=<cafe-slug>`. The page shows the restaurant profile, available branches, branch-specific public menu, dish photos and search/category filters, plus a reservation link. Owners can copy the website URL from Operations → Reservations & waitlist. The mini-site is menu and discovery only; placing an order still requires a valid active table QR session.

### Creative Studio

Owners can create branded café promotion posters in portrait, square or story format, using a real active promo from their offers list or a general café message. The studio generates a downloadable 1080px-wide PNG and a ready-to-copy social caption. It is a deterministic template tool, not a provider-backed AI image generator.

### Promotions and discount codes

Owners/managers can create percentage or fixed-amount promo codes, target a branch or all branches, set start/end times, minimum order, maximum discount and redemption cap, and optionally limit each code to one redemption per mobile number. Public mini-sites and QR menus show active offers. Guest checkout validates the promo, calculates the discount and records the redemption in one database transaction. The browser never supplies the discount amount. Phone numbers are hashed before being stored in the promo redemptions ledger. Payment settlement remains separate: a promo discount changes the order total, not payment verification.

### Reservations and walk-in waitlist

Owners can copy a public booking URL from Operations → Reservations & waitlist. Guests can submit a reservation request or join the café's walk-in waitlist without creating an account. Requests are branch-scoped, protected by owner/manager RLS, validated by database RPCs, and throttled by phone number. A reservation is a request—not a confirmed booking—until café staff manually confirms it. Rivantoq does not currently send automatic SMS, WhatsApp or email confirmations.

The first Super Admin must be added to `public.super_admins` by a trusted project administrator using the Supabase SQL Editor. Do not expose an administrative key in the app.

### Public QR menu functions

The guest page calls:

- `get_public_table_info(p_token)`
- `get_public_cafe_menu(p_slug)`

Their verified live definitions are versioned in `0010_version_public_qr_menu_rpcs.sql`. The table lookup accepts a full QR token and returns only restaurant, branch and table labels. The public menu RPC returns guest-facing menu data only; it does not return preparation costs or profit details.

## Local development

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
```

The static production files are generated in `dist/`.

## Deployment

Rivantoq is deployed from the GitHub `main` branch using GitHub Pages. The production build runs `npm run build` and publishes the Vite `dist` directory. Feature branches are validated before merging; the production site updates only after the deployment workflow succeeds.

The frontend is static. Supabase continues to provide authentication and database services. A custom domain can be connected later without moving the backend.

## Operational checks before launch

- Confirm the public QR RPC definitions and database migration state.
- Test owner restaurant creation, approval and table QR generation using an authorized account.
- Test menu create/edit/availability and photo upload with owner RLS.
- Test one complete guest order with an active table and a staff-issued PIN.
- Confirm order status updates and Realtime/polling notifications.
- Test the subscription request and Super Admin review flow using a test payment record; never approve a real payment without independently verifying the transaction.
- Test fresh QR scans against the current production domain after the production deploy.

The guest-order and owner-order code paths are implemented, but a successful frontend build does not prove these live database flows have passed. Browser alerts require the dashboard to remain open. Subscription checkout is not an automated payment gateway: a Super Admin must verify payment before activation.

## Brand

Emerald `#059669`, cream `#F5EBD8`, charcoal `#292524`.

## Phase 2 — POS & Billing

- Owner workspace POS with branch-aware menu search, cart controls, order types and customer notes.
- Atomic database order creation recalculates menu prices and discounts server-side.
- Manual cash/card/UPI payment ledger supports partial and split tender entries, with balance-due checks and owner/manager authorization.
- Printable bill/receipt view. No automated payment gateway, tax engine, refunds or settlement reconciliation yet.


## Table sessions and guest order tracking

- Owner/manager starts or ends a table session from Tables & QR setup.
- Each active session has one six-digit code. The static table QR page displays that code automatically while the session is active; ending the session invalidates it.
- Customers can place multiple orders during the same active table session without requesting a new code for every order.
- After placing an order, the guest page polls a QR-token-scoped status RPC and shows the order timeline through confirmation, preparation, ready, served and completion.
- The legacy one-time PIN issuer is disabled. The public session code is intentionally visible only to a visitor holding that table's unguessable QR token; anyone with a copy of the table QR can order while the session is open.


## Restaurant UPI and customer bills

- Each restaurant owner can save a restaurant-specific UPI ID in the owner workspace.
- POS bill creation includes a payment-mode choice (cash, UPI or card). UPI bills display a QR for the exact outstanding bill amount; cash bills do not display a QR.
- POS bills are saved as orders and item snapshots in the owner's Rivantoq order records. An optional customer phone number enables a prefilled WhatsApp bill message; the owner must review and send it.
- For table QR orders, the customer sees an itemized digital bill and can choose UPI QR or cash at the counter after the order is marked completed.
- UPI QR codes only initiate a payment in the customer's UPI app. Rivantoq does not receive payment confirmation automatically; restaurant staff must verify the transaction and record the payment.


### Reliable checkout retry and service worker

The customer checkout retry RPC stores a random request ID, the hash of the submitted order payload, and the resulting order ID in a private RLS-enabled table. Reusing the same request ID with the same payload returns the original order; reusing it with different cart details is rejected. The request ledger is not readable or writable through the browser's table API. This is duplicate-submit protection for uncertain network responses, not a background offline order queue.

The service worker uses a network-first strategy for same-origin app assets so a returning online visitor receives the current build, while previously cached files remain available as a fallback during outages. Authentication, Supabase APIs, checkout and payments stay network-only. It can render a validated same-origin Web Push notification and handle notification clicks, but background delivery is not active until a server-side sender and VAPID keys are configured.
