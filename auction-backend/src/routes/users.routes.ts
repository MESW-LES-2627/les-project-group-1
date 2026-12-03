import { Router } from "express";
import * as users from "../controllers/users.controller";
import { requireAuth } from "../middlewares/auth";

const router = Router();

router.use(requireAuth);

router.get("/me", users.getMe);
router.put("/me", users.updateMe);
router.get("/me/purchases", users.getMyPurchases);
router.get("/me/purchases/:id", users.getMyPurchase);
router.get("/me/won-items", users.getMyWonItems);
router.put("/me/avatar", users.setMyAvatar);
router.delete("/me/avatar", users.removeMyAvatar);
router.get("/me/active-bids", users.getMyActiveBids);

export default router;