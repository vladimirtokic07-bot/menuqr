# MenuQR - Task Board

Scope: Phase 2 (database integration), Phase 3 (owner dashboard & analytics), Phase 4 (images & languages).

Legend: [ ] todo | [x] done
Rule: one task in progress at a time. Loop per task: spec -> plan -> review -> act -> verify -> commit.

## [X] T1 - Env guard for Supabase client
Goal: fail fast with a clear error if env vars are missing.
Files: lib/supabase.ts
Verify: dev server starts; with a var removed locally, error message is clear.
Commit: fix: add env validation to supabase client

## [x] T2 - Live connection audit
Goal: prove guest read works and guest write is blocked.
Files: none (terminal checks only)
Verify: GET menu_items -> HTTP 200 with 6 rows; POST menu_items -> HTTP 401/403.
Commit: none

## [x] T3 - Guest menu live data
Goal: /m/[slug] renders categories and dishes from Supabase.
Files: app/m/[slug]/page.tsx, components/guest-menu-view.tsx (new), lib/format.ts (new)
Verify: /m/olive-salt shows 6 dishes grouped by category; changing a price in
Supabase Table Editor shows the new price after browser refresh.
Commit: feat: load guest menu from supabase

## [x] T4 - Unknown slug handling
Goal: friendly not-found page for unknown slugs.
Files: app/m/[slug]/page.tsx, app/m/[slug]/not-found.tsx (new)
Verify: /m/does-not-exist renders friendly message with HTTP 404.
Commit: feat: add not-found state for guest menu

## [x] T5 - Scan tracking
Goal: each guest menu view inserts one row into menu_scans.
Files: app/m/[slug]/page.tsx
Verify: after 2 page visits, menu_scans row count grows by 2.
Commit: feat: track guest menu scans

## [x] T6 - Docs sync and phase close
Goal: update DB.md and PRD.md to reflect live integration; close Phase 2.
Files: docs/DB.md, docs/PRD.md, docs/TASKS.md
Verify: docs match reality; all tasks checked.
Commit: docs: sync specs after phase 2

---

## Phase 3: Owner dashboard & analytics

Legend: [ ] todo | [x] done
Rule: one task in progress at a time. Loop per task: spec -> plan -> review -> act -> verify -> commit.
Board rules (same as Phase 2): per task Goal / Files / Verify / Commit; English only; strict scope; agent never pushes; checkboxes updated by human only.
Manual steps live inside each task's Goal; the human runs them in the Supabase dashboard / SQL editor.
Standing rules (see `Agent.md` for the full list): explicit-path commits (never `git add -A`), no history surgery without review, BOLA/BFLA checklist on every write path, no silent failures.

OUT OF SCOPE for Phase 3: image uploads, multi-tenant onboarding, payments, i18n, chart libraries.

## [x] P3-T1 - Owner auth foundation
Goal: add Supabase Auth (email+password), a /login page, and auth helpers. Manual step: create one demo owner user in the Supabase dashboard.
Files: package.json (add @supabase/ssr), lib/supabase.ts (add server + client auth helpers), app/login/page.tsx (new), components/login-form.tsx (new)
Verify: /login renders; signing in with the demo owner redirects to /dashboard; invalid credentials show a user-facing error (no console.log).
Commit: feat: add owner auth foundation

## [x] P3-T2 - Ownership + protection
Goal: add businesses.owner_id, owner RLS policies for businesses/categories/menu_items (SELECT + UPDATE) and menu_scans (SELECT for the owner via businesses.owner_id = auth.uid()), plus a server-side guard that redirects /dashboard to /login when there is no session. Manual step: link the demo owner uuid to the olive-salt business.
Files: docs/seed.sql (owner_id column + owner RLS policies), lib/auth.ts (session helper), app/dashboard/layout.tsx (new)
Verify: logged-out visit to /dashboard redirects to /login; the owner can read and update their own business, category, and menu_item rows; the owner can read only their own menu_scans; the owner cannot read or update another owner's rows.
Commit: feat: add ownership model and dashboard route protection

## [x] P3-T3 - Dashboard live data
Goal: replace the mock dashboard with real categories/items fetched via the owner session; fix the 2 pre-existing TS errors in app/dashboard/page.tsx as part of the rewrite.
Files: app/dashboard/page.tsx (rewrite)
Verify: /dashboard renders Olive & Salt categories/items from Supabase; typecheck/build passes with no TS errors.
Commit: feat: load dashboard data from supabase

## [x] P3-T4 - Item editing
Goal: edit price/description/is_active from the dashboard via a server action; the guest menu reflects changes after refresh.
Files: app/dashboard/page.tsx, lib/actions.ts (new server action)
Verify: changing a price in the dashboard shows the new price on /m/olive-salt after refresh; toggling is_active hides the item from the guest menu.
Commit: feat: edit menu items from dashboard

## [x] P3-T5 - QR code
Goal: generate a QR code for /m/[slug] using qrcode.react, encoded from the current public origin via window.location.origin (never a hardcoded localhost URL), with preview + download.
Files: package.json (add qrcode.react), components/qr-code.tsx (new), app/dashboard/page.tsx
Verify: dashboard shows a QR for olive-salt; scanning it with a phone opens the live menu; the download button exports an image.
Commit: feat: add qr code preview and download

## [x] P3-T6 - Analytics
Goal: add stat cards for scans today / last 7 days / total / unique ip_hash (no chart library).
Files: app/dashboard/page.tsx, lib/analytics.ts (new)
Verify: each card shows the correct count based on menu_scans rows.
Commit: feat: add scan analytics stat cards

## [x] P3-T7 - Docs sync + cleanup
Goal: make menu ordering deterministic (append `.order("name").order("id")` tie-breakers after `.order("display_order")` on the guest and dashboard category/item queries), then sync PRD/Tech/Agent/TASKS/DB to the final Phase 3 state (ownership+RLS+grants, dashboard live data, item editing via server actions with the double ownership wall, QR via `window.location.origin`, analytics with 4 metrics in UTC aggregated server-side, sign-out, standing rules) and widen `.gitignore` to `.env*` while keeping `!.env.example`.
Files: app/m/[slug]/page.tsx, app/dashboard/page.tsx, docs/PRD.md, docs/Tech.md, docs/Agent.md, docs/TASKS.md, docs/DB.md, .gitignore
Verify: `pnpm test` green, `tsc --noEmit` 0 errors, `pnpm build` exit 0; editing an item price keeps the guest and dashboard order identical before/after; docs match the code.
Commit: `fix: make menu ordering deterministic` / `docs: sync specs after phase 3` / `chore: ignore all dotenv files`

---

## Phase 4: Images & languages

Legend: [ ] todo | [x] done
Rule: one task in progress at a time. Loop per task: spec -> plan -> review -> act -> verify -> commit.
Board rules (same as Phase 3): per task Goal / Files / Verify / Commit; English only; strict scope; checkboxes updated by human only.
Manual steps live inside each task's Goal; the human runs them in the Supabase dashboard / SQL editor.
Standing rules (see `Agent.md` for the full list): explicit-path commits (never `git add -A`), no history surgery without review, BOLA/BFLA checklist on every write path, no silent failures.
Push rule (user grant, 2026-12-14): the user has authorized the agent to run `git push` after each committed task. This grant is NOT written into `Agent.md`; the standing "agent never pushes" rule there stays as-is for any future session without an explicit grant.

OUT OF SCOPE for Phase 4: image optimization pipeline, auto-translation, payments, multi-tenant onboarding, chart libraries.

## [x] P4-T1 - Storage bucket + policies for item images
Goal: create a public Supabase Storage bucket `menu-item-images` (idempotent, 2 MB limit, jpg/png/webp). Public read for guests; authenticated owners may upload/delete ONLY inside their own business folder (`{business_id}/...`) via storage policies that resolve ownership through `businesses.owner_id = auth.uid()` (BOLA checklist). Update DB.md with the storage model. Manual step: run seed.sql in the Supabase SQL editor.
Files: docs/seed.sql (bucket + storage policies), docs/DB.md (storage section)
Verify: in Supabase SQL editor, seed.sql re-runs without errors; storage.objects policies exist for `menu-item-images` (SELECT for all, INSERT/DELETE for authenticated owners scoped to `{business_id}/` paths); another owner cannot write into this owner's folder.
Commit: feat: add storage bucket for menu item images

## [x] P4-T2 - Image upload/replace/remove in dashboard
Goal: in the item editor, upload a new image (replaces `image_url`), or remove it. Upload goes to `menu-item-images/{business_id}/` and stores the public URL in `menu_items.image_url`. Client-side size/type guard (<= 2 MB, jpg/png/webp); user-facing error on failure (no silent failures). Resolution of the item's business_id stays server-side (session-scoped client, never the payload).
Files: components/edit-item-dialog.tsx, lib/actions.ts, lib/image-upload.ts (new)
Verify: new image appears on /dashboard and /m/olive-salt after refresh; remove clears the image everywhere; oversized/wrong-type file shows a user-facing error.
Commit: feat: upload and remove menu item images from dashboard

## [x] P4-T3 - Add new menu item (with image)
Goal: "Add item" flow in the dashboard: name, category, price, description, badges, allergens, calories, optional image. Server action follows the BOLA/BFLA checklist (validate -> session owner -> ownership -> scoped insert -> RLS last wall).
Files: lib/actions.ts (createMenuItem), lib/item-create.ts (new), components/add-item-dialog.tsx (new), app/dashboard/page.tsx, components/dashboard-view.tsx
Verify: new item shows in dashboard and guest menu after refresh; item lands in the chosen category; anonymous calls are rejected.
Commit: feat: add menu items from dashboard

## [x] P4-T4 - Delete menu item
Goal: delete action with a confirm step; guest menu hides the item after refresh. BOLA checklist on the delete path.
Files: lib/actions.ts (deleteMenuItem), components/dashboard-view.tsx
Verify: item disappears from dashboard and guest menu; deleting another owner's item is rejected server-side.
Commit: feat: delete menu items from dashboard

## [x] P4-T5 - Guest menu languages (EN/ES/FR)
Goal: make the design's EN/ES/FR switcher real. Spec first: choose between per-language columns (name_en/name_es/name_fr) and a `menu_item_translations` table; document the decision in DB.md. UI labels (search placeholder, allergens, nutrition, empty states) translate too. Default language EN; missing translations fall back to EN.
Files: docs/DB.md, docs/seed.sql, app/m/[slug]/page.tsx, components/guest-menu-view.tsx, lib/i18n.ts (new)
Verify: switching language shows translated item names/descriptions and UI labels; fallback works for untranslated items; deterministic ordering unchanged.
Commit: feat: translate guest menu (en/es/fr)

## [ ] P4-T6 - Docs sync + phase close
Goal: sync PRD.md/Tech.md/DB.md/TASKS.md with the final Phase 4 state (images, add/delete, languages). Close the phase.
Files: docs/PRD.md, docs/Tech.md, docs/DB.md, docs/TASKS.md
Verify: `pnpm test` green, `tsc --noEmit` 0 errors, `pnpm build` exit 0; docs match the code.
Commit: docs: sync specs after phase 4