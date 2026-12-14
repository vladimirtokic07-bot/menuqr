// Pure validation + path helpers for menu item images (P4-T2).
// No I/O and no Supabase imports so everything here is unit-testable.

import { isUuid } from "@/lib/item-edit"

export const IMAGE_BUCKET = "menu-item-images"

/**
 * Storage bucket hard limit, kept in sync with docs/seed.sql (2 MB).
 * Transport note: the Server Action body limit is 3 MB (next.config.mjs) to
 * leave room for multipart overhead, and Vercel caps request bodies at
 * 4.5 MB. Do not raise one of these without the others.
 */
export const IMAGE_MAX_BYTES = 2 * 1024 * 1024

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const

/** Minimal shape both a browser File and a test object satisfy. */
export type ImageFileLike = {
  size: number
  type: string
}

export type ValidateImageResult = { ok: true } | { ok: false; error: string }

/**
 * Client-side guard for an image upload. Mirrors the bucket configuration
 * (size limit + MIME allowlist); the bucket policies remain the final wall.
 */
export function validateImageFile(file: ImageFileLike): ValidateImageResult {
  if (file.size <= 0) {
    return { ok: false, error: "The selected image is empty." }
  }

  if (file.size > IMAGE_MAX_BYTES) {
    return { ok: false, error: "The image must be 2 MB or smaller." }
  }

  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return { ok: false, error: "Use a JPG, PNG, or WebP image." }
  }

  return { ok: true }
}

const EXTENSION_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
}

/** File extension for an allowed MIME type, or null when unsupported. */
export function imageExtension(type: string): string | null {
  return EXTENSION_BY_TYPE[type] ?? null
}

/**
 * Object path inside the bucket: `{businessId}/{token}.{ext}`.
 *
 * The first segment MUST be the owning business id: the storage policies
 * resolve ownership through `(storage.foldername(name))[1]`. Both segments are
 * validated as UUIDs so no caller can smuggle path separators or `..` into the
 * path (defense in depth: today both values are server-generated). The token
 * keeps every upload unique so a replaced image never hits a stale CDN cache.
 */
export function buildImageObjectPath(
  businessId: string,
  type: string,
  token: string,
): string {
  const trimmedBusinessId = businessId.trim()
  const trimmedToken = token.trim()
  const extension = imageExtension(type)

  if (!isUuid(trimmedBusinessId)) {
    throw new Error(`Image business id is invalid: "${businessId}"`)
  }

  if (!isUuid(trimmedToken)) {
    throw new Error(`Image token is invalid: "${token}"`)
  }

  if (!extension) {
    throw new Error(`Unsupported image type: "${type}"`)
  }

  return `${trimmedBusinessId}/${trimmedToken}.${extension}`
}

const PUBLIC_URL_MARKER = `/storage/v1/object/public/${IMAGE_BUCKET}/`

/**
 * Extracts the object path from a public storage URL, or null when the URL is
 * missing, from another bucket, or not a public storage URL at all. Used to
 * delete the previous object after a replace/remove.
 */
export function storagePathFromPublicUrl(
  publicUrl: string | null | undefined,
): string | null {
  if (!publicUrl) return null

  const index = publicUrl.indexOf(PUBLIC_URL_MARKER)
  if (index === -1) return null

  const path = publicUrl.slice(index + PUBLIC_URL_MARKER.length).split("?")[0]

  return path ? decodeURIComponent(path) : null
}
