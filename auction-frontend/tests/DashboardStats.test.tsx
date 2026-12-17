import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test"
import { cleanup, render, screen, within } from "@testing-library/react"

/**
 * The admin dashboard displays real platform statistics: overview totals, monthly revenue chart,
 * recent orders, and the analytics page with auction and sales breakdowns.
 */

let overviewState: any
let analyticsState: any
let capturedRevenue: any[] = []

mock.module("@/dashboard/hooks/use-stats", () => ({
  useAdminOverview: () => overviewState,
  useAdminAnalytics: () => analyticsState,
}))

mock.module("@/dashboard/components/dashboard/revenue-chart", () => ({
  RevenueChart: ({ data }: { data: any[] }) => {
    capturedRevenue = data
    return <p>{`Revenue chart: ${data.map((point) => `${point.month} ${point.revenue}`).join(", ")}`}</p>
  },
}))

const { default: Overview } = await import("../src/dashboard/pages/overview")
const { default: Analytics } = await import("../src/dashboard/pages/analytics")

const revenueByMonth = [
  { month: "Nov", revenue: 400 },
  { month: "Dec", revenue: 850 },
]

const recentOrders = [
  {
    id: 42,
    itemName: "Signed final shirt",
    buyerUsername: "ana",
    buyerEmail: "ana@feup.pt",
    amount: 1250,
    currency: "eur",
    paymentStatus: "paid",
    createdAt: new Date().toISOString(),
    paidAt: new Date().toISOString(),
  },
]

function card(title: string) {
  const label = screen.getByText(title)
  const root = label.closest("div.rounded-xl")
  if (!root) throw new Error(`Card not found for ${title}`)
  return root as HTMLElement
}

beforeEach(() => {
  capturedRevenue = []
  overviewState = {
    data: {
      totalRevenue: 1250,
      totalUsers: 42,
      completedOrders: 18,
      liveAuctions: 3,
      revenueByMonth,
      recentOrders,
    },
    isPending: false,
    isError: false,
    error: null,
    refetch: mock(),
  }
  analyticsState = {
    data: {
      auctions: { total: 12, scheduled: 2, active: 3, completed: 5, cancelled: 2 },
      sales: {
        completedOrders: 18,
        totalRevenue: 2000,
        averageSalePrice: 250,
        revenueByMonth,
      },
    },
    isPending: false,
    isError: false,
    error: null,
    refetch: mock(),
  }
})

afterEach(cleanup)

describe("admin overview", () => {
  it("shows the real totals, revenue chart data and recent orders", () => {
    render(<Overview />)

    expect(screen.getByRole("heading", { name: "Overview" })).toBeInTheDocument()
    expect(within(card("Total revenue")).getByText("€1,250.00")).toBeInTheDocument()
    expect(within(card("Users")).getByText("42")).toBeInTheDocument()
    expect(within(card("Completed orders")).getByText("18")).toBeInTheDocument()
    expect(within(card("Live auctions")).getByText("3")).toBeInTheDocument()

    expect(screen.getByText("Revenue chart: Nov 400, Dec 850")).toBeInTheDocument()
    expect(capturedRevenue).toEqual(revenueByMonth)

    expect(screen.getByText("ana")).toBeInTheDocument()
    expect(screen.getByText("#42 · Signed final shirt")).toBeInTheDocument()
    expect(screen.getByText("Paid")).toBeInTheDocument()
    expect(within(card("Recent orders")).getByText("€1,250.00")).toBeInTheDocument()
  })

  it("does not show the old sample data", () => {
    render(<Overview />)

    expect(screen.queryByText("$45,231")).toBeNull()
    expect(screen.queryByText("2,350")).toBeNull()
    expect(screen.queryByText("Olivia Martin")).toBeNull()
  })

  it("shows an error with a retry action when the API fails", () => {
    overviewState = { data: undefined, isPending: false, isError: true, error: new Error("fail"), refetch: mock() }

    render(<Overview />)

    expect(screen.getByText("Couldn’t load the overview")).toBeInTheDocument()
    screen.getByRole("button", { name: "Try again" }).click()
    expect(overviewState.refetch).toHaveBeenCalled()
  })
})

describe("admin analytics", () => {
  it("replaces the placeholder with real auction and sales statistics", () => {
    render(<Analytics />)

    expect(screen.getByRole("heading", { name: "Analytics" })).toBeInTheDocument()
    expect(screen.queryByText("This page is empty. Add your content in src/pages.")).toBeNull()

    expect(within(card("Total auctions")).getByText("12")).toBeInTheDocument()
    expect(within(card("Live auctions")).getByText("3")).toBeInTheDocument()
    expect(within(card("Scheduled")).getByText("2")).toBeInTheDocument()
    expect(within(card("Completed")).getByText("5")).toBeInTheDocument()
    expect(within(card("Cancelled")).getByText("2")).toBeInTheDocument()

    expect(within(card("Total revenue")).getByText("€2,000.00")).toBeInTheDocument()
    expect(within(card("Completed orders")).getByText("18")).toBeInTheDocument()
    expect(within(card("Average sale price")).getByText("€250.00")).toBeInTheDocument()
    expect(capturedRevenue).toEqual(revenueByMonth)
  })
})
