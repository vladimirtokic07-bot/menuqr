# MenuQR - Database Schema (Supabase)

All timestamps are `timestamptz` (UTC), matching `docs/seed.sql`.

## Tables

### 1. `businesses`
- `id` (uuid, primary key)
- `name` (text, e.g., "Olive & Salt")
- `slug` (text, unique, e.g., "olive-salt")
- `owner_id` (uuid, nullable, foreign key -> auth.users.id, `on delete set null`)
- `created_at` (timestamptz, default now())

### 2. `categories`
- `id` (uuid, primary key)
- `business_id` (uuid, foreign key -> businesses.id)
- `name` (text, e.g., "Appetizers")
- `display_order` (int)

### 3. `menu_items`
- `id` (uuid, primary key)
- `business_id` (uuid, foreign key -> businesses.id)
- `category_id` (uuid, foreign key -> categories.id)
- `name` (text, e.g., "Whipped Ricotta")
- `description` (text)
- `price_cents` (int, e.g., 1200 for $12.00)
- `display_order` (int, default 0)
- `is_active` (boolean, default true)
- `is_vegetarian` (boolean, default false)
- `is_spicy` (boolean, default false)
- `is_chef_choice` (boolean, default false)
- `allergens` (text array, e.g., ['Sesame', 'Dairy'])
- `calories` (int, nullable)
- `image_url` (text, nullable)
- `created_at` (timestamptz, default now())

### 4. `menu_item_translations` (P4-T5)
- `id` (uuid, primary key)
- `menu_item_id` (uuid, foreign key -> menu_items.id, `on delete cascade`)
- `language` (text, check `in ('en', 'es', 'fr')`)
- `name` (text)
- `description` (text, nullable)

English is the default language and lives on `menu_items.name` / `menu_items.description`; this table stores the ES/FR overrides. Missing translations fall back to English in app code (`lib/i18n.ts`), never in the database. Category names are not translated in P4-T5, and translation management from the dashboard is out of scope for this phase (rows are managed by `docs/seed.sql`).

### 5. `menu_scans` (Analytics)
- `id` (uuid, primary key)
- `business_id` (uuid, foreign key -> businesses.id)
- `scanned_at` (timestamptz, default now())
- `ip_hash` (text, anonymized)

## Unique Indexes
- `businesses_slug_key` — unique on `businesses(slug)`
- `categories_business_name_key` — unique on `categories(business_id, name)`
- `menu_items_business_name_key` — unique on `menu_items(business_id, name)`
- `menu_item_translations_item_language_key` — unique on `menu_item_translations(menu_item_id, language)`

## Owner Lookup Index
- `businesses_owner_id_idx` — non-unique index on `businesses(owner_id)` (speeds up the owner RLS checks)

## Row Level Security (RLS)
RLS is enabled on all five tables.

### Public (anon) policies
| Table | Policy | Command | Rule |
| --- | --- | --- | --- |
| `businesses` | `public_read_businesses` | SELECT | `using (true)` |
| `categories` | `public_read_categories` | SELECT | `using (true)` |
| `menu_items` | `public_read_menu_items` | SELECT | `using (true)` |
| `menu_item_translations` | `public_read_menu_item_translations` | SELECT | `using (true)` |
| `menu_scans` | `public_insert_scans` | INSERT | `with check (true)` |

Guests (anon role) can read the menu and its translations and insert scans only. There are no public UPDATE/DELETE policies. `menu_item_translations` has no insert/update/delete policies or grants because translation management is not exposed yet; rows are managed by `docs/seed.sql`.

### Owner (authenticated) policies
Every owner policy is scoped to `businesses.owner_id = auth.uid()` (directly, or through the business that owns the row). A NULL `owner_id` never equals `auth.uid()`, so unowned rows stay invisible and immutable (fail-closed).

| Table | Policy | Command | Rule |
| --- | --- | --- | --- |
| `businesses` | `owner_select_businesses` | SELECT | `owner_id = auth.uid()` |
| `businesses` | `owner_update_businesses` | UPDATE | `owner_id = auth.uid()` |
| `categories` | `owner_select_categories` | SELECT | `business_id in (select id from businesses where owner_id = auth.uid())` |
| `categories` | `owner_update_categories` | UPDATE | `business_id in (select id from businesses where owner_id = auth.uid())` |
| `menu_items` | `owner_select_menu_items` | SELECT | `business_id in (select id from businesses where owner_id = auth.uid())` |
| `menu_items` | `owner_update_menu_items` | UPDATE | `business_id in (select id from businesses where owner_id = auth.uid())` |
| `menu_items` | `owner_insert_menu_items` | INSERT | `with check (business_id in (select id from businesses where owner_id = auth.uid()))` |
| `menu_items` | `owner_delete_menu_items` | DELETE | `business_id in (select id from businesses where owner_id = auth.uid())` |
| `menu_scans` | `owner_select_menu_scans` | SELECT | `business_id in (select id from businesses where owner_id = auth.uid())` |

The public `using (true)` SELECT policies stay active so the menu remains public by design. The owner SELECT policies are defensive/documentation only; isolation is enforced on WRITE (UPDATE / INSERT / DELETE). `menu_item_translations` is not part of the owner write surface in Phase 4 (see the translation note above).

### Table privileges (grants)
Postgres checks table privileges before RLS, so the roles need table-level grants before the policies are reachable:

```sql
-- Owner write surface (authenticated)
grant update on businesses, categories, menu_items to authenticated;
grant insert on menu_items to authenticated;
grant delete on menu_items to authenticated;
grant select on menu_scans to authenticated;

-- Public guest reads (anon + authenticated). Supabase's default privileges
-- normally cover tables created in public, but this grant is explicit so the
-- guest menu never depends on project-specific defaults.
grant select on menu_item_translations to anon, authenticated;
```

`menu_item_translations` has no insert/update/delete grants: translation management is not exposed yet (rows come from `docs/seed.sql`).

## Scan tracking — `register_scan()`
```sql
register_scan(p_business_id uuid, p_ip_hash text) returns void
```
- `SECURITY DEFINER` with `search_path = public` — so the internal duplicate check works even though the anon role has no SELECT grant on `menu_scans`.
- Dedupe: inserts a new row only if no row exists for the same `(business_id, ip_hash)` within the last 24 hours.
- Privileges: `execute` granted to `anon` and `authenticated` only.
- `ip_hash` is computed in the app as `sha256(ip + SCAN_HASH_SALT)` (see `app/m/[slug]/page.tsx`); raw IPs are never stored.

## Storage (menu item images) - P4-T1

### Bucket
| Setting | Value |
| --- | --- |
| Bucket id | `menu-item-images` |
| Public | yes (guests read dish photos on the public menu) |
| File size limit | 2 MB |
| Allowed MIME types | `image/jpeg`, `image/png`, `image/webp` |

Object path convention: `{business_id}/{filename}`. The first path segment is always the owning business id, which is what the policies below check.

### Storage policies (`storage.objects`)
| Policy | Command | Role | Rule |
| --- | --- | --- | --- |
| `menu_item_images_public_read` | SELECT | all | `bucket_id = 'menu-item-images'` |
| `menu_item_images_owner_insert` | INSERT | authenticated | bucket matches AND `{business_id}` belongs to `auth.uid()` |
| `menu_item_images_owner_update` | UPDATE | authenticated | same ownership check on USING and WITH CHECK |
| `menu_item_images_owner_delete` | DELETE | authenticated | same ownership check |

Ownership is resolved through `businesses.owner_id = auth.uid()`, so an owner can never write into another owner's folder (BOLA). The app stores the public URL in `menu_items.image_url`; the guest menu renders it as-is.