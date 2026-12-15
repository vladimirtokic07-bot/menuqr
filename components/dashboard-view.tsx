"use client"

import { useRouter } from "next/navigation"
import { useMemo, useState, useTransition, type ReactNode } from "react"
import {
  BarChart3,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  LayoutGrid,
  Menu,
  Pencil,
  Plus,
  QrCode,
  ScanLine,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Users,
  UtensilsCrossed,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { AddItemDialog } from "@/components/add-item-dialog"
import { EditItemDialog } from "@/components/edit-item-dialog"
import { QrCodePreview } from "@/components/qr-code"
import { deleteMenuItem, signOut } from "@/lib/actions"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  filterItems,
  getItemStats,
  type DashboardCategoryRow,
  type DashboardItem,
} from "@/lib/dashboard"
import {
  EMPTY_ANALYTICS,
  type AnalyticsSummary,
  type DailyScanCount,
} from "@/lib/analytics"

type DashboardViewProps = {
  userEmail: string | null
  businessName: string | null
  liveMenuPath: string | null
  categories: DashboardCategoryRow[]
  items: DashboardItem[]
  analytics?: AnalyticsSummary
  loadError?: boolean
}

const navItems = [
  { label: "Menu items", icon: UtensilsCrossed, active: true },
  { label: "Categories", icon: LayoutGrid },
  { label: "QR code", icon: QrCode },
  { label: "Analytics", icon: BarChart3 },
  { label: "Settings", icon: Settings },
]

function initials(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return "?"

  const words = trimmed.split(/\s+/)
  const letters =
    words.length > 1 ? words.map((word) => word[0]).join("") : trimmed.slice(0, 2)

  return letters.toUpperCase().slice(0, 2)
}

function StatCard({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string
  value: string
  detail: string
  icon: typeof BarChart3
}) {
  return (
    <Card className="border-stone-200/80 bg-white shadow-none">
      <CardContent className="p-5">
        <div className="mb-5 flex items-center justify-between">
          <p className="text-xs font-medium text-stone-500">{label}</p>
          <span className="grid size-8 place-items-center rounded-lg bg-[#edf2ea] text-emerald-900">
            <Icon className="size-4" />
          </span>
        </div>
        <p className="font-serif text-3xl tracking-tight text-emerald-950">{value}</p>
        <p className="mt-1 text-xs text-stone-400">{detail}</p>
      </CardContent>
    </Card>
  )
}

function DailyBars({ daily }: { daily: DailyScanCount[] }) {
  if (daily.length === 0) return null

  const max = Math.max(1, ...daily.map((bar) => bar.count))

  return (
    <div className="flex items-end gap-2">
      {daily.map((bar) => {
        const empty = bar.count === 0
        const height = empty ? 4 : Math.max(6, Math.round((bar.count / max) * 96))
        return (
          <div key={bar.day} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex h-24 w-full items-end">
              <div
                className={`w-full rounded-t-md ${
                  empty ? "bg-stone-200" : "bg-emerald-900/80"
                }`}
                style={{ height: `${height}px` }}
                title={`${bar.day}: ${bar.count}`}
              />
            </div>
            <span className="text-[10px] text-stone-400">{bar.day.slice(5)}</span>
          </div>
        )
      })}
    </div>
  )
}

function StateCard({
  title,
  message,
  children,
}: {
  title: string
  message: string
  children?: ReactNode
}) {
  return (
    <div className="rounded-3xl border border-dashed border-stone-300 bg-white/70 px-6 py-16 text-center">
      <p className="font-serif text-2xl text-emerald-950">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-stone-500">{message}</p>
      {children}
    </div>
  )
}

function EmptyRow({ message, hint }: { message: string; hint?: string }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-sm text-stone-500">{message}</p>
      {hint ? <p className="mt-1 text-xs text-stone-400">{hint}</p> : null}
    </div>
  )
}

export function DashboardView({
  userEmail,
  businessName,
  liveMenuPath,
  categories,
  items,
  analytics = EMPTY_ANALYTICS,
  loadError = false,
}: DashboardViewProps) {
  const router = useRouter()
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("all")
  const [editingItem, setEditingItem] = useState<DashboardItem | null>(null)
  const [addingItem, setAddingItem] = useState(false)
  const [deletingItem, setDeletingItem] = useState<DashboardItem | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deletePending, startDeleteTransition] = useTransition()

  const filteredItems = useMemo(
    () => filterItems(items, search, category),
    [items, search, category],
  )
  const stats = getItemStats(items)

  function openDeleteDialog(item: DashboardItem) {
    setDeleteError(null)
    setDeletingItem(item)
  }

  function closeDeleteDialog() {
    if (deletePending) return
    setDeletingItem(null)
    setDeleteError(null)
  }

  function handleDelete() {
    if (!deletingItem) return
    setDeleteError(null)

    startDeleteTransition(async () => {
      let result

      try {
        result = await deleteMenuItem({ id: deletingItem.id })
      } catch {
        setDeleteError("Something went wrong. Please try again.")
        return
      }

      if (!result.ok) {
        setDeleteError(result.error)
        return
      }

      setDeletingItem(null)
      router.refresh()
    })
  }

  const avatar = businessName
    ? initials(businessName)
    : userEmail
      ? initials(userEmail)
      : "?"
  const workspaceName = businessName ?? "No business linked"

  return (
    <div className="min-h-screen bg-[#f7f7f4] text-emerald-950">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-stone-200 bg-white lg:flex">
        <div className="flex h-16 items-center gap-2 border-b border-stone-100 px-6">
          <span className="grid size-8 place-items-center rounded-lg bg-emerald-900 text-lime-300">
            <QrCode className="size-4" />
          </span>
          <span className="font-semibold tracking-tight">
            Menu<span className="text-emerald-600">QR</span>
          </span>
        </div>
        <div className="flex flex-1 flex-col px-3 py-5">
          <p className="px-3 pb-3 text-[10px] font-bold uppercase tracking-[.2em] text-stone-400">
            Workspace
          </p>
          <nav className="flex flex-col gap-1">
            {navItems.map(({ label, icon: Icon, active }) => {
              const href =
                label === "QR code"
                  ? liveMenuPath ?? "#"
                  : `#${label.toLowerCase().replace(" ", "-")}`
              return (
                <a
                  key={label}
                  href={href}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#edf2ea] text-emerald-900"
                      : "text-stone-500 hover:bg-stone-50 hover:text-emerald-900"
                  }`}
                >
                  <Icon className="size-4" />
                  {label}
                  {label === "QR code" && <ExternalLink className="ml-auto size-3" />}
                </a>
              )
            })}
          </nav>
          <div className="mt-auto rounded-2xl bg-emerald-950 p-4 text-white">
            <p className="text-xs font-semibold">Need a hand?</p>
            <p className="mt-1 text-[11px] leading-5 text-white/60">
              Our team is here to help you make the most of your menu.
            </p>
            <button className="mt-3 flex items-center gap-1 text-xs font-semibold text-lime-300">
              Visit help center <ChevronRight className="size-3" />
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-stone-200/80 bg-[#f7f7f4]/90 px-4 backdrop-blur sm:px-8">
          <div className="flex items-center gap-3">
            <button
              className="grid size-9 place-items-center rounded-lg border border-stone-200 bg-white lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="size-4" />
            </button>
            <div>
              <p className="text-sm font-semibold text-emerald-950">{workspaceName}</p>
              <p className="hidden text-[11px] text-stone-400 sm:block">Restaurant workspace</p>
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-2 rounded-full p-1.5 pr-2 transition-colors hover:bg-white">
              <span className="grid size-8 place-items-center rounded-full bg-amber-200 text-[11px] font-bold text-amber-900">
                {avatar}
              </span>
              <span className="hidden max-w-[180px] truncate text-sm font-medium text-stone-600 sm:block">
                {userEmail ?? "Signed in"}
              </span>
              <ChevronDown className="size-3.5 text-stone-400" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem>Account settings</DropdownMenuItem>
              <DropdownMenuItem>Team members</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => void signOut()}>
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <main className="mx-auto max-w-[1440px] px-4 py-7 sm:px-8">
          {loadError ? (
            <StateCard
              title="Something went wrong"
              message="Could not load your menu data - refresh or try again."
            >
              <a
                href="/dashboard"
                className="mt-5 inline-flex items-center gap-2 rounded-md bg-emerald-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-800"
              >
                Refresh
              </a>
            </StateCard>
          ) : businessName === null ? (
            <StateCard
              title="No business linked yet."
              message="Link your account to a business by following the manual linking step in docs/seed.sql, then refresh this page."
            />
          ) : (
            <>
              <div className="mb-7 flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[.2em] text-emerald-600">
                    Overview
                  </p>
                  <h1 className="mt-1 font-serif text-4xl tracking-tight text-emerald-950">
                    Good morning.
                  </h1>
                  <p className="mt-2 text-sm text-stone-500">
                    Here&apos;s what&apos;s happening with your menu today.
                  </p>
                </div>
                {liveMenuPath && (
                  <a
                    href={liveMenuPath}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex w-fit items-center gap-2 rounded-md border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-emerald-950 transition-colors hover:bg-stone-50"
                  >
                    <ExternalLink className="size-4" />
                    View live menu
                  </a>
                )}
              </div>

              <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <StatCard
                  label="Total items"
                  value={String(stats.total)}
                  detail={`${stats.total} on your menu`}
                  icon={UtensilsCrossed}
                />
                <StatCard
                  label="Active items"
                  value={String(stats.active)}
                  detail={`${stats.total - stats.active} paused`}
                  icon={LayoutGrid}
                />
                <StatCard
                  label="Scans today"
                  value={String(analytics.scansToday)}
                  detail="Since UTC midnight"
                  icon={ScanLine}
                />
                <StatCard
                  label="Scans last 7 days"
                  value={String(analytics.scans7Days)}
                  detail="Includes today"
                  icon={TrendingUp}
                />
                <StatCard
                  label="Total scans"
                  value={String(analytics.totalScans)}
                  detail="All time"
                  icon={BarChart3}
                />
                <StatCard
                  label="Unique visitors"
                  value={String(analytics.uniqueVisitors)}
                  detail="Distinct IPs · 7 days"
                  icon={Users}
                />
              </div>

              <Card
                id="analytics"
                className="mb-8 border-stone-200/80 bg-white shadow-none"
              >
                <CardHeader className="flex flex-row items-center justify-between gap-3 p-5 pb-0">
                  <CardTitle className="font-serif text-xl text-emerald-950">
                    Scans · last 7 days
                  </CardTitle>
                  <span className="text-xs text-stone-400">
                    {analytics.scans7Days} total
                  </span>
                </CardHeader>
                <CardContent className="p-5">
                  <DailyBars daily={analytics.daily} />
                </CardContent>
              </Card>

              <div className="grid gap-6 xl:grid-cols-[1fr_310px]">
                <Card className="border-stone-200/80 bg-white shadow-none">
                  <CardHeader className="flex flex-row items-center justify-between gap-3 p-5">
                    <CardTitle className="font-serif text-xl text-emerald-950">
                      Menu items
                    </CardTitle>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-stone-400">
                        {filteredItems.length} of {items.length}
                      </span>
                      <Button size="sm" onClick={() => setAddingItem(true)}>
                        <Plus /> Add item
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="flex flex-col gap-3 border-b border-stone-100 p-4 sm:flex-row">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-2.5 size-4 text-stone-400" />
                        <Input
                          value={search}
                          onChange={(event) => setSearch(event.target.value)}
                          placeholder="Search menu items"
                          className="pl-9"
                        />
                      </div>
                      <Select
                        value={category}
                        onValueChange={(value) => setCategory(value ?? "all")}
                      >
                        <SelectTrigger className="w-full sm:w-44">
                          <SlidersHorizontal className="size-4 text-stone-400" />
                          <SelectValue placeholder="All categories" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="all">All categories</SelectItem>
                            {categories.map((option) => (
                              <SelectItem key={option.id} value={option.name}>
                                {option.name}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </div>

                    {items.length === 0 ? (
                      <EmptyRow
                        message="No menu items yet."
                        hint="Your menu has no items to display."
                      />
                    ) : filteredItems.length === 0 ? (
                      <EmptyRow message="No dishes match your search." />
                    ) : (
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow className="hover:bg-transparent">
                              <TableHead className="pl-5">Item</TableHead>
                              <TableHead>Category</TableHead>
                              <TableHead>Price</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead className="pr-5 text-right">Actions</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {filteredItems.map((item) => (
                              <TableRow key={item.id}>
                                <TableCell className="min-w-[240px] pl-5">
                                  <div className="flex items-center gap-3">
                                    {item.imageUrl ? (
                                      // Plain img on purpose: remote Supabase
                                      // Storage URL, no next/image loader.
                                      <img
                                        src={item.imageUrl}
                                        alt=""
                                        className="size-10 shrink-0 rounded-lg object-cover"
                                      />
                                    ) : (
                                      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#edf2ea] text-sm font-semibold text-emerald-900">
                                        {initials(item.name)}
                                      </span>
                                    )}
                                    <div>
                                      <p className="font-medium text-emerald-950">
                                        {item.name}
                                      </p>
                                      <p className="max-w-[220px] truncate text-xs text-stone-400">
                                        {item.description}
                                      </p>
                                    </div>
                                  </div>
                                </TableCell>
                                <TableCell className="text-stone-500">
                                  {item.category || "Uncategorized"}
                                </TableCell>
                                <TableCell className="font-medium text-emerald-950">
                                  {item.price}
                                </TableCell>
                                <TableCell>
                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                                      item.isActive
                                        ? "bg-emerald-50 text-emerald-700"
                                        : "bg-stone-100 text-stone-500"
                                    }`}
                                  >
                                    <span
                                      className={`size-1.5 rounded-full ${
                                        item.isActive ? "bg-emerald-500" : "bg-stone-400"
                                      }`}
                                    />
                                    {item.isActive ? "Active" : "Paused"}
                                  </span>
                                </TableCell>
                                <TableCell className="pr-5 text-right">
                                  <div className="flex items-center justify-end gap-1">
                                    <Button
                                      variant="ghost"
                                      size="icon-sm"
                                      aria-label={`Edit ${item.name}`}
                                      onClick={() => setEditingItem(item)}
                                    >
                                      <Pencil />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon-sm"
                                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                      aria-label={`Delete ${item.name}`}
                                      onClick={() => openDeleteDialog(item)}
                                    >
                                      <Trash2 />
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="border-stone-200/80 bg-emerald-950 text-white shadow-none">
                  <CardHeader className="p-5">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[.2em] text-lime-300">
                          Your QR code
                        </p>
                        <CardTitle className="mt-2 font-serif text-2xl font-normal text-white">
                          Scan to view menu
                        </CardTitle>
                      </div>
                      <QrCode className="size-5 text-lime-300" />
                    </div>
                  </CardHeader>
                  <CardContent className="p-5 pt-0">
                    {liveMenuPath ? (
                      // slug is derived from liveMenuPath because app/dashboard/page.tsx
                      // is out of scope for P3-T5; that page always builds liveMenuPath
                      // as `/m/${business.slug}`, so the "/m/" prefix is guaranteed here.
                      <QrCodePreview slug={liveMenuPath.slice("/m/".length)} />
                    ) : null}
                    {liveMenuPath && (
                      <a
                        href={liveMenuPath}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-4 flex items-center gap-1 text-xs font-medium text-lime-300 hover:underline"
                      >
                        <ExternalLink className="size-3" />
                        Open live menu
                      </a>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </main>
      </div>
      {editingItem ? (
        <EditItemDialog
          item={editingItem}
          onClose={() => setEditingItem(null)}
        />
      ) : null}
      {addingItem ? (
        <AddItemDialog
          categories={categories}
          onClose={() => setAddingItem(false)}
        />
      ) : null}
      {deletingItem ? (
        <Dialog
          open
          onOpenChange={(next) => {
            if (!next) closeDeleteDialog()
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Delete {deletingItem.name}?</DialogTitle>
              <DialogDescription>
                This permanently removes the item from your dashboard and the
                guest menu. This action cannot be undone.
              </DialogDescription>
            </DialogHeader>

            {deleteError ? (
              <p role="alert" className="text-sm text-destructive">
                {deleteError}
              </p>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={closeDeleteDialog}
                disabled={deletePending}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleDelete}
                disabled={deletePending}
              >
                {deletePending ? "Deleting…" : "Delete item"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  )
}
