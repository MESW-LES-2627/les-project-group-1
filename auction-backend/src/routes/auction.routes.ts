import { Router, type NextFunction, type Request, type Response } from "express";
import { reset, submitBid } from "../controllers/auction.controller";
import { requireAuth, requireRole } from "../middlewares/auth";
import { DEMO_ID } from "../services/auction.service";

const router = Router();

const requireAdmin = requireRole("ADMIN");

/** Anyone can reset the demo auction. Resetting a real auction deletes its bids, so only an admin can. */
function demoOrAdmin(req: Request, res: Response, next: NextFunction) {
  const auctionId = req.query.auctionId;
  if (auctionId === undefined || auctionId === DEMO_ID) return next();
  return requireAuth(req, res, () => requireAdmin(req, res, next));
}

router.post("/reset", demoOrAdmin, reset);
router.post("/:auctionId/bids", requireAuth, submitBid);

export default router;
