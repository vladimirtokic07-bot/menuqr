"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import { getSessionUser } from "@/lib/auth"
import { createServerSupabaseClient } from "@/lib/supabase"
import { isOwnershipMismatch, parseEditItemInput } from "@/lib/item-edit"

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

  // Note: foreign items resolve to "Item not found." on purpose. The RLS-scoped
  // SELECT filters out rows owned by other businesses, so a missing row and a
  // foreign row look identical here - this avoids leaking item existence.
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
