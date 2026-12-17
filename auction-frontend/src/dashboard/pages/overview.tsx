import { CreditCard, DollarSign, Users, Activity } from "lucide-react"
import { StatCard } from "@/dashboard/components/dashboard/stat-card"
import { RevenueChart } from "@/dashboard/components/dashboard/revenue-chart"
import { RecentOrders } from "@/dashboard/components/dashboard/recent-orders"
import { Button } from "@/dashboard/components/ui/button"
import { useAdminOverview } from "@/dashboard/hooks/use-stats"
import { getErrorMessage } from "@/lib/http"

const euro = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" })
const count = new Intl.NumberFormat("en-US")

export default function Overview() {
  const { data, isPending, isError, error, refetch } = useAdminOverview()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        <p className="mt-1 text-sm text-muted-foreground">How the platform is performing right now.</p>
      </div>

      {isPending && <p className="text-sm text-muted-foreground">Loading overview…</p>}

      {isError && (
        <div className="rounded-xl border border-destructive/40 p-4 text-sm">
          <p className="font-medium">Couldn’t load the overview</p>
          <p className="text-muted-foreground">{getErrorMessage(error, "Try again in a moment.")}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      )}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Total revenue"
              value={euro.format(data.totalRevenue)}
              change="From completed sales"
              icon={DollarSign}
            />
            <StatCard
              title="Users"
              value={count.format(data.totalUsers)}
              change="Registered accounts"
              icon={Users}
            />
            <StatCard
              title="Completed orders"
              value={count.format(data.completedOrders)}
              change="Paid orders"
              icon={CreditCard}
            />
            <StatCard
              title="Live auctions"
              value={count.format(data.liveAuctions)}
              change="Open for bidding"
              icon={Activity}
            />
          </div>
          <div className="grid gap-4 lg:grid-cols-7">
            <RevenueChart data={data.revenueByMonth} />
            <RecentOrders orders={data.recentOrders} />
          </div>
        </>
      )}
    </div>
  )
}
