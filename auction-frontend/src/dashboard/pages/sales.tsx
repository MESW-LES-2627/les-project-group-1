import { useEffect, useState } from "react"
import { Ban, Banknote, CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react"
import { useClubSales } from "@/dashboard/hooks/use-sales"
import { getClubErrorMessage } from "@/dashboard/lib/club-errors"
import type { SaleStatus } from "@/dashboard/lib/sales-api"
import { ClubSalesTable } from "@/dashboard/components/dashboard/club-sales-table"
import { selectClass } from "@/dashboard/components/dashboard/field"
import { Card, CardContent, CardHeader, CardTitle } from "@/dashboard/components/ui/card"
import { Button } from "@/dashboard/components/ui/button"

/**
 * The club's sales history: completed sales with the final price (revenue) and cancelled sales
 * (items that were not sold). The status filter narrows the list to one kind of sale.
 */

const PAGE_SIZE = 10

const euro = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" })

export default function Sales() {
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState<SaleStatus | "">("")

  const { data, isPending, isError, error, refetch, isPlaceholderData } = useClubSales({
    page,
    limit: PAGE_SIZE,
    status: filter || undefined,
  })

  const total = data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const to = Math.min(page * PAGE_SIZE, total)
  const summary = data?.summary

  useEffect(() => {
    if (data && page > 1 && data.items.length === 0) setPage((p) => p - 1)
  }, [data, page])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Sales</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your completed sales and the items whose sale was cancelled.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total revenue</CardTitle>
            <Banknote className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold">{euro.format(summary?.totalRevenue ?? 0)}</div>
            <p className="text-xs text-muted-foreground">From completed sales</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Completed sales</CardTitle>
            <CheckCircle2 className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold">{summary?.completedCount ?? 0}</div>
            <p className="text-xs text-muted-foreground">Items sold and paid for</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Cancelled sales</CardTitle>
            <Ban className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold">{summary?.cancelledCount ?? 0}</div>
            <p className="text-xs text-muted-foreground">Items that were not sold</p>
          </CardContent>
        </Card>
      </div>

      <div>
        <select
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value as SaleStatus | "")
            setPage(1)
          }}
          aria-label="Filter by sale status"
          className={`${selectClass} sm:w-64`}
        >
          <option value="">All sales</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {isPending && <p className="text-sm text-muted-foreground">Loading sales…</p>}

      {isError && (
        <div className="rounded-xl border border-destructive/40 p-4 text-sm">
          <p className="font-medium">Couldn’t load your sales</p>
          <p className="text-muted-foreground">{getClubErrorMessage(error)}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      )}

      {data && (
        <div className={isPlaceholderData ? "opacity-60 transition-opacity" : "transition-opacity"}>
          <ClubSalesTable data={data.items} />

          <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
            <span>
              {from}–{to} of {total}
            </span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setPage((p) => p - 1)} disabled={page <= 1}>
                <ChevronLeft /> Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => p + 1)}
                disabled={page >= totalPages || isPlaceholderData}
              >
                Next <ChevronRight />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
