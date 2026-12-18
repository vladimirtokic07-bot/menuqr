# MenuQR - Your menu, always up-to-date

## Vision
A fast, reliable, and beautiful QR-code digital menu SaaS for cafes and restaurants globally. It replaces printed menus, allowing instant price updates and providing basic guest analytics.

## Target Audience
Independent cafe and restaurant owners who want to modernize their guest experience without technical complexity.

## Core Features (MVP)
1. **Landing Page**: Marketing site explaining the value proposition, features, and pricing.
2. **Guest Menu (`/m/[slug]`)**: Mobile-first, dynamic menu viewed by guests after scanning a QR code. Includes categories, item details (allergens, calories, photos), and a "Call waiter" button.
3. **Owner Dashboard (`/dashboard`)**: Protected route where owners can add, edit, and delete menu items (price, description, visibility, photo), view scan analytics, and download their unique QR code.
4. **Authentication**: Secure login for restaurant owners (via Supabase Auth).
5. **Database**: Supabase PostgreSQL to store businesses, menu items, categories, translations (planned), and scan analytics.

## Implemented State (Phase 4, in progress)
The app is wired to a live Supabase project. Guests and owners see real database rows, not mock data.

Phase 4 tasks `P4-T1` through `P4-T4` are complete (image storage, image upload/replace/remove, add item, delete item). `P4-T5` (guest menu languages EN/ES/FR) and `P4-T6` (docs sync + phase close) are still open in `TASKS.md`.

### Guest experience (public)
- **Landing Page**: Marketing site (value proposition, features, pricing, FAQ).
- **Guest Menu (`/m/[slug]`)**: Mobile-first menu rendered server-side from Supabase - categories, dishes, allergens, calories, badges (vegetarian / spicy / chef's choice), dish photos, search and category filters, and a "Call waiter" button.
- **Deterministic ordering**: Categories and items are ordered by `display_order`, then `name`, then `id`, so ties never reorder after an edit.
- **Not-found state**: Unknown slugs render a friendly 404 page (`app/m/[slug]/not-found.tsx`).
- **Scan tracking**: Every guest menu view hashes the visitor IP with `sha256(ip + SCAN_HASH_SALT)` and records one row in `menu_scans` via the `register_scan()` RPC. Duplicate scans from the same hash within a rolling 24h window are ignored (dedupe inside the function).
- **Languages**: The EN/ES/FR switcher is currently visual only; real translations are planned in `P4-T5`.

### Owner dashboard (authenticated)
- **Authentication**: Email + password sign-in via Supabase Auth at `/login` (`app/login/page.tsx`, `components/login-form.tsx`). Invalid credentials show a user-facing error (no `console.log`).
- **Route protection**: `/dashboard` is guarded server-side (`app/dashboard/layout.tsx`); a logged-out visit redirects to `/login`.
- **Ownership + RLS + grants**: Businesses carry an `owner_id` (nullable FK to `auth.users`, `on delete set null`). Owner RLS policies allow SELECT/UPDATE on `businesses`, `categories`, and `menu_items`, INSERT/DELETE on `menu_items`, and SELECT on `menu_scans`, all scoped to `businesses.owner_id = auth.uid()`. Table-level grants (`update` on businesses/categories/menu_items, `insert`/`delete` on menu_items, `select` on menu_scans to `authenticated`) make those policies reachable. The model is fail-closed: an unlinked business is invisible and immutable to every owner. See `DB.md`.
- **Live dashboard data**: `/dashboard` loads the signed-in owner's business, categories, and items from Supabase (no mock data) - `app/dashboard/page.tsx`, `lib/dashboard.ts`. The MVP assumes one business per owner; the page uses `.maybeSingle()` and shows a clear state when no business is linked.
- **Item editing (server action, double ownership wall)**: The edit dialog updates price, description, and `is_active` through a Server Action (`lib/actions.ts`). The action validates the payload, resolves the owner from the session (never a client-supplied id), rejects foreign items before any write (first wall), scopes the UPDATE by `business_id` (second wall), and relies on RLS as the final wall (never the only one). On success it revalidates `/dashboard` and `/m/[slug]`.
- **Add item**: The dashboard "Add item" dialog creates an item via `createMenuItem` (`lib/actions.ts`). The action validates the payload, resolves the owner from the session, verifies the category belongs to the owner, takes `business_id` from the verified category, and relies on RLS as the final wall. New items start active, unordered (`display_order = 0`), and without an image; an optional photo is uploaded right after creation through `updateItemImage`. Duplicate item names per business return a user-facing error.
- **Delete item**: The dashboard delete dialog confirms the action and calls `deleteMenuItem` (`lib/actions.ts`). The action follows the same BOLA/BFLA layering, scopes the DELETE by `business_id`, and relies on RLS as the final wall. The item's image object is removed best-effort after the row is gone; a cleanup failure is logged, never surfaced as a user error.
- **Item images (Supabase Storage)**: Owners upload, replace, or remove dish photos through the item editor. Uploads go through the `updateItemImage` Server Action into the public `menu-item-images` bucket at `{business_id}/{filename}` (JPG/PNG/WebP, max 2 MB); the public URL is stored in `menu_items.image_url`. Storage policies resolve ownership through `businesses.owner_id = auth.uid()`, so an owner can never write into another owner's folder. A failed UPDATE after a successful upload removes the orphaned object.
- **QR code**: `components/qr-code.tsx` encodes `/m/[slug]` for the current public origin via `window.location.origin` (never a hardcoded localhost URL), with preview and PNG download. The origin is read client-side in an effect so it never breaks server rendering.
- **Analytics**: Six stat cards - total items, active items, scans today, scans last 7 days, total scans, and unique visitors (distinct IP hashes in the 7-day window) - plus a 7-day daily bar chart (`lib/analytics.ts`). All day maths is UTC and calendar-aligned; aggregation happens server-side so raw rows (including `ip_hash`) never reach the browser.
- **Sign-out**: A Server Action (`signOut()` in `lib/actions.ts`) clears the session cookies server-side and redirects to `/login`.

### Planned (Phase 4)
- **`P4-T5` - Guest menu languages (EN/ES/FR)**: Translate item names/descriptions and UI labels, with EN fallback for missing translations. The data model decision (per-language columns vs. a `menu_item_translations` table) is documented in `DB.md` when the task is implemented.
- **`P4-T6` - Docs sync + phase close**: Sync `PRD.md`, `Tech.md`, `DB.md`, and `TASKS.md` with the final Phase 4 state.

## Environment Variables
Both local development (`.env.local`) and the Vercel deployment must define:

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Client + build | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Client + build | Supabase publishable (anon) key |
| `SCAN_HASH_SALT` | Server only | Salt for hashing visitor IPs before storing scan analytics |

`.env.example` documents the three variables with empty placeholders. Copy it to `.env.local` for local development.

### Vercel requirement
These three variables must be set in **Vercel -> Project Settings -> Environment Variables** (not only in `.env.local`). The app fails fast:
- `lib/supabase.ts` throws at import time if `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is missing.
- `app/m/[slug]/page.tsx` throws at module load if `SCAN_HASH_SALT` is missing.

`SCAN_HASH_SALT` intentionally has no `NEXT_PUBLIC_` prefix, so it stays server-side and is never exposed to the browser.
