// Pure validation + parsing helpers for menu-item editing (P3-T4).
// No I/O and no Supabase imports so everything here is unit-testable.

/** Upper bound for a single menu item price, in cents ($10,000.00). */
export const PRICE_MAX_CENTS = 1_000_000

/** Maximum stored description length, in characters. */
export const DESCRIPTION_MAX_LENGTH = 500

const ALLOWED_FIELDS = ["id", "priceCents", "description", "isActive"] as const

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type EditItemInput = {
  id: string
  priceCents: number
  description: string
  isActive: boolean
}

export type ParseEditItemResult =
  | { ok: true; value: EditItemInput }
  | { ok: false; error: string }

/** True when `value` is a canonical UUID string (any version). */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value)
}

/**
 * Parses an action payload that only carries an item id (`{ id }`). Rejects
 * non-objects, arrays, missing/invalid ids, and unknown fields, so a server
 * action never accepts more than the one trusted reference from the client.
 */
export function parseItemIdInput(input: unknown): string | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return null
  }

  const record = input as Record<string, unknown>

  for (const key of Object.keys(record)) {
    if (key !== "id") {
      return null
    }
  }

  const { id } = record

  return isUuid(id) ? id : null
}

/**
 * Parses a human-entered dollar amount (e.g. "12.00", "$12", "1,200.5")
 * into integer cents. The input is trimmed and may contain `$` and thousands
 * separators. Returns null when the value is not a non-negative amount within
 * PRICE_MAX_CENTS or has more than two decimal places.
 */
export function parsePriceToCents(value: string): number | null {
  const cleaned = value.trim().replace(/[$,]/g, "")

  if (cleaned === "" || !/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null
  }

  const cents = Math.round(Number.parseFloat(cleaned) * 100)

  if (!Number.isFinite(cents) || cents < 0 || cents > PRICE_MAX_CENTS) {
    return null
  }

  return cents
}

/** Formats integer cents into a plain editable dollar string ("12.00"). */
export function centsToInputString(cents: number): string {
  return (cents / 100).toFixed(2)
}

/**
 * Ownership helper: true when the item does not belong to any of the owner's
 * businesses. Pure so the BOLA wall in the server action is unit-testable.
 */
export function isOwnershipMismatch(
  itemBusinessId: string,
  ownerBusinessIds: string[],
): boolean {
  return !ownerBusinessIds.includes(itemBusinessId)
}

/**
 * Runtime validation for the server action payload. Rejects unknown fields,
 * then checks each field's type and bounds. Both the client and the action
 * call it, so the server never trusts a raw payload.
 */
export function parseEditItemInput(input: unknown): ParseEditItemResult {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, error: "Invalid input." }
  }

  const record = input as Record<string, unknown>

  for (const key of Object.keys(record)) {
    if (!(ALLOWED_FIELDS as readonly string[]).includes(key)) {
      return { ok: false, error: `Unknown field: ${key}` }
    }
  }

  const { id, priceCents, description, isActive } = record

  if (!isUuid(id)) {
    return { ok: false, error: "Invalid item id." }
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

  if (typeof isActive !== "boolean") {
    return { ok: false, error: "Invalid status." }
  }

  return { ok: true, value: { id, priceCents, description, isActive } }
}
