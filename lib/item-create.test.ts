import { describe, expect, it } from "vitest"

import {
  ALLERGENS_MAX_ITEMS,
  ALLERGEN_MAX_LENGTH,
  CALORIES_MAX,
  ITEM_NAME_MAX_LENGTH,
  parseAllergens,
  parseCaloriesInput,
  parseCreateItemInput,
} from "@/lib/item-create"
import { DESCRIPTION_MAX_LENGTH, PRICE_MAX_CENTS } from "@/lib/item-edit"

const CATEGORY_ID = "8a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e"

const valid = {
  name: "Grilled octopus",
  categoryId: CATEGORY_ID,
  priceCents: 2600,
  description: "Charred octopus, smoked paprika & lemon",
  isVegetarian: false,
  isSpicy: false,
  isChefChoice: true,
  allergens: ["Fish", "Lemon"],
  calories: 520,
}

describe("parseAllergens", () => {
  it("splits a comma-separated string, trims, and drops empty segments", () => {
    expect(parseAllergens("Dairy,, Nuts , ")).toEqual({
      ok: true,
      value: ["Dairy", "Nuts"],
    })
  })

  it("dedupes case-insensitively and keeps the first spelling", () => {
    expect(parseAllergens("Dairy, dairy, DAIRY, Nuts")).toEqual({
      ok: true,
      value: ["Dairy", "Nuts"],
    })
  })

  it("returns an empty list for an empty string", () => {
    expect(parseAllergens("")).toEqual({ ok: true, value: [] })
  })

  it("returns an empty list for a whitespace-only string", () => {
    expect(parseAllergens("  ,  ")).toEqual({ ok: true, value: [] })
  })

  it("accepts a string array and normalizes entries", () => {
    expect(parseAllergens([" Dairy ", "dairy", " Eggs "])).toEqual({
      ok: true,
      value: ["Dairy", "Eggs"],
    })
  })

  it("rejects non-string entries in an array", () => {
    expect(parseAllergens(["Dairy", 42]).ok).toBe(false)
    expect(parseAllergens(["Dairy", null]).ok).toBe(false)
  })

  it("rejects values that are neither a string nor an array", () => {
    expect(parseAllergens(null).ok).toBe(false)
    expect(parseAllergens(undefined).ok).toBe(false)
    expect(parseAllergens(42).ok).toBe(false)
    expect(parseAllergens({}).ok).toBe(false)
  })

  it("rejects an entry longer than the per-item cap", () => {
    expect(parseAllergens("x".repeat(ALLERGEN_MAX_LENGTH + 1)).ok).toBe(false)
  })

  it("accepts an entry exactly at the per-item cap", () => {
    expect(parseAllergens("x".repeat(ALLERGEN_MAX_LENGTH)).ok).toBe(true)
  })

  it("rejects more than the maximum number of allergens", () => {
    const tooMany = Array.from(
      { length: ALLERGENS_MAX_ITEMS + 1 },
      (_, index) => `Allergen ${index}`,
    )
    expect(parseAllergens(tooMany).ok).toBe(false)
  })

  it("accepts exactly the maximum number of allergens", () => {
    const atMax = Array.from(
      { length: ALLERGENS_MAX_ITEMS },
      (_, index) => `Allergen ${index}`,
    )
    const result = parseAllergens(atMax)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value).toHaveLength(ALLERGENS_MAX_ITEMS)
  })
})

describe("parseCaloriesInput", () => {
  it("returns null for an empty string", () => {
    expect(parseCaloriesInput("")).toEqual({ ok: true, value: null })
  })

  it("returns null for whitespace only", () => {
    expect(parseCaloriesInput("   ")).toEqual({ ok: true, value: null })
  })

  it("parses a whole number", () => {
    expect(parseCaloriesInput("520")).toEqual({ ok: true, value: 520 })
  })

  it("parses zero and trims surrounding whitespace", () => {
    expect(parseCaloriesInput("  0 ")).toEqual({ ok: true, value: 0 })
  })

  it("accepts exactly the upper bound", () => {
    expect(parseCaloriesInput(String(CALORIES_MAX))).toEqual({
      ok: true,
      value: CALORIES_MAX,
    })
  })

  it("rejects a value above the upper bound", () => {
    expect(parseCaloriesInput(String(CALORIES_MAX + 1)).ok).toBe(false)
  })

  it("rejects a negative number", () => {
    expect(parseCaloriesInput("-5").ok).toBe(false)
  })

  it("rejects decimals", () => {
    expect(parseCaloriesInput("12.5").ok).toBe(false)
  })

  it("rejects non-numeric input", () => {
    expect(parseCaloriesInput("abc").ok).toBe(false)
    expect(parseCaloriesInput("1,000").ok).toBe(false)
  })
})

describe("parseCreateItemInput", () => {
  it("returns the normalized value for a valid payload", () => {
    expect(parseCreateItemInput(valid)).toEqual({ ok: true, value: valid })
  })

  it("trims the name and normalizes allergens", () => {
    expect(
      parseCreateItemInput({
        ...valid,
        name: "  Grilled octopus  ",
        allergens: [" Fish ", "fish", "Lemon"],
      }),
    ).toEqual({
      ok: true,
      value: { ...valid, allergens: ["Fish", "Lemon"] },
    })
  })

  it("allows an empty description, a price of zero, and null calories", () => {
    expect(
      parseCreateItemInput({
        ...valid,
        description: "",
        priceCents: 0,
        calories: null,
      }),
    ).toEqual({
      ok: true,
      value: { ...valid, description: "", priceCents: 0, calories: null },
    })
  })

  it("rejects non-object input", () => {
    expect(parseCreateItemInput(null).ok).toBe(false)
    expect(parseCreateItemInput("x").ok).toBe(false)
    expect(parseCreateItemInput([]).ok).toBe(false)
    expect(parseCreateItemInput(42).ok).toBe(false)
  })

  it("rejects unknown fields such as server-owned columns", () => {
    expect(parseCreateItemInput({ ...valid, isActive: false })).toEqual({
      ok: false,
      error: "Unknown field: isActive",
    })
    expect(parseCreateItemInput({ ...valid, displayOrder: 5 }).ok).toBe(false)
    expect(parseCreateItemInput({ ...valid, businessId: CATEGORY_ID }).ok).toBe(
      false,
    )
  })

  it("rejects missing fields", () => {
    const { name: _name, ...withoutName } = valid
    const { categoryId: _categoryId, ...withoutCategory } = valid
    const { allergens: _allergens, ...withoutAllergens } = valid
    const { calories: _calories, ...withoutCalories } = valid
    const { isSpicy: _isSpicy, ...withoutSpicy } = valid

    expect(parseCreateItemInput(withoutName).ok).toBe(false)
    expect(parseCreateItemInput(withoutCategory).ok).toBe(false)
    expect(parseCreateItemInput(withoutAllergens).ok).toBe(false)
    expect(parseCreateItemInput(withoutCalories).ok).toBe(false)
    expect(parseCreateItemInput(withoutSpicy).ok).toBe(false)
  })

  it("rejects an empty or whitespace-only name", () => {
    expect(parseCreateItemInput({ ...valid, name: "" }).ok).toBe(false)
    expect(parseCreateItemInput({ ...valid, name: "   " }).ok).toBe(false)
  })

  it("rejects a name that is too long", () => {
    expect(
      parseCreateItemInput({
        ...valid,
        name: "x".repeat(ITEM_NAME_MAX_LENGTH + 1),
      }).ok,
    ).toBe(false)
  })

  it("accepts a name exactly at the maximum length", () => {
    expect(
      parseCreateItemInput({
        ...valid,
        name: "x".repeat(ITEM_NAME_MAX_LENGTH),
      }).ok,
    ).toBe(true)
  })

  it("rejects a non-string name", () => {
    expect(parseCreateItemInput({ ...valid, name: 123 }).ok).toBe(false)
  })

  it("rejects a non-uuid category", () => {
    expect(parseCreateItemInput({ ...valid, categoryId: "main" }).ok).toBe(
      false,
    )
    expect(parseCreateItemInput({ ...valid, categoryId: null }).ok).toBe(false)
  })

  it("rejects a non-integer, negative, or too-high price", () => {
    expect(parseCreateItemInput({ ...valid, priceCents: 12.5 }).ok).toBe(false)
    expect(parseCreateItemInput({ ...valid, priceCents: -1 }).ok).toBe(false)
    expect(
      parseCreateItemInput({ ...valid, priceCents: PRICE_MAX_CENTS + 1 }).ok,
    ).toBe(false)
    expect(parseCreateItemInput({ ...valid, priceCents: "1200" }).ok).toBe(
      false,
    )
  })

  it("rejects a description that is too long or not a string", () => {
    expect(
      parseCreateItemInput({
        ...valid,
        description: "x".repeat(DESCRIPTION_MAX_LENGTH + 1),
      }).ok,
    ).toBe(false)
    expect(parseCreateItemInput({ ...valid, description: null }).ok).toBe(false)
  })

  it("rejects non-boolean badges", () => {
    expect(parseCreateItemInput({ ...valid, isVegetarian: "yes" }).ok).toBe(
      false,
    )
    expect(parseCreateItemInput({ ...valid, isSpicy: 1 }).ok).toBe(false)
    expect(parseCreateItemInput({ ...valid, isChefChoice: null }).ok).toBe(false)
  })

  it("rejects invalid allergens in the payload", () => {
    expect(parseCreateItemInput({ ...valid, allergens: "Dairy" }).ok).toBe(false)
    expect(
      parseCreateItemInput({ ...valid, allergens: ["Dairy", 42] }).ok,
    ).toBe(false)
    expect(
      parseCreateItemInput({
        ...valid,
        allergens: Array.from(
          { length: ALLERGENS_MAX_ITEMS + 1 },
          (_, index) => `Allergen ${index}`,
        ),
      }).ok,
    ).toBe(false)
  })

  it("rejects invalid calories in the payload", () => {
    expect(parseCreateItemInput({ ...valid, calories: -1 }).ok).toBe(false)
    expect(parseCreateItemInput({ ...valid, calories: 12.5 }).ok).toBe(false)
    expect(
      parseCreateItemInput({ ...valid, calories: CALORIES_MAX + 1 }).ok,
    ).toBe(false)
    expect(parseCreateItemInput({ ...valid, calories: "520" }).ok).toBe(false)
  })

  it("accepts calories at the boundary values", () => {
    expect(parseCreateItemInput({ ...valid, calories: 0 }).ok).toBe(true)
    expect(
      parseCreateItemInput({ ...valid, calories: CALORIES_MAX }).ok,
    ).toBe(true)
  })
})
