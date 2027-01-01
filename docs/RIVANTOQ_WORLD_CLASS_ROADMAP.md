# Rivantoq World-Class Product Roadmap

This roadmap captures the full product scope requested for Rivantoq. It is an implementation plan, not a claim that every item is already available. Features must be marked available only after their frontend, backend, authorization, tests, and operational dependencies are complete.

## Product principles

- Keep the product name Rivantoq; BrewOS is only the legacy repository identifier.
- Preserve existing customer ordering, table QR/session PIN, waiter calls, owner isolation, menu tools, POS, bills, UPI records, subscriptions, and current pricing.
- Do not reintroduce inventory/ingredient management; it was explicitly removed from scope.
- Never ship decorative controls that imply an action works when it does not.
- Enforce restaurant/branch ownership in database policies and server-side functions, not only in the UI.
- Use consent and data minimisation for customer profiles, messaging, loyalty, and cross-restaurant identity.
- AI outputs are recommendations with explanations and confidence, never automatic financial or pricing changes.
- Keep the app usable on mobile, tablet, desktop, low bandwidth, and reduced-motion settings.

## Existing capability baseline to preserve and verify

The current repository already contains code for Supabase email authentication, owner onboarding, café/branch/table setup, public QR menus, cart/order submission, guest order tracking, waiter calls, menu management, owner order management, POS billing, split/manual payment records, UPI QR display, digital bills, staff roles/invites, kitchen and waiter operations, shifts, attendance, sales analytics, loyalty points, and subscription payment review. Each workflow still needs live-environment end-to-end verification; a successful frontend build alone is not proof of live functionality.

## A. Customer experience

1. Advanced dish customisation: sizes, variants, add-ons, modifiers, spice preference, dietary labels, item availability, and validated price changes.
2. Smart menu assistant: answer questions only from the selected restaurant's published menu, with allergen and availability caveats.
3. Personalised recommendations: popular, similar, vegetarian, spicy, and budget-filtered dishes; disclose why each item is suggested.
4. Live order journey: placed, accepted, preparing, ready, served, completed, and cancelled states with timestamps and accessible status announcements.
5. Customer account and order history: optional account, receipts, repeat order, privacy controls, and account deletion request workflow.
6. Loyalty wallet: points ledger, earn/redeem rules, expiry disclosure, rewards, birthday offers, and abuse prevention.
7. Reservations: table capacity, time slots, party size, confirmation, cancellation, reminders, and staff-managed availability.
8. Digital waitlist: queue position, estimated wait range, opt-in notifications, check-in, and no-show handling.
9. Feedback and reviews: private feedback, public review links, moderation, and owner response workflow.
10. Gift cards and vouchers: issuance, balance ledger, redemption, expiry terms, refunds, and fraud safeguards.
11. Customer language selection and accessible ordering.
12. Optional customer-facing payment integrations only after provider onboarding, webhook signature validation, refunds, and reconciliation are implemented.

## B. Restaurant operations

1. Kitchen display: station routing, order priority, elapsed-time indicators, bump/recall, sound controls, and preparation notes.
2. Waiter workspace: assigned tables, call queue, order handoff, table service state, and response-time reporting.
3. Visual floor plan: accessible 2D table map first; drag/drop positions, capacity, sections, occupancy, reservations, and live order status. 3D is an optional visual layer, not a dependency for core operations.
4. Staff operations: role-based permissions, shifts, attendance, leave, task checklists, and auditable manager approvals.
5. POS improvements: cash/card/UPI split tender, balance due, discounts, taxes configured per jurisdiction, refunds/void approvals, cash drawer close, and reconciliation.
6. Multi-branch management: branch-specific menus, staff, tax settings, pricing, reports, and consolidated owner view.
7. Offline resilience: local pending queue, clear offline indicator, idempotent sync, conflict resolution, and no false payment confirmation.
8. Receipts and bills: polished branded PDF/image/print views, itemised taxes/discounts, QR/payment instructions, and accessible text receipt.
9. Audit trail: immutable records for sensitive bill edits, refunds, staff permission changes, and subscription actions.
10. Operational alerts: overdue orders, unacknowledged waiter calls, low connectivity, and failed sync.

## C. AI and intelligence

1. Rivantoq Business Assistant: natural-language questions over only the signed-in owner's authorised business data.
2. Sales forecasting: historical trend-based projections with confidence ranges, assumptions, and minimum-data thresholds.
3. Menu description assistant: draft descriptions from owner-provided ingredients and attributes; owner approval required.
4. Offer suggestions: explain the sales pattern behind each suggested campaign; owner approves before publication.
5. Review analyser: summarise themes and recurring issues without exposing personal customer data.
6. Menu performance insights: compare popularity and contribution using validated cost data; label incomplete cost data.
7. Smart operational recommendations: highlight staffing/order bottlenecks without making employment decisions.
8. AI safety and privacy: no cross-café data access, prompt injection isolation, data retention controls, and no training on private customer data without explicit valid consent.

## D. Growth and marketing

1. Creative Studio: branded campaign posters, social tiles, captions, and offer templates with editable text and licensed/owner-supplied imagery.
2. Restaurant mini-site builder: public profile, menu, hours, location, booking links, SEO metadata, and theme controls.
3. Referral programme: attribution, reward ledger, abuse checks, and clear terms.
4. WhatsApp/email/SMS notifications: opt-in records, template approval where required, unsubscribe handling, delivery status, and provider costs.
5. Campaign analytics: delivery, clicks, redemptions, and attributable sales where measurable.
6. Customer segments: opt-in based on order patterns, with export/delete controls and limits on sensitive inference.
7. Cross-restaurant Guest Passport: explicitly opt-in identity and loyalty only; each restaurant sees only its own permitted records and customers can revoke consent.

## E. International readiness and accessibility

1. Translation framework for English, Hindi, and additional owner-selected languages.
2. Currency configuration per restaurant/branch with correct minor-unit handling and formatted receipts.
3. Locale-aware date, time, number, tax, and address formats.
4. Accessibility: keyboard navigation, semantic labels, screen-reader announcements, contrast, scalable text, and reduced motion.
5. Time-zone-aware reservations, shifts, and reports.
6. Region-specific tax/payment support only after legal and provider requirements are reviewed.

## F. Platform quality, security, and reliability

1. Authentication recovery: password reset, email verification, clear login errors, session refresh, and safe sign-out.
2. Tenant isolation: test every table, RPC, storage bucket, and export against cross-owner access.
3. Permission matrix: owner, manager, cashier, waiter, kitchen, and staff with least privilege.
4. Rate limiting and abuse controls for public QR endpoints, waiter calls, reservations, reviews, and invitations.
5. Backups, restore drills, retention rules, and incident response.
6. Monitoring: error reporting, failed job/sync alerts, uptime checks, and privacy-safe logs.
7. Automated tests: unit, database/RLS, integration, and browser end-to-end critical flows.
8. Performance: image optimisation, pagination, query budgets, caching where safe, and low-bandwidth mode.
9. Security review before every production release; no service-role secrets in browser code.
10. Data export and deletion workflows appropriate to customer and restaurant records.

## Delivery sequence

### Release 1 — Stabilise and verify current product
- Diagnose and fix the reported login problem.
- Verify password reset/email verification and account session handling.
- Run owner-vs-owner and staff-role isolation tests.
- Verify QR ordering, active table code, order updates, waiter calls, POS, payment records, bill sharing, and subscription review.
- Fix broken workflows before adding new complexity.

### Release 2 — Finish core service operations
- Complete kitchen display and waiter floor workflows.
- Improve 2D floor plan and table assignment.
- Complete receipt/bill presentation and operational alerts.
- Add reservation and waitlist foundations.

### Release 3 — Customer retention
- Advanced modifiers and menu filtering.
- Customer history, loyalty wallet, feedback, vouchers, and gift cards.
- Consent-based notification preferences.

### Release 4 — AI and growth
- Business Assistant with read-only, tenant-scoped queries.
- Menu writing, review summaries, forecasting, and owner-approved offer suggestions.
- Creative Studio and restaurant mini-site.

### Release 5 — Scale and internationalise
- Multi-language and multi-currency support.
- Offline-safe workflows and sync.
- Multi-branch reporting and integrations.
- Cross-restaurant Guest Passport only after consent and privacy review.

## Release acceptance checklist

A feature is not complete until:
- Its user flow works on mobile, tablet, and desktop.
- Empty, loading, error, success, and offline states are handled.
- Data is persisted and validated on the server/database.
- RLS and permissions prevent cross-tenant access.
- Important actions are auditable and idempotent where appropriate.
- Automated tests cover success and failure cases.
- Documentation and the public feature-status labels match reality.
- Production deployment and live smoke tests pass.

## Explicit exclusions and cautions

- Inventory/ingredient management remains out of scope unless the product owner explicitly changes that decision.
- Do not claim automated UPI/payment confirmation when the app only displays a QR or stores a manually verified payment record.
- Do not call rule-based summaries "AI" or present forecasts as guaranteed.
- Do not expose private customer data across restaurants.
- Do not advertise roadmap items as available until acceptance criteria pass.
