import { prisma } from "../config/prisma";

export interface WinnerInput {
  itemName: string;
  socketId: string;
  email?: string;
  winningBid: number;
  endedAt: Date;
  stripeSessionId: string | null;
}

export async function saveWinner(w: WinnerInput) {
  // Demo resets reuse the same item, so keep only its latest winner.
  const [, created] = await prisma.$transaction([
    prisma.winner.deleteMany({ where: { itemName: w.itemName } }),
    prisma.winner.create({
      data: {
        itemName: w.itemName,
        socketId: w.socketId,
        email: w.email ?? null,
        winningBid: w.winningBid,
        endedAt: w.endedAt,
        stripeSessionId: w.stripeSessionId,
      },
    }),
  ]);
  return created;
}

export async function findPaidByEmail(email: string) {
  return prisma.winner.findMany({
    where: { status: "paid", email: { equals: email, mode: "insensitive" } },
    orderBy: { paidAt: "desc" },
    select: { id: true, itemName: true, winningBid: true, paidAt: true },
  });
}

export async function markPaid(sessionId: string) {
  await prisma.winner.updateMany({
    where: { stripeSessionId: sessionId, status: { not: "paid" } },
    data: { status: "paid", paidAt: new Date() },
  });
}