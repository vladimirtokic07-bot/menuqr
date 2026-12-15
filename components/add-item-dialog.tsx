"use client"

import { useRouter } from "next/navigation"
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ChangeEvent,
  type FormEvent,
} from "react"
import { ImagePlus, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { createMenuItem, updateItemImage } from "@/lib/actions"
import type { DashboardCategoryRow } from "@/lib/dashboard"
import {
  ALLERGENS_MAX_ITEMS,
  CALORIES_MAX,
  ITEM_NAME_MAX_LENGTH,
  parseAllergens,
  parseCaloriesInput,
  type CreateItemInput,
} from "@/lib/item-create"
import {
  DESCRIPTION_MAX_LENGTH,
  parsePriceToCents,
} from "@/lib/item-edit"
import { validateImageFile } from "@/lib/image-upload"

type AddItemDialogProps = {
  categories: DashboardCategoryRow[]
  onClose: () => void
}

type BadgeKey = "isVegetarian" | "isSpicy" | "isChefChoice"

const badgeOptions: { key: BadgeKey; label: string }[] = [
  { key: "isVegetarian", label: "Vegetarian" },
  { key: "isSpicy", label: "Spicy" },
  { key: "isChefChoice", label: "Chef's choice" },
]

/**
 * Modal form that creates a new menu item (P4-T3).
 *
 * The item is created first via `createMenuItem`, then the optional photo is
 * uploaded through the existing `updateItemImage` action (no duplicated upload
 * logic). If the create succeeds but the photo upload fails, the form locks
 * and the footer switches to "Retry image" / "Close" so the user can never
 * re-submit the create form and hit a confusing duplicate-name error.
 */
export function AddItemDialog({ categories, onClose }: AddItemDialogProps) {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState("")
  const [categoryId, setCategoryId] = useState(() => categories[0]?.id ?? "")
  const [price, setPrice] = useState("")
  const [description, setDescription] = useState("")
  const [badges, setBadges] = useState<Record<BadgeKey, boolean>>({
    isVegetarian: false,
    isSpicy: false,
    isChefChoice: false,
  })
  const [allergensInput, setAllergensInput] = useState("")
  const [caloriesInput, setCaloriesInput] = useState("")
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [createdItemId, setCreatedItemId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [imageError, setImageError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  // Single blob-URL owner: the cleanup runs on every replacement and on
  // unmount, so no explicit revoke is needed elsewhere.
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  function setBadge(key: BadgeKey, checked: boolean) {
    setBadges((current) => ({ ...current, [key]: checked }))
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null
    setImageError(null)

    if (!file) {
      setPendingFile(null)
      setPreviewUrl(null)
      return
    }

    const validation = validateImageFile(file)

    if (!validation.ok) {
      setImageError(validation.error)
      setPendingFile(null)
      setPreviewUrl(null)
      event.target.value = ""
      return
    }

    setPendingFile(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  function clearSelection() {
    setPendingFile(null)
    setPreviewUrl(null)
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  function handleClose() {
    if (pending) return
    // Item created but the photo did not land: refresh so the new item shows
    // up in the dashboard without its image instead of leaving it stale.
    if (createdItemId) router.refresh()
    onClose()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (createdItemId) return
    setError(null)

    const trimmedName = name.trim()

    if (!trimmedName) {
      setError("Enter an item name.")
      return
    }

    if (trimmedName.length > ITEM_NAME_MAX_LENGTH) {
      setError(`Name must be ${ITEM_NAME_MAX_LENGTH} characters or fewer.`)
      return
    }

    if (!categoryId) {
      setError("Choose a category.")
      return
    }

    const priceCents = parsePriceToCents(price)

    if (priceCents === null) {
      setError("Enter a valid price (0 to 10,000.00, up to two decimals).")
      return
    }

    if (description.length > DESCRIPTION_MAX_LENGTH) {
      setError(
        `Description must be ${DESCRIPTION_MAX_LENGTH} characters or fewer.`,
      )
      return
    }

    const parsedAllergens = parseAllergens(allergensInput)

    if (!parsedAllergens.ok) {
      setError(parsedAllergens.error)
      return
    }

    const parsedCalories = parseCaloriesInput(caloriesInput)

    if (!parsedCalories.ok) {
      setError(parsedCalories.error)
      return
    }

    const payload: CreateItemInput = {
      name: trimmedName,
      categoryId,
      priceCents,
      description,
      isVegetarian: badges.isVegetarian,
      isSpicy: badges.isSpicy,
      isChefChoice: badges.isChefChoice,
      allergens: parsedAllergens.value,
      calories: parsedCalories.value,
    }

    startTransition(async () => {
      let result

      try {
        result = await createMenuItem(payload)
      } catch {
        setError("Something went wrong. Please try again.")
        return
      }

      if (!result.ok) {
        setError(result.error)
        return
      }

      const itemId = result.itemId

      if (!pendingFile) {
        router.refresh()
        onClose()
        return
      }

      // The item now exists: lock the form so a retry can never create a
      // duplicate, and attempt the optional photo upload.
      setCreatedItemId(itemId)

      let uploadError: string | null = null

      try {
        const imageResult = await updateItemImage({ id: itemId }, pendingFile)

        if (!imageResult.ok) {
          uploadError = imageResult.error
        }
      } catch {
        uploadError = "Image upload failed. Please try again."
      }

      if (uploadError !== null) {
        setImageError(uploadError)
        return
      }

      router.refresh()
      onClose()
    })
  }

  function handleRetryImage() {
    if (!createdItemId || !pendingFile || pending) return
    setImageError(null)

    startTransition(async () => {
      let result

      try {
        result = await updateItemImage({ id: createdItemId }, pendingFile)
      } catch {
        setImageError("Image upload failed. Please try again.")
        return
      }

      if (!result.ok) {
        setImageError(result.error)
        return
      }

      router.refresh()
      onClose()
    })
  }

  const formLocked = pending || createdItemId !== null
  const partialSuccess = createdItemId !== null
  const noCategories = categories.length === 0

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) handleClose()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add menu item</DialogTitle>
          <DialogDescription>
            Create a new dish and place it in one of your menu categories.
          </DialogDescription>
        </DialogHeader>

        <form className="grid gap-4" onSubmit={handleSubmit}>
          <div className="grid gap-1.5">
            <Label htmlFor="new-item-name">Name</Label>
            <Input
              id="new-item-name"
              autoComplete="off"
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={formLocked}
              placeholder="e.g. Grilled octopus"
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="new-item-category">Category</Label>
            <Select
              value={categoryId || null}
              onValueChange={(value) =>
                setCategoryId(typeof value === "string" ? value : "")
              }
              disabled={formLocked || noCategories}
            >
              <SelectTrigger id="new-item-category" className="w-full">
                <SelectValue placeholder="Choose a category" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {categories.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            {noCategories ? (
              <p className="text-xs text-stone-400">
                No categories exist yet. Add a category before creating menu
                items.
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="new-item-price">Price (USD)</Label>
              <Input
                id="new-item-price"
                inputMode="decimal"
                autoComplete="off"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                disabled={formLocked}
                placeholder="0.00"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="new-item-calories">Calories (optional)</Label>
              <Input
                id="new-item-calories"
                inputMode="numeric"
                autoComplete="off"
                value={caloriesInput}
                onChange={(event) => setCaloriesInput(event.target.value)}
                disabled={formLocked}
                placeholder={`0-${CALORIES_MAX}`}
              />
            </div>
          </div>

          <div className="grid gap-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="new-item-description">Description</Label>
              <span className="text-xs text-stone-400">
                {description.length}/{DESCRIPTION_MAX_LENGTH}
              </span>
            </div>
            <Textarea
              id="new-item-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={formLocked}
              rows={3}
            />
          </div>

          <div className="grid gap-1.5">
            <Label>Badges</Label>
            <div className="grid gap-2 rounded-lg border border-stone-200 px-3 py-2">
              {badgeOptions.map(({ key, label }) => (
                <div key={key} className="flex items-center justify-between">
                  <Label htmlFor={`new-item-${key}`} className="font-normal">
                    {label}
                  </Label>
                  <Switch
                    id={`new-item-${key}`}
                    checked={badges[key]}
                    onCheckedChange={(checked) => setBadge(key, checked)}
                    disabled={formLocked}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="new-item-allergens">Allergens</Label>
            <Input
              id="new-item-allergens"
              autoComplete="off"
              value={allergensInput}
              onChange={(event) => setAllergensInput(event.target.value)}
              disabled={formLocked}
              placeholder="e.g. Dairy, Nuts"
            />
            <p className="text-xs text-stone-400">
              Separate allergens with commas (up to {ALLERGENS_MAX_ITEMS}).
            </p>
          </div>

          <div className="grid gap-1.5">
            <Label>Image (optional)</Label>
            <div className="flex items-center gap-3">
              <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
                {previewUrl ? (
                  // Plain img on purpose: blob preview of a local file.
                  <img
                    src={previewUrl}
                    alt=""
                    className="size-full object-cover"
                  />
                ) : (
                  <ImagePlus className="size-5 text-stone-400" />
                )}
              </div>
              <div className="flex flex-col gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleFileChange}
                  disabled={formLocked}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={formLocked}
                >
                  {previewUrl ? "Choose another" : "Choose image"}
                </Button>
                {pendingFile && !formLocked ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    onClick={clearSelection}
                  >
                    <Trash2 /> Remove
                  </Button>
                ) : null}
              </div>
            </div>
            <p className="text-xs text-stone-400">
              JPG, PNG or WebP, up to 2 MB.
            </p>
            {imageError ? (
              <p role="alert" className="text-sm text-destructive">
                {imageError}
              </p>
            ) : null}
            {partialSuccess ? (
              <p className="text-xs text-stone-500">
                The item was created, but the photo could not be saved. Retry
                the photo, or close and add it later from the item editor.
              </p>
            ) : null}
          </div>

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            {partialSuccess ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClose}
                  disabled={pending}
                >
                  Close
                </Button>
                <Button
                  type="button"
                  onClick={handleRetryImage}
                  disabled={pending}
                >
                  {pending ? "Uploading…" : "Retry image"}
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClose}
                  disabled={pending}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={pending || noCategories}>
                  {pending ? "Saving…" : "Add item"}
                </Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
