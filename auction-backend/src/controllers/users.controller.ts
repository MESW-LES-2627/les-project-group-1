import type { Request, Response } from "express";
import * as User from "../models/user.model";
import { findPaidByEmail, findPaidItem, findWonByEmail, toDonation } from "../models/winner.model";
import { toWonItem } from "./checkout.controller";
import { validateAvatar, validateProfileInput } from "../utils/profileValidation";
import { findActiveBidsByBidder } from "../models/bid.model";

export async function getMe(req: Request, res: Response) {
  try {
    const user = await User.findMe(req.user!.id);
    if (!user) return res.status(404).json({ error: "not_found" });
    return res.status(200).json({ user });
  } catch (error) {
    console.error("Get profile error:", (error as Error).message);
    return res.status(500).json({ error: "Internal server error." });
  }
}

export async function updateMe(req: Request, res: Response) {
  try {
    const result = validateProfileInput(req.body);
    if (!result.ok) return res.status(400).json({ error: result.error });

    const userId = req.user!.id;
    const { username, country, email } = result.value;

    if (await User.usernameTakenByOther(username, userId)) {
      return res.status(409).json({ error: "username_taken" });
    }

    if (email && (await User.emailTakenByOther(email, userId))) {
      return res.status(409).json({ error: "email_taken" });
    }

    const user = await User.updateProfile(userId, username, country, email);
    return res.status(200).json({ user });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      const target = (error as { meta?: { target?: unknown } }).meta?.target;
      const isEmail = Array.isArray(target) ? target.includes("email") : String(target ?? "").includes("email");
      return res.status(409).json({ error: isEmail ? "email_taken" : "username_taken" });
    }
    console.error("Update profile error:", (error as Error).message);
    return res.status(500).json({ error: "Internal server error." });
  }
}

export async function getMyPurchases(req: Request, res: Response) {
  try {
    const user = await User.findMe(req.user!.id);
    if (!user) return res.status(404).json({ error: "not_found" });

    const winners = await findPaidByEmail(user.email);
    const purchases = winners.map((winner) => ({
      id: winner.id,
      itemName: winner.itemName,
      amount: winner.winningBid.toNumber(),
      status: winner.status,
      endedAt: winner.endedAt,
      paidAt: winner.paidAt,
      listingId: winner.listing?.id ?? null,
      image: winner.listing?.images[0] ?? null,
      clubName: winner.listing?.club.name ?? null,
      donation: toDonation(winner.winningBid.toNumber(), winner.listing),
    }));
    return res.status(200).json({ purchases });
  } catch (error) {
    console.error("Get purchases error:", (error as Error).message);
    return res.status(500).json({ error: "Internal server error." });
  }
}

// One paid order, with its shipping details and the certificate of authenticity of the item.
export async function getMyPurchase(req: Request, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "invalid_id" });

    const user = await User.findMe(req.user!.id);
    if (!user) return res.status(404).json({ error: "not_found" });

    // Someone else's order looks the same as one that doesn't exist.
    const found = await findPaidItem(id, user.email);
    if (!found) return res.status(404).json({ error: "not_found" });

    const { listing, ...item } = found;
    const purchase = {
      ...toWonItem(item),
      listingId: listing?.id ?? null,
      image: listing?.images[0] ?? null,
      clubName: listing?.club.name ?? null,
      season: listing?.season ?? null,
      competition: listing?.competition ?? null,
      donation: toDonation(item.winningBid.toNumber(), listing),
      authenticity: listing
        ? {
            authenticityNotes: listing.authenticityNotes,
            evidenceImages: listing.evidenceImages,
            certificateCode: listing.certificateCode,
            verifiedAt: listing.verifiedAt,
          }
        : null,
    };
    return res.status(200).json({ purchase });
  } catch (error) {
    console.error("Get purchase error:", (error as Error).message);
    return res.status(500).json({ error: "Internal server error." });
  }
}

// Every auction the user won, so pending ones can be paid from the profile.
export async function getMyWonItems(req: Request, res: Response) {
  try {
    const user = await User.findMe(req.user!.id);
    if (!user) return res.status(404).json({ error: "not_found" });
    const wonItems = (await findWonByEmail(user.email)).map(toWonItem);
    return res.status(200).json({ wonItems });
  } catch (error) {
    console.error("Get won items error:", (error as Error).message);
    return res.status(500).json({ error: "Internal server error." });
  }
}

export async function setMyAvatar(req: Request, res: Response) {
  try {
    const result = validateAvatar(req.body);
    if (!result.ok) return res.status(400).json({ error: result.error });

    await User.setAvatar(req.user!.id, result.value);
    return res.status(200).json({ avatar: result.value });
  } catch (error) {
    console.error("Update avatar error:", (error as Error).message);
    return res.status(500).json({ error: "Internal server error." });
  }
}

export async function removeMyAvatar(req: Request, res: Response) {
  try {
    await User.setAvatar(req.user!.id, null);
    return res.status(200).json({ avatar: null });
  } catch (error) {
    console.error("Remove avatar error:", (error as Error).message);
    return res.status(500).json({ error: "Internal server error." });
  }
}

// Lists active auctions where the logged-in user placed bids
export async function getMyActiveBids(req: Request, res: Response) {
  try {
    const user = await User.findMe(req.user!.id);
    if (!user) return res.status(404).json({ error: "not_found" });
    const activeBids = await findActiveBidsByBidder(user.username);
    return res.status(200).json({ activeBids });
  } catch (error) {
    console.error("Get active bids error:", (error as Error).message);
    return res.status(500).json({ error: "Internal server error." });
  }
}