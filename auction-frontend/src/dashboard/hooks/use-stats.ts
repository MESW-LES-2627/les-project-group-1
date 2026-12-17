import { useQuery } from "@tanstack/react-query"
import { fetchAdminAnalytics, fetchAdminOverview } from "@/dashboard/lib/stats-api"

/** Overview totals, monthly revenue and recent orders. */
export function useAdminOverview() {
  return useQuery({
    queryKey: ["admin-stats", "overview"],
    queryFn: fetchAdminOverview,
    retry: false,
  })
}

/** Statistics about auctions and sales. */
export function useAdminAnalytics() {
  return useQuery({
    queryKey: ["admin-stats", "analytics"],
    queryFn: fetchAdminAnalytics,
    retry: false,
  })
}
