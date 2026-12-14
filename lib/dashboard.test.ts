import { describe, expect, it } from "vitest"

import {
  buildDashboardItems,
  filterItems,
  getItemStats,
  type DashboardCategoryRow,
  type DashboardMenuItemRow,
} from "@/lib/dashboard"

const categories: DashboardCategoryRow[] = [
  { id: "cat-app", name: "Appetizers" },
  { id: "cat-main", name: "Main courses" },
]

const rows: DashboardMenuItemRow[] = [
  {
    id: "1",
    name: "Whipped ricotta",
    description: "Honey, sea salt, olive oil & sourdough",
    price_cents: 1200,
    category_id: "cat-app",
    is_active: true,
    image_url: "https://x.supabase.co/storage/v1/object/public/menu-item-images/b/1.jpg",
  },
  {
    id: "2",
    name: "Roasted salmon",
    description: "Citrus greens, crispy potatoes & dill butter",
    price_cents: 2400,
    category_id: "cat-main",
    is_active: false,
  },
]

describe("buildDashboardItems", () => {
  it("maps rows to display items and resolves category names", () => {
    const items = buildDashboardItems(rows, categories)

    expect(items).toEqual([
      {
        id: "1",
        name: "Whipped ricotta",
        description: "Honey, sea salt, olive oil & sourdough",
        category: "Appetizers",
        price: "$12.00",
        priceCents: 1200,
        isActive: true,
        imageUrl:
          "https://x.supabase.co/storage/v1/object/public/menu-item-images/b/1.jpg",
      },
      {
        id: "2",
        name: "Roasted salmon",
        description: "Citrus greens, crispy potatoes & dill butter",
        category: "Main courses",
        price: "$24.00",
        priceCents: 2400,
        isActive: false,
        imageUrl: null,
      },
    ])
  })

  it("preserves the incoming row order", () => {
    const items = buildDashboardItems([...rows].reverse(), categories)

    expect(items.map((item) => item.id)).toEqual(["2", "1"])
  })

  it("falls back to an empty description when null", () => {
    const items = buildDashboardItems([{ ...rows[0], description: null }], categories)

    expect(items[0].description).toBe("")
  })

  it("falls back to an empty category for unknown ids", () => {
    const items = buildDashboardItems([{ ...rows[0], category_id: "missing" }], categories)

    expect(items[0].category).toBe("")
  })

  it("formats cents into a dollar string", () => {
    const items = buildDashboardItems([{ ...rows[0], price_cents: 500 }], categories)

    expect(items[0].price).toBe("$5.00")
  })

  it("returns an empty list for no rows", () => {
    expect(buildDashboardItems([], categories)).toEqual([])
  })
})

describe("filterItems", () => {
  const items = buildDashboardItems(rows, categories)

  it("returns everything for an empty query and the all category", () => {
    expect(filterItems(items, "", "all")).toEqual(items)
  })

  it("matches the name case-insensitively", () => {
    expect(filterItems(items, "  SALMON  ", "all").map((item) => item.id)).toEqual(["2"])
  })

  it("matches the description", () => {
    expect(filterItems(items, "dill", "all").map((item) => item.id)).toEqual(["2"])
  })

  it("filters by category", () => {
    expect(filterItems(items, "", "Appetizers").map((item) => item.id)).toEqual(["1"])
  })

  it("combines search and category", () => {
    expect(filterItems(items, "ricotta", "Main courses")).toEqual([])
  })

  it("returns an empty list when nothing matches", () => {
    expect(filterItems(items, "pizza", "all")).toEqual([])
  })
})

describe("getItemStats", () => {
  it("counts total and active items", () => {
    expect(getItemStats(buildDashboardItems(rows, categories))).toEqual({
      total: 2,
      active: 1,
    })
  })

  it("returns zeros for an empty list", () => {
    expect(getItemStats([])).toEqual({ total: 0, active: 0 })
  })

  it("counts all active items", () => {
    expect(getItemStats(buildDashboardItems([{ ...rows[0] }], categories))).toEqual({
      total: 1,
      active: 1,
    })
  })

  it("counts all inactive items", () => {
    expect(getItemStats(buildDashboardItems([{ ...rows[1] }], categories))).toEqual({
      total: 1,
      active: 0,
    })
  })
})
