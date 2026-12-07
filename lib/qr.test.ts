import { describe, expect, it } from "vitest"

import { buildMenuUrl } from "@/lib/qr"

describe("buildMenuUrl", () => {
  it("joins origin and slug", () => {
    expect(buildMenuUrl("https://menu.example.com", "olive-salt")).toBe(
      "https://menu.example.com/m/olive-salt",
    )
  })

  it("strips a single trailing slash from the origin", () => {
    expect(buildMenuUrl("https://menu.example.com/", "olive-salt")).toBe(
      "https://menu.example.com/m/olive-salt",
    )
  })

  it("strips multiple trailing slashes from the origin", () => {
    expect(buildMenuUrl("https://menu.example.com///", "olive-salt")).toBe(
      "https://menu.example.com/m/olive-salt",
    )
  })

  it("treats origins with and without a trailing slash the same", () => {
    expect(buildMenuUrl("https://menu.example.com/", "olive-salt")).toBe(
      buildMenuUrl("https://menu.example.com", "olive-salt"),
    )
  })

  it("trims whitespace around the origin", () => {
    expect(buildMenuUrl("  https://menu.example.com  ", "olive-salt")).toBe(
      "https://menu.example.com/m/olive-salt",
    )
  })

  it("keeps a plain kebab-case slug unchanged", () => {
    expect(buildMenuUrl("https://menu.example.com", "olive-salt")).toContain(
      "/m/olive-salt",
    )
  })

  it("percent-encodes spaces and special characters in the slug", () => {
    expect(buildMenuUrl("https://menu.example.com", "olive & salt")).toBe(
      "https://menu.example.com/m/olive%20%26%20salt",
    )
  })

  it("percent-encodes unicode in the slug", () => {
    expect(buildMenuUrl("https://menu.example.com", "café")).toBe(
      "https://menu.example.com/m/caf%C3%A9",
    )
  })

  it("trims surrounding whitespace from the slug", () => {
    expect(buildMenuUrl("https://menu.example.com", "  olive-salt  ")).toBe(
      "https://menu.example.com/m/olive-salt",
    )
  })

  it("throws on an empty slug", () => {
    expect(() => buildMenuUrl("https://menu.example.com", "")).toThrow()
  })

  it("throws on a whitespace-only slug", () => {
    expect(() => buildMenuUrl("https://menu.example.com", "   ")).toThrow()
  })

  it("throws on an empty origin", () => {
    expect(() => buildMenuUrl("", "olive-salt")).toThrow()
  })

  it("throws on a malformed origin", () => {
    expect(() => buildMenuUrl("not-a-url", "olive-salt")).toThrow()
  })

  it("throws on a non-http(s) protocol", () => {
    expect(() => buildMenuUrl("ftp://menu.example.com", "olive-salt")).toThrow()
  })
})
