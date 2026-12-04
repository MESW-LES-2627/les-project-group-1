import { useMemo } from "react"
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table"
import { assetUrl } from "@/lib/assets"
import type { ClubSale } from "@/dashboard/lib/sales-api"
import { Badge } from "@/dashboard/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/dashboard/components/ui/table"

const euro = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" })

const dateTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "—")

const CANCELLATION_REASONS: Record<string, string> = {
  non_payment: "Winner did not pay in time",
  manual: "Cancelled by the club or an administrator",
}

const saleDate = (sale: ClubSale) => sale.completedAt ?? sale.cancelledAt ?? sale.date

export function ClubSalesTable({ data }: { data: ClubSale[] }) {
  const columns = useMemo<ColumnDef<ClubSale>[]>(
    () => [
      {
        accessorKey: "itemName",
        header: "Item",
        cell: ({ row }) => {
          const sale = row.original
          const cover = assetUrl(sale.images[0])
          return (
            <div className="flex items-center gap-3">
              <div className="size-12 shrink-0 overflow-hidden rounded-md border bg-muted">
                {cover && <img src={cover} alt="" className="size-full object-cover" />}
              </div>
              <div>
                <div className="font-medium">{sale.itemName}</div>
                {sale.listingId !== null && (
                  <div className="text-xs text-muted-foreground">Listing #{sale.listingId}</div>
                )}
              </div>
            </div>
          )
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) =>
          row.original.status === "completed" ? (
            <Badge variant="default">Completed</Badge>
          ) : (
            <Badge variant="destructive">Cancelled</Badge>
          ),
      },
      {
        accessorKey: "finalPrice",
        header: "Final price",
        cell: ({ row }) => {
          const price = row.original.finalPrice
          if (price === null) return <span className="text-muted-foreground">—</span>
          return <span className="font-medium">{euro.format(price)}</span>
        },
      },
      {
        id: "buyer",
        header: "Buyer",
        cell: ({ row }) => {
          const sale = row.original
          if (!sale.buyerUsername && !sale.buyerEmail) return <span className="text-muted-foreground">—</span>
          return (
            <div className="text-sm">
              {sale.buyerUsername && <div>{sale.buyerUsername}</div>}
              {sale.buyerEmail && <div className="text-xs text-muted-foreground">{sale.buyerEmail}</div>}
            </div>
          )
        },
      },
      {
        id: "reason",
        header: "Reason",
        cell: ({ row }) => {
          const sale = row.original
          if (sale.status === "completed") return <span className="text-muted-foreground">—</span>
          const reason = sale.cancellationReason ? (CANCELLATION_REASONS[sale.cancellationReason] ?? sale.cancellationReason) : "Cancelled"
          return <span className="text-sm">{reason}</span>
        },
      },
      {
        id: "date",
        header: "Date",
        cell: ({ row }) => <span className="text-sm">{dateTime(saleDate(row.original))}</span>,
      },
    ],
    []
  )

  const table = useReactTable({
    data,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <div className="rounded-xl border bg-card">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => (
                <TableHead key={header.id}>
                  {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                No completed or cancelled sales yet.
              </TableCell>
            </TableRow>
          ) : (
            table.getRowModel().rows.map((row) => (
              <TableRow key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  )
}
