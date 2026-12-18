import { http } from "@/lib/http"

/** Platform-wide statistics for the admin dashboard. */

export interface RevenueMonth {
  month: string
  revenue: number
}

export interface RecentOrder {
  id: number
  itemName: string
  buyerUsername: string
  buyerEmail: string | null
  amount: number
  currency: string
  paymentStatus: string
  createdAt: string
  paidAt: string | null
}

export interface AdminOverview {
  totalRevenue: number
  totalUsers: number
  completedOrders: number
  liveAuctions: number
  revenueByMonth: RevenueMonth[]
  recentOrders: RecentOrder[]
}

export interface AuctionStats {
  total: number
  scheduled: number
  active: number
  completed: number
  cancelled: number
}

export interface SalesStats {
  completedOrders: number
  totalRevenue: number
  averageSalePrice: number
  revenueByMonth: RevenueMonth[]
}

export interface AdminAnalytics {
  auctions: AuctionStats
  sales: SalesStats
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const { data } = await http.get<AdminOverview>("/admin/stats")
  return data
}

export async function fetchAdminAnalytics(): Promise<AdminAnalytics> {
  const { data } = await http.get<AdminAnalytics>("/admin/analytics")
  return data
}
