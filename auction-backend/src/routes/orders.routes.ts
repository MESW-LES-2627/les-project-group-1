import { Router } from "express";
import { requireAuth } from "../middlewares/auth"; 
import { getMyOrders, getOrder, getClubOrders } from "../controllers/orders.controller";
import { listMySales } from "../controllers/sales.controller";

const router = Router();

router.get("/", requireAuth, getMyOrders);
router.get("/club", requireAuth, getClubOrders);
router.get("/club/sales", requireAuth, listMySales);
router.get("/:id", requireAuth, getOrder);

export default router;