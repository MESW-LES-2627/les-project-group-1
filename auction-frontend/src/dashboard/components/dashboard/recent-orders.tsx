import { Badge } from "@/dashboard/components/ui/badge.tsx"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/dashboard/components/ui/card.tsx"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/dashboard/components/ui/table.tsx"
import type { RecentOrder } from "@/dashboard/lib/stats-api"

const euro = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" })

const variant = { paid: "default", pending: "secondary", failed: "destructive" } as const

function statusLabel(status: string) {
  if (!status) return "Unknown"
  return status.charAt(0).toUpperCase() + status.slice(1)
}

export function RecentOrders({ orders }: { orders: RecentOrder[] }) {
  return (
    <Card className="col-span-full lg:col-span-3">
      <CardHeader>
        <CardTitle>Recent orders</CardTitle>
        <CardDescription>Latest five completed orders</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="h-24 text-center text-muted-foreground">
                  No completed orders yet.
                </TableCell>
              </TableRow>
            ) : (
              orders.map((order) => {
                const status = order.paymentStatus.toLowerCase()
                const customer = order.buyerUsername || order.buyerEmail || "Unknown customer"
                return (
                  <TableRow key={order.id}>
                    <TableCell>
                      <div className="font-medium">{customer}</div>
                      <div className="text-xs text-muted-foreground">
                        #{order.id} · {order.itemName}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={variant[status as keyof typeof variant] ?? "outline"}>
                        {statusLabel(order.paymentStatus)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">{euro.format(order.amount)}</TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
