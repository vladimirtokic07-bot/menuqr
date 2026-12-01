import { createServerSupabaseClient } from "@/lib/supabase"
import { getSessionUser } from "@/lib/auth"
import {
  buildDashboardItems,
  type DashboardCategoryRow,
  type DashboardItem,
} from "@/lib/dashboard"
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

  const [categoriesResult, itemsResult] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name")
      .eq("business_id", business.id)
      .order("display_order"),
    supabase
      .from("menu_items")
      .select("id, name, description, price_cents, category_id, is_active")
      .eq("business_id", business.id)
      .order("display_order"),
  ])

  if (categoriesResult.error || itemsResult.error) {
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

  return (
    <DashboardView
      userEmail={user.email ?? null}
      businessName={business.name}
      liveMenuPath={`/m/${business.slug}`}
      categories={categories.map((category) => category.name)}
      items={items}
    />
  )
}