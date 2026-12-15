// Pure validation + parsing helpers for menu-item creation (P4-T3).
// No I/O and no Supabase imports so everything here is unit-testable.

import {
  DESCRIPTION_MAX_LENGTH,
  PRICE_MAX_CENTS,
  isUuid,
} from "@/lib/item-edit"

/** Maximum stored item name length, in characters. */
export const ITEM_NAME_MAX_LENGTH = 120

/** Maximum number of allergens stored per menu item. */
export const ALLERGENS_MAX_ITEMS = 20

/** Maximum length of a single allergen label, in characters. */
export const ALLERGEN_MAX_LENGTH = 60

/** Upper bound for a single menu item's calories (kcal). */
export const CALORIES_MAX = 10000

const CALORIES_ERROR = `Enter calories as a whole number from 0 to ${CALORIES_MAX}, or leave it empty.`

const ALLOWED_FIELDS = [
  "name",
  "categoryId",
  "priceCents",
  "description",
  "isVegetarian",
  "isSpicy",
  "isChefChoice",
  "allergens",
  "calories",
] as const

export type CreateItemInput = {
  name: string
  categoryId: string
  priceCents: number
  description: string
  isVegetarian: boolean
  isSpicy: boolean
  isChefChoice: boolean
  allergens: string[]
  calories: number | null
}

export type ParseCreateItemResult =
  | { ok: true; value: CreateItemInput }
  | { ok: false; error: string }

export type ParseAllergensResult =
  | { ok: true; value: string[] }
  | { ok: false; error: string }

export type ParseCaloriesResult =
  | { ok: true; value: number | null }
  | { ok: false; error: string }

/**
 * Normalizes an allergen list coming from either the dialog (comma-separated
 * string) or the server action payload (string[]). Entries are trimmed, empty
 * segments are dropped, and duplicates are removed case-insensitively while
 * keeping the first spelling. Count and per-entry length are capped.
 */
export function parseAllergens(raw: unknown): ParseAllergensResult {
  let entries: unknown[]

  if (typeof raw === "string") {
    entries = raw.split(",")
  } else if (Array.isArray(raw)) {
    entries = raw
  } else {
    return { ok: false, error: "Invalid allergens." }
  }

  const result: string[] = []
  const seen = new Set<string>()

  for (const entry of entries) {
    if (typeof entry !== "string") {
      return { ok: false, error: "Invalid allergens." }
    }

    const trimmed = entry.trim()

    if (trimmed === "") continue

    if (trimmed.length > ALLERGEN_MAX_LENGTH) {
      return {
        ok: false,
        error: `Each allergen must be ${ALLERGEN_MAX_LENGTH} characters or fewer.`,
      }
    }

    const key = trimmed.toLowerCase()

    if (seen.has(key)) continue

    seen.add(key)
    result.push(trimmed)
  }

  if (result.length > ALLERGENS_MAX_ITEMS) {
    return {
      ok: false,
      error: `List at most ${ALLERGENS_MAX_ITEMS} allergens.`,
    }
  }

  return { ok: true, value: result }
}

/**
 * Parses the optional calories input from the dialog. Empty input means "not
 * provided" (null); otherwise the value must be a whole number within
 * 0..CALORIES_MAX.
 */
export function parseCaloriesInput(raw: string): ParseCaloriesResult {
  const trimmed = raw.trim()

  if (trimmed === "") {
    return { ok: true, value: null }
  }

  if (!/^\d+$/.test(trimmed)) {
    return { ok: false, error: CALORIES_ERROR }
  }

  const value = Number.parseInt(trimmed, 10)

  if (!Number.isFinite(value) || value < 0 || value > CALORIES_MAX) {
    return { ok: false, error: CALORIES_ERROR }
  }

  return { ok: true, value }
}

/**
 * Runtime validation for the createMenuItem server action payload. Rejects
 * unknown fields, then checks each field's type and bounds. Both the dialog
 * and the action call it (the action always re-validates), so the server never
 * trusts a raw payload.
 */
export function parseCreateItemInput(input: unknown): ParseCreateItemResult {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, error: "Invalid input." }
  }

  const record = input as Record<string, unknown>

  for (const key of Object.keys(record)) {
    if (!(ALLOWED_FIELDS as readonly string[]).includes(key)) {
      return { ok: false, error: `Unknown field: ${key}` }
    }
  }

  const {
    name,
    categoryId,
    priceCents,
    description,
    isVegetarian,
    isSpicy,
    isChefChoice,
    allergens,
    calories,
  } = record

  if (typeof name !== "string") {
    return { ok: false, error: "Invalid name." }
  }

  const trimmedName = name.trim()

  if (trimmedName === "" || trimmedName.length > ITEM_NAME_MAX_LENGTH) {
    return {
      ok: false,
      error: `Name must be 1 to ${ITEM_NAME_MAX_LENGTH} characters.`,
    }
  }

  if (!isUuid(categoryId)) {
    return { ok: false, error: "Invalid category." }
  }

  if (
    typeof priceCents !== "number" ||
    !Number.isInteger(priceCents) ||
    priceCents < 0 ||
    priceCents > PRICE_MAX_CENTS
  ) {
    return { ok: false, error: "Invalid price." }
  }

  if (
    typeof description !== "string" ||
    description.length > DESCRIPTION_MAX_LENGTH
  ) {
    return { ok: false, error: "Invalid description." }
  }

  if (
    typeof isVegetarian !== "boolean" ||
    typeof isSpicy !== "boolean" ||
    typeof isChefChoice !== "boolean"
  ) {
    return { ok: false, error: "Invalid badges." }
  }

  // The action payload always carries an array; the comma-separated string is
  // a dialog-only convenience handled before the payload is built.
  if (!Array.isArray(allergens)) {
    return { ok: false, error: "Invalid allergens." }
  }

  const parsedAllergens = parseAllergens(allergens)

  if (!parsedAllergens.ok) {
    return parsedAllergens
  }

  let parsedCalories: number | null

  if (calories === null) {
    parsedCalories = null
  } else if (
    typeof calories === "number" &&
    Number.isInteger(calories) &&
    calories >= 0 &&
    calories <= CALORIES_MAX
  ) {
    parsedCalories = calories
  } else {
    return { ok: false, error: "Invalid calories." }
  }

  return {
    ok: true,
    value: {
      name: trimmedName,
      categoryId,
      priceCents,
      description,
      isVegetarian,
      isSpicy,
      isChefChoice,
      allergens: parsedAllergens.value,
      calories: parsedCalories,
    },
  }
}
