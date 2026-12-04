import type { Request, Response } from "express";
import type Stripe from "stripe";
import { env } from "../config/env";
import { getStripe } from "../services/stripe.service";
import { sendEmail } from "../services/email.service";
import { clearSession, findWinnerBySessionId, markPaid } from "../models/winner.model";
import { canPay, expireOverduePayments, WINNER_PAID } from "../services/paymentDeadline";
import { createOrderFromSession } from "../models/order.model";

/** Paid checkout: mark the order paid, create the order record, and email a confirmation (once). */
async function handlePaid(session: Stripe.Checkout.Session) {
  const winner = await findWinnerBySessionId(session.id);

  // A payment that arrives after the 48-hour deadline is refused: the sale stays cancelled.
  if (winner && winner.status !== WINNER_PAID && !canPay(winner)) {
    await expireOverduePayments();
    const email = session.customer_details?.email ?? winner.email ?? undefined;
    if (email) {
      await sendEmail(
        email,
        "Payment received after the deadline",
        `<p>Your payment for <strong>${winner.itemName}</strong> arrived after the 48-hour deadline, so the sale was cancelled.</p>
         <p>The club may relist the item. Please contact us about the payment.</p>`,
      ).catch((err) => console.error("Could not send late-payment email:", err));
    }
    console.log(`Payment refused for session ${session.id}: the deadline has passed`);
    return;
  }

  const firstTime = await markPaid(session.id);
  if (!firstTime) return;

  try {
    await createOrderFromSession(session);
  } catch (err) {
    console.error("Could not create order:", err);
  }

  console.log(`Payment received for session ${session.id}`);
  const email = session.customer_details?.email;
  if (email) {
    await sendEmail(
      email,
      "Payment received",
      `<p>We received your payment of ${(session.amount_total ?? 0) / 100} €. Thank you!</p>`,
    ).catch((err) => console.error("Could not send confirmation email:", err));
  }
}

/** Stripe webhook: marks winners as paid, creates orders, and frees failed or expired checkouts. */
export async function stripeWebhook(req: Request, res: Response) {
  let event: Stripe.Event;
  try {
    event = await getStripe().webhooks.constructEventAsync(
      req.body,
      req.headers["stripe-signature"] as string,
      env.stripeWebhookSecret,
    );
  } catch (err) {
    console.error("Webhook error:", (err as Error).message);
    return res.status(400).send("invalid signature");
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
        // Card payments are already paid here; delayed methods report later.
        if (event.data.object.payment_status === "paid") await handlePaid(event.data.object);
        break;
      case "checkout.session.async_payment_succeeded":
        await handlePaid(event.data.object);
        break;
      case "checkout.session.async_payment_failed":
      case "checkout.session.expired":
        // The order stays pending_payment, and the winner can retry from the checkout page.
        await clearSession(event.data.object.id);
        console.log(`Checkout ${event.data.object.id} was not paid (${event.type}).`);
        break;
    }
  } catch (err) {
    console.error("Webhook handling error:", (err as Error).message);
    return res.status(500).send("webhook handling failed"); // Stripe retries
  }

  res.json({ received: true });
}