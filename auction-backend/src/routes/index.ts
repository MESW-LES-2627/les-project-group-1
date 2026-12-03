import { Router } from "express";
import authRoutes from "./auth.routes";
import auctionRoutes from "./auction.routes";
import listingsRoutes from "./listings.routes";
import usersRoutes from "./users.routes";
import adminRoutes from "./admin.routes";
import addressRoutes from "./address.routes";
import clubRoutes from "./club.routes";
import checkoutRoutes from "./checkout.routes";
import ordersRoutes from "./orders.routes";

/** JSON routes, mounted under /api. (The Stripe webhook is mounted separately in app.ts.) */
const router = Router();

router.use("/auth", authRoutes);
router.use("/auction", auctionRoutes);
router.use("/users", usersRoutes);
router.use("/clubs", clubRoutes);
router.use("/", listingsRoutes); // /categories, /listings, /clubs
router.use("/admin", adminRoutes);
router.use("/addresses", addressRoutes);
router.use("/orders", ordersRoutes);
router.use("/checkout", checkoutRoutes);


export default router;