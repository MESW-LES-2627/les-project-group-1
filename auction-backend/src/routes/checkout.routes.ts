import { Router } from "express";
import * as checkout from "../controllers/checkout.controller";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.use(requireAuth);

router.get("/:id", checkout.getCheckout);
router.post("/:id", checkout.startCheckout);

export default router;
