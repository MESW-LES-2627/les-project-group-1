import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { fetchClubSales, type ClubSalesParams } from "@/dashboard/lib/sales-api"

/** React Query hook for the club's completed and cancelled sales. */
export function useClubSales(params: ClubSalesParams, enabled = true) {
  return useQuery({
    queryKey: ["club-sales", params],
    queryFn: () => fetchClubSales(params),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
  })
}
