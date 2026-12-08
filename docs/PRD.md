# MenuQR — Your menu, always up-to-date

## Vision
A fast, reliable, and beautiful QR-code digital menu SaaS for cafes and restaurants globally. It replaces printed menus, allowing instant price updates and providing basic guest analytics.

## Target Audience
Independent cafe and restaurant owners who want to modernize their guest experience without technical complexity.

## Core Features (MVP)
1. **Landing Page**: Marketing site explaining the value proposition, features, and pricing.
2. **Guest Menu (`/m/[slug]`)**: Mobile-first, dynamic menu viewed by guests after scanning a QR code. Includes categories, item details (allergens, calories), and a "Call waiter" button.
3. **Owner Dashboard (`/dashboard`)**: Protected route where owners can edit menu items (price, description, visibility), view scan analytics, and download their unique QR code.
4. **Authentication**: Secure login for restaurant owners (via Supabase Auth).
5. **Database**: Supabase PostgreSQL to store businesses, menu items, categories, and scan analytics.

## Implemented State (Phase 3)
The app is wired to a live Supabase project. Guests and owners see real database rows, not mock data.

### Guest experience (public)
- **Landing Page**: Marketing site (value proposition, features, pricing, FAQ).
- **Guest Menu (`/m/[slug]`)**: Mobile-first menu rendered server-side from Supabase — categories, dishes, allergens, calories, badges (vegetarian / spicy / chef's choice), search and category filters, and a "Call waiter" button.
- **Deterministic ordering**: Categories and items are ordered by `display_order`, then `name`, then `id`, so ties never reorder after an edit.
- **Not-found state**: Unknown slugs render a friendly 404 page (`app/m/[slug]/not-found.tsx`).
- **Scan tracking**: Every guest menu view hashes the visitor IP with `sha256(ip + SCAN_HASH_SALT)` and records one row in `menu_scans` via the `register_scan()` RPC. Duplicate scans from the same hash within a rolling 24h window are ignored (dedupe inside the function).

### Owner dashboard (authenticated)
- **Authentication**: Email + password sign-in via Supabase Auth at `/login` (`app/login/page.tsx`, `components/login-form.tsx`). Invalid credentials show a user-facing error (no `console.log`).
- **Route protection**: `/dashboard` is guarded server-side (`app/dashboard/layout.tsx`); a logged-out visit redirects to `/login`.
- **Ownership + RLS + grants**: Businesses carry an `owner_id` (nullable FK to `auth.users`, `on delete set null`). Owner RLS policies allow SELECT/UPDATE on `businesses`, `categories`, and `menu_items`, and SELECT on `menu_scans`, all scoped to `businesses.owner_id = auth.uid()`. Table-level grants (`update` on businesses/categories/menu_items, `select` on `menu_scans` to `authenticated`) make those policies reachable. The model is fail-closed: an unlinked business is invisible and immutable to every owner. See `DB.md`.
- **Live dashboard data**: `/dashboard` loads the signed-in owner's business, categories, and items from Supabase (no mock data) — `app/dashboard/page.tsx`, `lib/dashboard.ts`.
- **Item editing (server action, double ownership wall)**: The edit dialog updates price, description, and `is_active` through a Server Action (`lib/actions.ts`). The action validates the payload, resolves the owner from the session (never a client-supplied id), rejects foreign items before any write (first wall), scopes the UPDATE by `business_id` (second wall), and relies on RLS as the final wall (never the only one). On success it revalidates `/dashboard` and `/m/[slug]`. There is no create/delete — editing only.
- **QR code**: `components/qr-code.tsx` encodes `/m/[slug]` for the current public origin via `window.location.origin` (never a hardcoded localhost URL), with preview and PNG download. The origin is read client-side in an effect so it never breaks server rendering.
- **Analytics**: Four stat cards — scans today, scans last 7 days, total scans, and unique visitors — plus a 7-day daily bar chart (`lib/analytics.ts`). All day maths is UTC and calendar-aligned; aggregation happens server-side so raw rows (including `ip_hash`) never reach the browser.
- **Sign-out**: A Server Action (`signOut()` in `lib/actions.ts`) clears the session cookies server-side and redirects to `/login`.

## Environment Variables
Both local development (`.env.local`) and the Vercel deployment must define:

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Client + build | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Client + build | Supabase publishable (anon) key |
| `SCAN_HASH_SALT` | Server only | Salt for hashing visitor IPs before storing scan analytics |

### Vercel requirement
These three variables must be set in **Vercel → Project Settings → Environment Variables** (not only in `.env.local`). The app fails fast:
- `lib/supabase.ts` throws at import time if `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is missing.
- `app/m/[slug]/page.tsx` throws at module load if `SCAN_HASH_SALT` is missing.

`SCAN_HASH_SALT` intentionally has no `NEXT_PUBLIC_` prefix, so it stays server-side and is never exposed to the browser.