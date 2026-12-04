import { afterEach, describe, expect, it, mock } from "bun:test"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"

const NOW = Date.now()

function sale(overrides: Record<string, unknown> = {}) {
  return {
    id: "order-1",
    status: "completed",
    listingId: 5,
    itemName: "Signed final shirt",
    images: ["/images/items/sl-benfica/squad-front.png"],
    finalPrice: 250,
    currency: "eur",
    buyerUsername: "ana",
    buyerEmail: "ana@feup.pt",
    cancellationReason: null,
    paymentStatus: "paid",
    auctionEndsAt: new Date(NOW - 3_600_000).toISOString(),
    completedAt: new Date(NOW - 1_800_000).toISOString(),
    cancelledAt: null,
    date: new Date(NOW - 1_800_000).toISOString(),
    ...overrides,
  } as any
}

const completed = sale()
const cancelled = sale({
  id: "winner-2",
  status: "cancelled",
  listingId: 6,
  itemName: "Unpaid match ball",
  finalPrice: null,
  buyerUsername: "rui",
  buyerEmail: "rui@feup.pt",
  cancellationReason: "non_payment",
  paymentStatus: "cancelled",
  completedAt: null,
  cancelledAt: new Date(NOW - 600_000).toISOString(),
  date: new Date(NOW - 600_000).toISOString(),
})

const { ClubSalesTable } = await import("../src/dashboard/components/dashboard/club-sales-table")

const paramsSeen: any[] = []
const pageData = {
  items: [completed, cancelled],
  total: 2,
  page: 1,
  limit: 10,
  summary: { completedCount: 1, cancelledCount: 1, totalRevenue: 250 },
}

mock.module("@/dashboard/hooks/use-sales", () => ({
  useClubSales: (params: any) => {
    paramsSeen.push(params)
    return {
      data: pageData,
      isPending: false,
      isError: false,
      error: null,
      refetch: mock(),
      isPlaceholderData: false,
    }
  },
}))

const { default: Sales } = await import("../src/dashboard/pages/sales")

afterEach(cleanup)

describe("ClubSalesTable", () => {
  it("shows completed sales with their final price", () => {
    render(<ClubSalesTable data={[completed]} />)

    expect(screen.getByText("Signed final shirt")).toBeInTheDocument()
    expect(screen.getByText("Completed")).toBeInTheDocument()
    expect(screen.getByText("€250.00")).toBeInTheDocument()
    expect(screen.getByText("ana")).toBeInTheDocument()
  })

  it("shows cancelled sales and why they were not sold", () => {
    render(<ClubSalesTable data={[cancelled]} />)

    expect(screen.getByText("Unpaid match ball")).toBeInTheDocument()
    expect(screen.getByText("Cancelled")).toBeInTheDocument()
    expect(screen.getByText("Winner did not pay in time")).toBeInTheDocument()
    expect(screen.queryByText("€250.00")).toBeNull()
  })

  it("shows an empty state when there are no sales", () => {
    render(<ClubSalesTable data={[]} />)

    expect(screen.getByText("No completed or cancelled sales yet.")).toBeInTheDocument()
  })
})

describe("Sales page", () => {
  it("summarises revenue and distinguishes completed from cancelled sales", () => {
    paramsSeen.length = 0
    render(<Sales />)

    expect(screen.getByRole("heading", { name: "Sales" })).toBeInTheDocument()
    expect(screen.getAllByText("€250.00").length).toBeGreaterThan(0)
    expect(screen.getAllByText("Completed").length).toBeGreaterThan(0)
    expect(screen.getAllByText("Cancelled").length).toBeGreaterThan(0)
    expect(screen.getByLabelText("Filter by sale status")).toBeInTheDocument()
  })

  it("asks the API for only the selected sale status", () => {
    paramsSeen.length = 0
    render(<Sales />)

    fireEvent.change(screen.getByLabelText("Filter by sale status"), { target: { value: "cancelled" } })

    expect(paramsSeen.some((params) => params.status === "cancelled" && params.page === 1)).toBe(true)
  })
})
