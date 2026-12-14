import { createServerSupabaseClient } from "@/lib/supabase"
import { getSessionUser } from "@/lib/auth"
import {
  buildDashboardItems,
  type DashboardCategoryRow,
  type DashboardItem,
} from "@/lib/dashboard"
import {
  analyticsWindowStart,
  buildDailyScanCounts,
  countScansInWindow,
  countScansToday,
  countUniqueVisitors,
  type AnalyticsSummary,
  type ScanRow,
} from "@/lib/analytics"
import { DashboardView } from "@/components/dashboard-view"

export const dynamic = "force-dynamic"

export default async function DashboardPage() {
  // The dashboard layout already redirects unauthenticated visitors. We call
  // getSessionUser() again here on purpose: the page needs the owner's email
  // for the header/avatar, and a layout cannot pass props to its children.
  const user = await getSessionUser()

  // Defensive only: the layout guard should make this unreachable.
  if (!user) {
    return null
  }

  const supabase = await createServerSupabaseClient()

  const { data: business, error: businessError } = await supabase
    .from("businesses")
    .select("id, name, slug")
    .eq("owner_id", user.id)
    .maybeSingle()

  if (businessError) {
    return (
      <DashboardView
        userEmail={user.email ?? null}
        businessName={null}
        liveMenuPath={null}
        categories={[]}
        items={[]}
        loadError
      />
    )
  }

  if (!business) {
    return (
      <DashboardView
        userEmail={user.email ?? null}
        businessName={null}
        liveMenuPath={null}
        categories={[]}
        items={[]}
      />
    )
  }

  const now = new Date()
  // Calendar-aligned 7-day window (today + previous six UTC days). The same
  // boundary feeds the fetch, the "last 7 days" count and the daily buckets so
  // sum(bars) always equals scans7Days.
  const windowStart = analyticsWindowStart(now)

  const [categoriesResult, itemsResult, scansResult, totalResult] =
    await Promise.all([
      supabase
        .from("categories")
        .select("id, name")
        .eq("business_id", business.id)
        .order("display_order")
        .order("name")
        .order("id"),
      supabase
        .from("menu_items")
        .select(
          "id, name, description, price_cents, category_id, is_active, image_url",
        )
        .eq("business_id", business.id)
        .order("display_order")
        .order("name")
        .order("id"),
      supabase
        .from("menu_scans")
        .select("scanned_at, ip_hash")
        .eq("business_id", business.id)
        .gte("scanned_at", windowStart.toISOString()),
      supabase
        .from("menu_scans")
        .select("id", { count: "exact", head: true })
        .eq("business_id", business.id),
    ])

  // Surface any query failure through the existing error state; never render
  // silent zeros when analytics could not be loaded.
  if (
    categoriesResult.error ||
    itemsResult.error ||
    scansResult.error ||
    totalResult.error
  ) {
    return (
      <DashboardView
        userEmail={user.email ?? null}
        businessName={business.name}
        liveMenuPath={`/m/${business.slug}`}
        categories={[]}
        items={[]}
        loadError
      />
    )
  }

  const categories: DashboardCategoryRow[] = categoriesResult.data ?? []
  const items: DashboardItem[] = buildDashboardItems(
    itemsResult.data ?? [],
    categories,
  )
  const scans = (scansResult.data ?? []) as ScanRow[]

  // Aggregate on the server; only these numbers reach the client, never the raw
  // rows (ip_hash stays out of the browser bundle).
  const analytics: AnalyticsSummary = {
    scansToday: countScansToday(scans, now),
    scans7Days: countScansInWindow(scans, now),
    totalScans: totalResult.count ?? 0,
    uniqueVisitors: countUniqueVisitors(scans, windowStart),
    daily: buildDailyScanCounts(scans, now),
  }

  return (
    <DashboardView
      userEmail={user.email ?? null}
      businessName={business.name}
      liveMenuPath={`/m/${business.slug}`}
      categories={categories.map((category) => category.name)}
      items={items}
      analytics={analytics}
    />
  )
}