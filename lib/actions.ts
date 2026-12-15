"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import { getSessionUser } from "@/lib/auth"
import { createServerSupabaseClient } from "@/lib/supabase"
import {
  isOwnershipMismatch,
  parseEditItemInput,
  parseItemIdInput,
} from "@/lib/item-edit"
import { parseCreateItemInput } from "@/lib/item-create"
import {
  IMAGE_BUCKET,
  buildImageObjectPath,
  storagePathFromPublicUrl,
  validateImageFile,
} from "@/lib/image-upload"

export type UpdateMenuItemResult =
  | { ok: true }
  | { ok: false; error: string }

/**
 * Updates a single menu item owned by the signed-in owner.
 *
 * Security layering (BOLA / BFLA):
 *  1. Validate the payload before touching the database.
 *  2. Resolve the owner from the session (never a client-supplied id).
 *  3. Read the item's business_id and reject it before writing when it does
 *     not belong to one of the owner's businesses (first wall).
 *  4. Scope the UPDATE by business_id as well (second wall).
 *  5. RLS owner_update_menu_items is the final wall - never the only one.
 *
 * Uses the session-scoped server client only: no service-role key anywhere.
 */
export async function updateMenuItem(
  input: unknown,
): Promise<UpdateMenuItemResult> {
  const parsed = parseEditItemInput(input)

  if (!parsed.ok) {
    return { ok: false, error: parsed.error }
  }

  const { id, priceCents, description, isActive } = parsed.value

  const user = await getSessionUser()

  if (!user) {
    return { ok: false, error: "You need to sign in again." }
  }

  const supabase = await createServerSupabaseClient()

  // Owners resolve their business(es) from the session, not from the payload.
  const { data: businesses, error: businessError } = await supabase
    .from("businesses")
    .select("id, slug")
    .eq("owner_id", user.id)

  if (businessError) {
    return { ok: false, error: "Could not verify ownership." }
  }

  if (!businesses || businesses.length === 0) {
    return { ok: false, error: "No business is linked to this account." }
  }

  const ownerBusinessIds = businesses.map((business) => business.id)

  const { data: item, error: itemError } = await supabase
    .from("menu_items")
    .select("business_id")
    .eq("id", id)
    .maybeSingle()

  if (itemError) {
    return { ok: false, error: "Could not load the item." }
  }

  // Note: foreign items resolve to "Item not found." on purpose. The public
  // SELECT policy exposes every menu_items row, so RLS is NOT what hides
  // foreign rows here: the explicit ownership wall below is. A missing row and
  // a foreign row still produce the same message, which avoids leaking item
  // existence.
  if (!item) {
    return { ok: false, error: "Item not found." }
  }

  // First ownership wall: reject foreign items before any write.
  if (isOwnershipMismatch(item.business_id, ownerBusinessIds)) {
    return { ok: false, error: "Item not found." }
  }

  // Second ownership wall: scope the UPDATE by business_id; RLS is the third.
  const { data: updated, error: updateError } = await supabase
    .from("menu_items")
    .update({
      price_cents: priceCents,
      description,
      is_active: isActive,
    })
    .eq("id", id)
    .eq("business_id", item.business_id)
    .select("id")

  if (updateError) {
    return { ok: false, error: "Update failed. Please try again." }
  }

  // An RLS-blocked or missing row yields no rows: never report a false success.
  if (!updated || updated.length === 0) {
    return { ok: false, error: "Item not found or not owned." }
  }

  // Revalidate the dashboard and the guest menu for this business's slug.
  const slug = businesses.find(
    (business) => business.id === item.business_id,
  )?.slug

  revalidatePath("/dashboard")

  if (slug) {
    revalidatePath(`/m/${slug}`)
  }

  return { ok: true }
}

export type CreateMenuItemResult =
  | { ok: true; itemId: string }
  | { ok: false; error: string }

/**
 * Creates a menu item owned by the signed-in owner.
 *
 * Security layering (BOLA / BFLA):
 *  1. Validate the payload before touching the database.
 *  2. Resolve the owner from the session (never a client-supplied id).
 *  3. Load the category and reject it before writing when its business is not
 *     one of the owner's (first wall; the public SELECT policy does not scope
 *     reads, so this explicit check is the wall).
 *  4. Insert with business_id taken from the verified category, never from the
 *     payload (second wall).
 *  5. RLS owner_insert_menu_items is the final wall - never the only one.
 *
 * Server-owned columns (display_order, is_active, image_url) are not accepted
 * from the client: new items start active, unordered (0), and without an image.
 */
export async function createMenuItem(
  input: unknown,
): Promise<CreateMenuItemResult> {
  const parsed = parseCreateItemInput(input)

  if (!parsed.ok) {
    return { ok: false, error: parsed.error }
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
  } = parsed.value

  const user = await getSessionUser()

  if (!user) {
    return { ok: false, error: "You need to sign in again." }
  }

  const supabase = await createServerSupabaseClient()

  // Owners resolve their business(es) from the session, not from the payload.
  const { data: businesses, error: businessError } = await supabase
    .from("businesses")
    .select("id, slug")
    .eq("owner_id", user.id)

  if (businessError) {
    return { ok: false, error: "Could not verify ownership." }
  }

  if (!businesses || businesses.length === 0) {
    return { ok: false, error: "No business is linked to this account." }
  }

  const ownerBusinessIds = businesses.map((business) => business.id)

  // The public SELECT policy exposes every categories row, so RLS is NOT what
  // hides foreign rows here: the explicit ownership wall below is. A missing
  // row and a foreign row produce the same message (no existence leak).
  const { data: category, error: categoryError } = await supabase
    .from("categories")
    .select("id, business_id")
    .eq("id", categoryId)
    .maybeSingle()

  if (categoryError) {
    return { ok: false, error: "Could not load the category." }
  }

  if (!category) {
    return { ok: false, error: "Category not found." }
  }

  // First ownership wall: reject foreign categories before any write.
  if (isOwnershipMismatch(category.business_id, ownerBusinessIds)) {
    return { ok: false, error: "Category not found." }
  }

  // Second ownership wall: business_id comes from the verified category, never
  // the payload. RLS owner_insert_menu_items is the third.
  const { data: inserted, error: insertError } = await supabase
    .from("menu_items")
    .insert({
      business_id: category.business_id,
      category_id: category.id,
      name,
      description,
      price_cents: priceCents,
      display_order: 0,
      is_active: true,
      is_vegetarian: isVegetarian,
      is_spicy: isSpicy,
      is_chef_choice: isChefChoice,
      allergens,
      calories,
      image_url: null,
    })
    .select("id")

  if (insertError) {
    // menu_items_business_name_key: one item name per business.
    if (insertError.code === "23505") {
      return { ok: false, error: "An item with this name already exists." }
    }

    return { ok: false, error: "Could not create the item. Please try again." }
  }

  // An RLS-blocked or missing row yields no row: never report a false success.
  const itemId = inserted?.[0]?.id

  if (typeof itemId !== "string" || itemId.length === 0) {
    return { ok: false, error: "Could not create the item. Please try again." }
  }

  // Revalidate the dashboard and the guest menu for this business's slug.
  const slug = businesses.find(
    (business) => business.id === category.business_id,
  )?.slug

  revalidatePath("/dashboard")

  if (slug) {
    revalidatePath(`/m/${slug}`)
  }

  return { ok: true, itemId }
}

/**
 * Signs the current owner out and redirects to the login page.
 *
 * Uses the session-scoped server client (never the service-role key) so
 * Supabase clears the auth cookies on the server. `redirect` throws, so this
 * must not be wrapped in try/catch.
 */
export async function signOut(): Promise<void> {
  const supabase = await createServerSupabaseClient()
  await supabase.auth.signOut()
  redirect("/login")
}

export type UpdateItemImageResult =
  | { ok: true; imageUrl: string | null }
  | { ok: false; error: string }

/**
 * Uploads (or replaces) the image of a menu item owned by the signed-in owner.
 *
 * Security layering (BOLA / BFLA):
 *  1. Validate the file (size + MIME) and the target id before any I/O.
 *  2. Resolve the owner from the session (never a client-supplied id).
 *  3. Load the item, then reject it when its business is not one of the
 *     owner's (first wall; the public SELECT policy does not scope reads).
 *  4. Upload under `{business_id}/...` - storage policies check the folder
 *     against `businesses.owner_id = auth.uid()` (second wall).
 *  5. Scope the UPDATE by business_id and rely on RLS as the final wall.
 *
 * A failed UPDATE after a successful upload removes the orphaned object.
 * Passing a null file removes the current image instead.
 */
export async function updateItemImage(
  input: unknown,
  file: File | null,
): Promise<UpdateItemImageResult> {
  const id = parseItemIdInput(input)

  if (!id) {
    return { ok: false, error: "Invalid input." }
  }

  if (file) {
    const validation = validateImageFile(file)

    if (!validation.ok) {
      return { ok: false, error: validation.error }
    }
  }

  const user = await getSessionUser()

  if (!user) {
    return { ok: false, error: "You need to sign in again." }
  }

  const supabase = await createServerSupabaseClient()

  // Owners resolve their business(es) from the session, not from the payload.
  const { data: businesses, error: businessError } = await supabase
    .from("businesses")
    .select("id, slug")
    .eq("owner_id", user.id)

  if (businessError) {
    return { ok: false, error: "Could not verify ownership." }
  }

  if (!businesses || businesses.length === 0) {
    return { ok: false, error: "No business is linked to this account." }
  }

  const ownerBusinessIds = businesses.map((business) => business.id)

  // The public SELECT policy exposes every menu_items row, so this read is NOT
  // ownership-scoped by RLS. The explicit wall below is what protects foreign
  // items; a foreign item and a missing one return the same message (no
  // existence leak).
  const { data: item, error: itemError } = await supabase
    .from("menu_items")
    .select("id, business_id, image_url")
    .eq("id", id)
    .maybeSingle()

  if (itemError) {
    return { ok: false, error: "Could not load the item." }
  }

  if (!item) {
    return { ok: false, error: "Item not found." }
  }

  // First ownership wall: reject foreign items before any upload.
  if (isOwnershipMismatch(item.business_id, ownerBusinessIds)) {
    return { ok: false, error: "Item not found." }
  }

  const previousPath = storagePathFromPublicUrl(item.image_url)

  let nextUrl: string | null = null
  let uploadedPath: string | null = null

  if (file) {
    uploadedPath = buildImageObjectPath(
      item.business_id,
      file.type,
      crypto.randomUUID(),
    )

    const { error: uploadError } = await supabase.storage
      .from(IMAGE_BUCKET)
      .upload(uploadedPath, file, { contentType: file.type, upsert: false })

    if (uploadError) {
      return { ok: false, error: "Image upload failed. Please try again." }
    }

    const { data: publicUrl } = supabase.storage
      .from(IMAGE_BUCKET)
      .getPublicUrl(uploadedPath)

    nextUrl = publicUrl.publicUrl
  }

  // Second ownership wall: scope by business_id; RLS is the third.
  const { data: updated, error: updateError } = await supabase
    .from("menu_items")
    .update({ image_url: nextUrl })
    .eq("id", item.id)
    .eq("business_id", item.business_id)
    .select("id")

  if (updateError || !updated || updated.length === 0) {
    // Never leave an orphaned object behind when the row was not updated.
    if (uploadedPath) {
      await supabase.storage.from(IMAGE_BUCKET).remove([uploadedPath])
    }
    return { ok: false, error: "Could not save the image. Please try again." }
  }

  // Best-effort cleanup of the replaced/removed object. The DB row is already
  // correct, so a cleanup failure is logged, not surfaced as a user error.
  if (previousPath && previousPath !== uploadedPath) {
    const { error: removeError } = await supabase.storage
      .from(IMAGE_BUCKET)
      .remove([previousPath])

    if (removeError) {
      console.error("Previous image cleanup failed:", removeError.message)
    }
  }

  revalidatePath("/dashboard")

  const slug = businesses.find(
    (business) => business.id === item.business_id,
  )?.slug

  if (slug) {
    revalidatePath(`/m/${slug}`)
  }

  return { ok: true, imageUrl: nextUrl }
}

export type DeleteMenuItemResult =
  | { ok: true }
  | { ok: false; error: string }

/**
 * Permanently deletes a menu item owned by the signed-in owner.
 *
 * Security layering (BOLA / BFLA):
 *  1. Validate the payload before touching the database.
 *  2. Resolve the owner from the session (never a client-supplied id).
 *  3. Read the item's business_id and reject it before writing when it does
 *     not belong to one of the owner's businesses (first wall).
 *  4. Scope the DELETE by business_id as well (second wall).
 *  5. RLS owner_delete_menu_items is the final wall - never the only one.
 *
 * The image object is removed best-effort after the row is gone; a cleanup
 * failure is logged, never surfaced as a user error (the menu is already
 * correct without the row).
 */
export async function deleteMenuItem(
  input: unknown,
): Promise<DeleteMenuItemResult> {
  const id = parseItemIdInput(input)

  if (!id) {
    return { ok: false, error: "Invalid input." }
  }

  const user = await getSessionUser()

  if (!user) {
    return { ok: false, error: "You need to sign in again." }
  }

  const supabase = await createServerSupabaseClient()

  // Owners resolve their business(es) from the session, not from the payload.
  const { data: businesses, error: businessError } = await supabase
    .from("businesses")
    .select("id, slug")
    .eq("owner_id", user.id)

  if (businessError) {
    return { ok: false, error: "Could not verify ownership." }
  }

  if (!businesses || businesses.length === 0) {
    return { ok: false, error: "No business is linked to this account." }
  }

  const ownerBusinessIds = businesses.map((business) => business.id)

  // The public SELECT policy exposes every menu_items row, so this read is NOT
  // ownership-scoped by RLS. The explicit wall below is what protects foreign
  // items; a missing row and a foreign row produce the same message.
  const { data: item, error: itemError } = await supabase
    .from("menu_items")
    .select("id, business_id, image_url")
    .eq("id", id)
    .maybeSingle()

  if (itemError) {
    return { ok: false, error: "Could not load the item." }
  }

  if (!item) {
    return { ok: false, error: "Item not found." }
  }

  // First ownership wall: reject foreign items before any delete.
  if (isOwnershipMismatch(item.business_id, ownerBusinessIds)) {
    return { ok: false, error: "Item not found." }
  }

  // Second ownership wall: scope the DELETE by business_id; RLS is the third.
  const { data: deleted, error: deleteError } = await supabase
    .from("menu_items")
    .delete()
    .eq("id", item.id)
    .eq("business_id", item.business_id)
    .select("id")

  if (deleteError) {
    return { ok: false, error: "Delete failed. Please try again." }
  }

  // An RLS-blocked or already-removed row yields no rows: never report success.
  if (!deleted || deleted.length === 0) {
    return { ok: false, error: "Item not found or not owned." }
  }

  // Best-effort cleanup of the image object. The row is already gone, so a
  // cleanup failure is logged, not surfaced as a user error.
  const imagePath = storagePathFromPublicUrl(item.image_url)

  if (imagePath) {
    const { error: removeError } = await supabase.storage
      .from(IMAGE_BUCKET)
      .remove([imagePath])

    if (removeError) {
      console.error("Deleted item image cleanup failed:", removeError.message)
    }
  }

  revalidatePath("/dashboard")

  const slug = businesses.find(
    (business) => business.id === item.business_id,
  )?.slug

  if (slug) {
    revalidatePath(`/m/${slug}`)
  }

  return { ok: true }
}
