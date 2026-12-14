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
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { updateItemImage, updateMenuItem } from "@/lib/actions"
import type { DashboardItem } from "@/lib/dashboard"
import {
  DESCRIPTION_MAX_LENGTH,
  centsToInputString,
  parsePriceToCents,
} from "@/lib/item-edit"
import { validateImageFile } from "@/lib/image-upload"

type EditItemDialogProps = {
  item: DashboardItem
  onClose: () => void
}

/**
 * Modal editor for a single menu item (price, description, visibility, image).
 * Mounted only while an item is selected, so its local state initializes from
 * that item. Image changes save independently from the text fields because
 * they upload a binary file through a separate server action.
 */
export function EditItemDialog({ item, onClose }: EditItemDialogProps) {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [price, setPrice] = useState(() => centsToInputString(item.priceCents))
  const [description, setDescription] = useState(item.description)
  const [isActive, setIsActive] = useState(item.isActive)
  const [imageUrl, setImageUrl] = useState(item.imageUrl)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [imageError, setImageError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const [imagePending, startImageTransition] = useTransition()

  // Single blob-URL owner: the cleanup runs on every replacement and on
  // unmount, so no explicit revoke is needed elsewhere.
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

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

  function saveImage(file: File | null) {
    setImageError(null)

    startImageTransition(async () => {
      let result

      try {
        result = await updateItemImage({ id: item.id }, file)
      } catch {
        setImageError("Image upload failed. Please try again.")
        return
      }

      if (!result.ok) {
        setImageError(result.error)
        return
      }

      setImageUrl(result.imageUrl)
      clearSelection()
      router.refresh()
    })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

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

    startTransition(async () => {
      let result

      try {
        result = await updateMenuItem({
          id: item.id,
          priceCents,
          description,
          isActive,
        })
      } catch {
        setError("Something went wrong. Please try again.")
        return
      }

      if (!result.ok) {
        setError(result.error)
        return
      }

      router.refresh()
      onClose()
    })
  }

  const shownImage = previewUrl ?? imageUrl
  const imageBusy = imagePending || pending

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit {item.name}</DialogTitle>
          <DialogDescription>
            Update the price, description, visibility, or photo of this menu
            item.
          </DialogDescription>
        </DialogHeader>

        <form className="grid gap-4" onSubmit={handleSubmit}>
          <div className="grid gap-1.5">
            <Label>Image</Label>
            <div className="flex items-center gap-3">
              <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
                {shownImage ? (
                  // Plain img on purpose: remote Supabase Storage URL, no
                  // next/image loader is configured for this project.
                  <img
                    src={shownImage}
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
                  disabled={imageBusy}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={imageBusy}
                >
                  {shownImage ? "Choose another" : "Choose image"}
                </Button>
                {imageUrl && !pendingFile ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    onClick={() => saveImage(null)}
                    disabled={imageBusy}
                  >
                    <Trash2 /> Remove image
                  </Button>
                ) : null}
                {pendingFile ? (
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => saveImage(pendingFile)}
                      disabled={imageBusy}
                    >
                      {imagePending ? "Saving…" : "Save image"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={clearSelection}
                      disabled={imageBusy}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
            <p className="text-xs text-stone-400">JPG, PNG or WebP, up to 2 MB.</p>
            {imageError ? (
              <p role="alert" className="text-sm text-destructive">
                {imageError}
              </p>
            ) : null}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="item-price">Price (USD)</Label>
            <Input
              id="item-price"
              inputMode="decimal"
              autoComplete="off"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              disabled={pending}
            />
          </div>

          <div className="grid gap-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="item-description">Description</Label>
              <span className="text-xs text-stone-400">
                {description.length}/{DESCRIPTION_MAX_LENGTH}
              </span>
            </div>
            <Textarea
              id="item-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={pending}
              rows={3}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-stone-200 px-3 py-2">
            <div>
              <Label htmlFor="item-active">Visible to guests</Label>
              <p className="text-xs text-stone-400">
                Paused items are hidden from the guest menu.
              </p>
            </div>
            <Switch
              id="item-active"
              checked={isActive}
              onCheckedChange={(checked) => setIsActive(checked)}
              disabled={pending}
            />
          </div>

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
