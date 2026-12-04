import type { Request, Response } from "express";
import { findSalesByClub, summarizeSales, type SaleStatus } from "../models/sales.model";

const SALE_STATUSES: SaleStatus[] = ["completed", "cancelled"];
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function parseStatus(value: unknown): SaleStatus | undefined | null {
  if (value === undefined) return undefined;
  if (typeof value !== "string") return null;
  const status = value.trim().toLowerCase();
  if (status === "" || status === "all") return undefined;
  return SALE_STATUSES.includes(status as SaleStatus) ? (status as SaleStatus) : null;
}

/** GET /api/clubs/me/sales?status=&page=&limit= */
export async function listMySales(req: Request, res: Response) {
  try {
    if (!req.user || req.user.role !== "CLUB" || !req.user.clubId) {
      return res.status(403).json({ error: "club_only" });
    }

    const status = parseStatus(req.query.status);
    if (status === null) return res.status(400).json({ error: "invalid_status" });

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(MAX_LIMIT, Math.max(1, Number(req.query.limit) || DEFAULT_LIMIT));

    const sales = await findSalesByClub(req.user.clubId);
    const filtered = status ? sales.filter((sale) => sale.status === status) : sales;
    const start = (page - 1) * limit;

    return res.json({
      items: filtered.slice(start, start + limit),
      total: filtered.length,
      page,
      limit,
      summary: summarizeSales(sales),
    });
  } catch (error) {
    console.error("Get club sales error:", (error as Error).message);
    return res.status(500).json({ error: "Internal server error." });
  }
}
