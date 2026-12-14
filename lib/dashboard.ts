import { formatPrice } from "@/lib/format"

export type DashboardItem = {
  id: string
  name: string
  description: string
  category: string
  price: string
  priceCents: number
  isActive: boolean
  imageUrl: string | null
}

export type DashboardMenuItemRow = {
  id: string
  name: string
  description: string | null
  price_cents: number
  category_id: string
  is_active: boolean
  image_url?: string | null
}

export type DashboardCategoryRow = {
  id: string
  name: string
}

/**
 * Joins raw menu_items rows to their categories and formats them for display.
 * Preserves the incoming row order (callers sort by display_order in SQL).
 * Unknown category ids resolve to an empty string so a stray row never breaks
 * the whole list.
 */
export function buildDashboardItems(
  items: DashboardMenuItemRow[],
  categories: DashboardCategoryRow[],
): DashboardItem[] {
  const categoryNameById = new Map<string, string>(
    categories.map((category): [string, string] => [category.id, category.name]),
  )

  return items.map((item) => ({
    id: item.id,
    name: item.name,
    description: item.description ?? "",
    category: categoryNameById.get(item.category_id) ?? "",
    price: formatPrice(item.price_cents),
    priceCents: item.price_cents,
    isActive: item.is_active,
    imageUrl: item.image_url ?? null,
  }))
}

/**
 * Client-side search + category filter. `category` is "all" or an exact
 * category name. Matching mirrors the previous dashboard: case-insensitive
 * substring over name and description.
 */
export function filterItems(
  items: DashboardItem[],
  query: string,
  category: string,
): DashboardItem[] {
  const normalizedQuery = query.trim().toLowerCase()

  return items.filter((item) => {
    const matchesSearch =
      normalizedQuery === "" ||
      `${item.name} ${item.description}`.toLowerCase().includes(normalizedQuery)
    const matchesCategory = category === "all" || item.category === category
    return matchesSearch && matchesCategory
  })
}

/** Simple, honest counts for the dashboard stat cards (no analytics queries). */
export function getItemStats(items: DashboardItem[]): {
  total: number
  active: number
} {
  const active = items.reduce(
    (count, item) => (item.isActive ? count + 1 : count),
    0,
  )
  return { total: items.length, active }
}
