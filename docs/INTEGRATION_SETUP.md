# Rivantoq integration setup

## AI Business Copilot
The authenticated Edge Function is deployed as `rivantoq-ai-copilot`. It checks the caller's Supabase session, active café membership, owner/manager role, and optional branch membership before making an AI request.

Required Supabase Edge Function secret:
- `OPENAI_API_KEY` — set by the eligible business owner in the Supabase Dashboard under Edge Functions → Secrets. Never add this value to GitHub, this repository, browser code, or chat.

Optional secret:
- `RIVANTOQ_AI_MODEL` — model name approved for the provider account. Defaults to `gpt-4o-mini`.

The website does not accept, display, or store the provider key. Until the server secret exists, the function returns a clear setup message rather than pretending AI is active.

## Provider-backed features not activated in this release
Live card/UPI payment processing, automatic refunds/settlement, WhatsApp/SMS delivery, delivery-provider dispatch, and background Web Push need eligible business accounts, provider selection, verified webhooks, consent handling, and server-side credentials. Do not put those secrets in client-side Vite variables. These are not represented as active integrations by this release.

## Currency and accounting
Order values in the current database are stored as INR paise. A currency label change is not currency conversion. International processing needs separate currency-aware pricing, tax, refund, settlement, and reconciliation design before accepting transactions.

## Operations and backups
Use the managed database backup/restore controls and test restores before relying on a backup. A dashboard label alone is not a backup.
