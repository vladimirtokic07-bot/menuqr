import { describe, expect, it } from "vitest"

import {
  IMAGE_MAX_BYTES,
  buildImageObjectPath,
  imageExtension,
  storagePathFromPublicUrl,
  validateImageFile,
} from "@/lib/image-upload"

describe("validateImageFile", () => {
  it("accepts a valid jpeg under the limit", () => {
    expect(validateImageFile({ size: 1024, type: "image/jpeg" })).toEqual({
      ok: true,
    })
  })

  it("accepts png and webp", () => {
    expect(validateImageFile({ size: 1, type: "image/png" })).toEqual({ ok: true })
    expect(validateImageFile({ size: 1, type: "image/webp" })).toEqual({
      ok: true,
    })
  })

  it("rejects an empty file", () => {
    const result = validateImageFile({ size: 0, type: "image/jpeg" })
    expect(result.ok).toBe(false)
  })

  it("rejects a file over the size limit", () => {
    const result = validateImageFile({
      size: IMAGE_MAX_BYTES + 1,
      type: "image/jpeg",
    })
    expect(result.ok).toBe(false)
  })

  it("rejects a disallowed mime type", () => {
    const result = validateImageFile({ size: 10, type: "image/gif" })
    expect(result.ok).toBe(false)
  })

  it("rejects an empty type", () => {
    const result = validateImageFile({ size: 10, type: "" })
    expect(result.ok).toBe(false)
  })
})

describe("imageExtension", () => {
  it("maps allowed types to extensions", () => {
    expect(imageExtension("image/jpeg")).toBe("jpg")
    expect(imageExtension("image/png")).toBe("png")
    expect(imageExtension("image/webp")).toBe("webp")
  })

  it("returns null for unsupported types", () => {
    expect(imageExtension("image/gif")).toBeNull()
    expect(imageExtension("")).toBeNull()
  })
})

describe("buildImageObjectPath", () => {
  it("builds a path with the business folder first", () => {
    const path = buildImageObjectPath("biz-1", "image/jpeg", "tok")
    expect(path).toBe("biz-1/tok.jpg")
  })

  it("supports png and webp extensions", () => {
    expect(buildImageObjectPath("biz-1", "image/png", "t")).toBe("biz-1/t.png")
    expect(buildImageObjectPath("biz-1", "image/webp", "t")).toBe("biz-1/t.webp")
  })

  it("trims the business id and token", () => {
    expect(buildImageObjectPath("  biz-1  ", "image/jpeg", "  tok  ")).toBe(
      "biz-1/tok.jpg",
    )
  })

  it("throws for an empty business id", () => {
    expect(() => buildImageObjectPath("  ", "image/jpeg", "tok")).toThrow(
      /business id/i,
    )
  })

  it("throws for an empty token", () => {
    expect(() => buildImageObjectPath("biz-1", "image/jpeg", " ")).toThrow(
      /token/i,
    )
  })

  it("throws for an unsupported type", () => {
    expect(() => buildImageObjectPath("biz-1", "image/gif", "tok")).toThrow(
      /unsupported/i,
    )
  })
})

describe("storagePathFromPublicUrl", () => {
  const bucket = "menu-item-images"

  it("extracts the object path from a public url", () => {
    const url = `https://x.supabase.co/storage/v1/object/public/${bucket}/biz-1/a.jpg`
    expect(storagePathFromPublicUrl(url)).toBe("biz-1/a.jpg")
  })

  it("ignores a query string", () => {
    const url = `https://x.supabase.co/storage/v1/object/public/${bucket}/biz-1/a.jpg?t=123`
    expect(storagePathFromPublicUrl(url)).toBe("biz-1/a.jpg")
  })

  it("returns null for a missing url", () => {
    expect(storagePathFromPublicUrl(null)).toBeNull()
    expect(storagePathFromPublicUrl(undefined)).toBeNull()
    expect(storagePathFromPublicUrl("")).toBeNull()
  })

  it("returns null for a non-public storage url", () => {
    expect(
      storagePathFromPublicUrl("https://x.supabase.co/storage/v1/object/sign/..."),
    ).toBeNull()
  })

  it("returns null for a url of another bucket", () => {
    const url = "https://x.supabase.co/storage/v1/object/public/other/a.jpg"
    expect(storagePathFromPublicUrl(url)).toBeNull()
  })

  it("returns null for an unrelated url", () => {
    expect(storagePathFromPublicUrl("https://example.com/a.jpg")).toBeNull()
  })
})
