import { describe, expect, it } from "vitest"

import {
  DESCRIPTION_MAX_LENGTH,
  PRICE_MAX_CENTS,
  centsToInputString,
  isOwnershipMismatch,
  isUuid,
  parseEditItemInput,
  parseItemIdInput,
  parsePriceToCents,
} from "@/lib/item-edit"

const VALID_ID = "3f2b8c1a-9d4e-4f6a-8b2c-1d5e7f9a0b3c"

describe("isUuid", () => {
  it("accepts a canonical uuid", () => {
    expect(isUuid(VALID_ID)).toBe(true)
  })

  it("accepts uppercase hex", () => {
    expect(isUuid(VALID_ID.toUpperCase())).toBe(true)
  })

  it("rejects a non-uuid string", () => {
    expect(isUuid("not-a-uuid")).toBe(false)
  })

  it("rejects a value missing a segment", () => {
    expect(isUuid("3f2b8c1a-9d4e-4f6a-8b2c")).toBe(false)
  })

  it("rejects non-string values", () => {
    expect(isUuid(123)).toBe(false)
    expect(isUuid(null)).toBe(false)
  })
})

describe("parseItemIdInput", () => {
  it("returns the id for a valid payload", () => {
    expect(parseItemIdInput({ id: VALID_ID })).toBe(VALID_ID)
  })

  it("accepts uppercase hex", () => {
    expect(parseItemIdInput({ id: VALID_ID.toUpperCase() })).toBe(
      VALID_ID.toUpperCase(),
    )
  })

  it("rejects a non-uuid id", () => {
    expect(parseItemIdInput({ id: "123" })).toBeNull()
  })

  it("rejects a missing id", () => {
    expect(parseItemIdInput({})).toBeNull()
  })

  it("rejects an array", () => {
    expect(parseItemIdInput([VALID_ID])).toBeNull()
    expect(parseItemIdInput([])).toBeNull()
  })

  it("rejects non-object input", () => {
    expect(parseItemIdInput(null)).toBeNull()
    expect(parseItemIdInput(undefined)).toBeNull()
    expect(parseItemIdInput(VALID_ID)).toBeNull()
    expect(parseItemIdInput(42)).toBeNull()
  })

  it("rejects unknown fields", () => {
    expect(parseItemIdInput({ id: VALID_ID, businessId: VALID_ID })).toBeNull()
  })
})

describe("parsePriceToCents", () => {
  it("parses a dollars-and-cents string", () => {
    expect(parsePriceToCents("12.00")).toBe(1200)
  })

  it("parses a whole-dollar string", () => {
    expect(parsePriceToCents("12")).toBe(1200)
  })

  it("parses a single decimal place", () => {
    expect(parsePriceToCents("12.5")).toBe(1250)
  })

  it("parses cents below a dollar", () => {
    expect(parsePriceToCents("0.99")).toBe(99)
  })

  it("parses zero", () => {
    expect(parsePriceToCents("0")).toBe(0)
  })

  it("trims surrounding whitespace", () => {
    expect(parsePriceToCents("  4.50  ")).toBe(450)
  })

  it("strips dollar signs and thousands separators", () => {
    expect(parsePriceToCents("$1,200.00")).toBe(120000)
  })

  it("rejects an empty string", () => {
    expect(parsePriceToCents("")).toBeNull()
  })

  it("rejects non-numeric input", () => {
    expect(parsePriceToCents("abc")).toBeNull()
  })

  it("rejects negative input", () => {
    expect(parsePriceToCents("-5")).toBeNull()
  })

  it("rejects more than two decimal places", () => {
    expect(parsePriceToCents("12.345")).toBeNull()
  })

  it("rejects amounts above the sane upper bound", () => {
    expect(parsePriceToCents("10000.01")).toBeNull()
  })

  it("accepts exactly the upper bound", () => {
    expect(parsePriceToCents(centsToInputString(PRICE_MAX_CENTS))).toBe(
      PRICE_MAX_CENTS,
    )
  })
})

describe("centsToInputString", () => {
  it("formats whole dollars with two decimals", () => {
    expect(centsToInputString(1200)).toBe("12.00")
  })

  it("formats cents below a dollar", () => {
    expect(centsToInputString(99)).toBe("0.99")
  })

  it("formats zero", () => {
    expect(centsToInputString(0)).toBe("0.00")
  })

  it("round-trips through parsePriceToCents", () => {
    expect(parsePriceToCents(centsToInputString(2450))).toBe(2450)
  })
})

describe("isOwnershipMismatch", () => {
  it("returns false when the item belongs to an owner business", () => {
    expect(isOwnershipMismatch("biz-1", ["biz-1", "biz-2"])).toBe(false)
  })

  it("returns true when the item belongs to another business", () => {
    expect(isOwnershipMismatch("biz-9", ["biz-1"])).toBe(true)
  })

  it("returns true when the owner has no businesses", () => {
    expect(isOwnershipMismatch("biz-1", [])).toBe(true)
  })
})

describe("parseEditItemInput", () => {
  const valid = {
    id: VALID_ID,
    priceCents: 1250,
    description: "Citrus greens",
    isActive: true,
  }

  it("returns the parsed value for a valid payload", () => {
    expect(parseEditItemInput(valid)).toEqual({ ok: true, value: valid })
  })

  it("allows an empty description", () => {
    expect(parseEditItemInput({ ...valid, description: "" }).ok).toBe(true)
  })

  it("accepts a price of zero", () => {
    expect(parseEditItemInput({ ...valid, priceCents: 0 }).ok).toBe(true)
  })

  it("rejects non-object input", () => {
    expect(parseEditItemInput(null).ok).toBe(false)
    expect(parseEditItemInput("x").ok).toBe(false)
    expect(parseEditItemInput([]).ok).toBe(false)
    expect(parseEditItemInput(42).ok).toBe(false)
  })

  it("rejects unknown fields", () => {
    expect(parseEditItemInput({ ...valid, name: "Hack" })).toEqual({
      ok: false,
      error: "Unknown field: name",
    })
  })

  it("rejects a missing id", () => {
    expect(parseEditItemInput({ ...valid, id: undefined }).ok).toBe(false)
  })

  it("rejects a non-uuid id", () => {
    expect(parseEditItemInput({ ...valid, id: "123" }).ok).toBe(false)
  })

  it("rejects a non-integer price", () => {
    expect(parseEditItemInput({ ...valid, priceCents: 12.5 }).ok).toBe(false)
  })

  it("rejects a negative price", () => {
    expect(parseEditItemInput({ ...valid, priceCents: -1 }).ok).toBe(false)
  })

  it("rejects a price above the upper bound", () => {
    expect(
      parseEditItemInput({ ...valid, priceCents: PRICE_MAX_CENTS + 1 }).ok,
    ).toBe(false)
  })

  it("rejects a description that is too long", () => {
    const description = "x".repeat(DESCRIPTION_MAX_LENGTH + 1)
    expect(parseEditItemInput({ ...valid, description }).ok).toBe(false)
  })

  it("rejects a non-boolean status", () => {
    expect(parseEditItemInput({ ...valid, isActive: "true" }).ok).toBe(false)
  })
})
