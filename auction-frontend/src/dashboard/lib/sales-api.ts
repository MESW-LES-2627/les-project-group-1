import { http } from "@/lib/http"

/** API calls for the club's completed and cancelled sales history. */

export type SaleStatus = "completed" | "cancelled"

export interface ClubSale {
  id: string
  status: SaleStatus
  listingId: number | null
  itemName: string
  images: string[]
  /** The price the item was sold for. Null for cancelled sales, which were not sold. */
  finalPrice: number | null
  currency: string
  buyerUsername: string | null
  buyerEmail: string | null
  cancellationReason: string | null
  paymentStatus: string | null
  auctionEndsAt: string | null
  completedAt: string | null
  cancelledAt: string | null
  date: string
}

export interface ClubSalesSummary {
  completedCount: number
  cancelledCount: number
  totalRevenue: number
}

export interface ClubSalesParams {
  page: number
  limit: number
  status?: SaleStatus
}

export interface ClubSalesPage {
  items: ClubSale[]
  total: number
  summary: ClubSalesSummary
}

export async function fetchClubSales(params: ClubSalesParams): Promise<ClubSalesPage> {
  const { data } = await http.get<ClubSalesPage>("/clubs/me/sales", { params })
  return data
}
