"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition, type FormEvent } from "react"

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
import { updateMenuItem } from "@/lib/actions"
import type { DashboardItem } from "@/lib/dashboard"
import {
  DESCRIPTION_MAX_LENGTH,
  centsToInputString,
  parsePriceToCents,
} from "@/lib/item-edit"

type EditItemDialogProps = {
  item: DashboardItem
  onClose: () => void
}

/**
 * Modal editor for a single menu item (price, description, visibility).
 * Mounted only while an item is selected, so its local state initializes from
 * that item. On success the dashboard is refreshed and the dialog closes.
 */
export function EditItemDialog({ item, onClose }: EditItemDialogProps) {
  const router = useRouter()
  const [price, setPrice] = useState(() => centsToInputString(item.priceCents))
  const [description, setDescription] = useState(item.description)
  const [isActive, setIsActive] = useState(item.isActive)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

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
      const result = await updateMenuItem({
        id: item.id,
        priceCents,
        description,
        isActive,
      })

      if (!result.ok) {
        setError(result.error)
        return
      }

      router.refresh()
      onClose()
    })
  }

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
            Update the price, description, or visibility of this menu item.
          </DialogDescription>
        </DialogHeader>

        <form className="grid gap-4" onSubmit={handleSubmit}>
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
