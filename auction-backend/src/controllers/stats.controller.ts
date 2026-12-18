import type { Request, Response } from "express";
import { getAnalyticsStats, getOverviewStats } from "../models/stats.model";

/** GET /api/admin/stats: overview totals, revenue chart and recent orders. */
export async function getOverview(req: Request, res: Response) {
  try {
    return res.json(await getOverviewStats());
  } catch (error) {
    console.error("Get admin stats error:", (error as Error).message);
    return res.status(500).json({ error: "Internal server error." });
  }
}

/** GET /api/admin/analytics: statistics about auctions and sales. */
export async function getAnalytics(req: Request, res: Response) {
  try {
    return res.json(await getAnalyticsStats());
  } catch (error) {
    console.error("Get admin analytics error:", (error as Error).message);
    return res.status(500).json({ error: "Internal server error." });
  }
}
