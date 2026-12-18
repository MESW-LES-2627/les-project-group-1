import { Activity, Ban, CheckCircle2, Clock, CreditCard, DollarSign, Gavel, TrendingUp } from "lucide-react"
import { StatCard } from "@/dashboard/components/dashboard/stat-card"
import { RevenueChart } from "@/dashboard/components/dashboard/revenue-chart"
import { Button } from "@/dashboard/components/ui/button"
import { useAdminAnalytics } from "@/dashboard/hooks/use-stats"
import { getErrorMessage } from "@/lib/http"

const euro = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" })
const count = new Intl.NumberFormat("en-US")

export default function Analytics() {
  const { data, isPending, isError, error, refetch } = useAdminAnalytics()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
        <p className="mt-1 text-sm text-muted-foreground">Statistics about auctions and sales across the platform.</p>
      </div>

      {isPending && <p className="text-sm text-muted-foreground">Loading analytics…</p>}

      {isError && (
        <div className="rounded-xl border border-destructive/40 p-4 text-sm">
          <p className="font-medium">Couldn’t load analytics</p>
          <p className="text-muted-foreground">{getErrorMessage(error, "Try again in a moment.")}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      )}

      {data && (
        <>
          <section className="space-y-4">
            <h2 className="text-lg font-semibold">Auctions</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <StatCard
                title="Total auctions"
                value={count.format(data.auctions.total)}
                change="Approved items listed"
                icon={Gavel}
              />
              <StatCard
                title="Live auctions"
                value={count.format(data.auctions.active)}
                change="Open for bidding"
                icon={Activity}
              />
              <StatCard
                title="Scheduled"
                value={count.format(data.auctions.scheduled)}
                change="Starting soon"
                icon={Clock}
              />
              <StatCard
                title="Completed"
                value={count.format(data.auctions.completed)}
                change="Auctions ended"
                icon={CheckCircle2}
              />
              <StatCard
                title="Cancelled"
                value={count.format(data.auctions.cancelled)}
                change="Stopped before payment"
                icon={Ban}
              />
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-lg font-semibold">Sales</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard
                title="Total revenue"
                value={euro.format(data.sales.totalRevenue)}
                change="From completed sales"
                icon={DollarSign}
              />
              <StatCard
                title="Completed orders"
                value={count.format(data.sales.completedOrders)}
                change="Paid orders"
                icon={CreditCard}
              />
              <StatCard
                title="Average sale price"
                value={euro.format(data.sales.averageSalePrice)}
                change="Per completed order"
                icon={TrendingUp}
              />
            </div>
            <div className="grid gap-4 lg:grid-cols-7">
              <RevenueChart data={data.sales.revenueByMonth} />
            </div>
          </section>
        </>
      )}
    </div>
  )
}
