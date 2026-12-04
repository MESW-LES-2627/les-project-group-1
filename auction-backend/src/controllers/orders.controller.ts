import type { Request, Response } from "express";
import * as Order from "../models/order.model";
import { prisma } from "../config/prisma";
import { listMySales } from "./sales.controller";

const PAGE_SIZE = 20;

function parsePagination(req: Request) {
  const page = Math.max(1, Number(req.query.page) || 1);
  return { skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE };
}

/** GET /api/orders — orders of the logged-in buyer. */
export async function getMyOrders(req: Request, res: Response) {
  try {
    const { skip, take } = parsePagination(req);
    const { items, total } = await Order.findOrdersByUser(req.user!.id, skip, take);
    return res.status(200).json({ orders: items, total, page: skip / PAGE_SIZE + 1, pageSize: PAGE_SIZE });
  } catch (error) {
    console.error("Get orders error:", (error as Error).message);
    return res.status(500).json({ error: "Internal server error." });
  }
}

/** GET /api/orders/:id — buyer or club that owns the order. */
export async function getOrder(req: Request, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "invalid_id" });

    // Descobrir o clubId do user (se for CLUB)
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { club: { select: { id: true } } },
    });
    const clubId = user?.club?.id ?? null;

    const order = await Order.findOrderForUserOrClub(id, req.user!.id, clubId);
    if (!order) return res.status(404).json({ error: "not_found" });
    return res.status(200).json({ order });
  } catch (error) {
    console.error("Get order error:", (error as Error).message);
    return res.status(500).json({ error: "Internal server error." });
  }
}

/** GET /api/orders/club — orders of the logged-in club, or its sales history with ?status=. */
export async function getClubOrders(req: Request, res: Response) {
  // ?status=completed|cancelled returns the club sales history (including cancelled sales).
  if (req.query.status !== undefined) return listMySales(req, res);

  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { role: true, club: { select: { id: true } } },
    });
    if (!user || user.role !== "CLUB" || !user.club) {
      return res.status(403).json({ error: "club_only" });
    }
    const { skip, take } = parsePagination(req);
    const { items, total } = await Order.findOrdersByClub(user.club.id, skip, take);
    return res.status(200).json({ orders: items, total, page: skip / PAGE_SIZE + 1, pageSize: PAGE_SIZE });
  } catch (error) {
    console.error("Get club orders error:", (error as Error).message);
    return res.status(500).json({ error: "Internal server error." });
  }
}