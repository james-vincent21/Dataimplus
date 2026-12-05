// Order state changes: reservation timeout, payment, cancellation and fulfilment.
import { logActivity } from "./activity.js";
import { config } from "./config.js";
import { getOrder, listOrders, markPaid, updateOrder, type Order } from "./orders.js";
import { returnStock, takeStock } from "./products.js";
import { reseller, resellerConfigured } from "./reseller.js";

export class OrderError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const money = (n: number) => `$${Number(n.toFixed(2))}`;
const who = (o: Order) => o.customer?.name || o.customer?.email || "Guest";

function releaseStock(o: Order) {
  if (o.stockHeld && o.packageId !== "custom") returnStock(o.packageId, o.quantity ?? 1);
  return { stockHeld: false };
}

// Unpaid orders give their stock back after the reservation window.
export function releaseExpiredReservations(now = Date.now()) {
  for (const o of listOrders()) {
    if (o.status !== "pending_payment" || !o.reservedUntil || Date.parse(o.reservedUntil) > now) continue;
    const held = o.stockHeld;
    updateOrder(o.id, { status: "cancelled", cancelledAt: new Date(now).toISOString(), cancelReason: "unpaid_timeout", ...releaseStock(o) });
    logActivity("order.reservation_expired", `${o.id} not paid within 20 minutes: cancelled${held ? ", stock returned" : ""} (${who(o)}, ${money(o.total)})`, o.id);
  }
}

export function startReservationSweep() {
  releaseExpiredReservations();
  setInterval(() => releaseExpiredReservations(), 15_000).unref();
}

// Admin confirms the money arrived. Works on pending orders and on ones the timeout already cancelled.
export async function confirmPayment(id: string) {
  const o = getOrder(id);
  if (!o) throw new OrderError("Order not found.", 404);
  if (o.paidAt) throw new OrderError("This order is already paid.", 409);
  if (o.status !== "pending_payment" && o.status !== "cancelled") throw new OrderError(`Cannot confirm payment for a ${o.status} order.`, 409);
  // A cancelled order gave its stock back; take it again.
  if (!o.stockHeld && o.packageId !== "custom") {
    if (!takeStock(o.packageId, o.quantity ?? 1)) throw new OrderError("This package is out of stock now. Raise its stock in Products first.", 409);
    updateOrder(id, { stockHeld: true });
  }
  const paid = markPaid(id)!;
  logActivity("order.paid", `Payment confirmed for ${id}: ${money(paid.total)} from ${who(paid)} · ${paid.invoiceNumber} · code ${paid.paymentCode}`, id);
  // Create the proxy right away when the reseller API is set up; otherwise the admin activates later.
  if (resellerConfigured()) {
    try {
      await fulfillOrder(id);
    } catch {
      /* recorded on the order as failed; the admin can retry */
    }
  }
  return getOrder(id)!;
}

export function cancelOrder(id: string) {
  const o = getOrder(id);
  if (!o) throw new OrderError("Order not found.", 404);
  if (o.status === "active" || o.status === "expired") throw new OrderError("Active orders cannot be cancelled here.", 409);
  if (o.status === "cancelled") return o;
  if (o.subuserId) throw new OrderError("A proxy was already created for this order. Remove it in DataImpulse first.", 409);
  const held = o.stockHeld;
  const done = updateOrder(id, { status: "cancelled", cancelledAt: new Date().toISOString(), cancelReason: "admin", ...releaseStock(o) })!;
  logActivity("order.cancelled", `${id} cancelled by admin${held ? ", stock returned" : ""}${o.paidAt ? " (was paid: refund the customer)" : ""}`, id);
  return done;
}

const fulfilling = new Set<string>();

// Creates the DataImpulse sub-user and adds the traffic. Safe to retry.
export async function fulfillOrder(id: string) {
  const order = getOrder(id);
  if (!order) throw new OrderError("Order not found.", 404);
  if (order.status === "active") return order;
  if (!order.paidAt) throw new OrderError("Confirm the payment first.", 409);
  if (order.status !== "paid" && order.status !== "failed") throw new OrderError(`Cannot activate a ${order.status} order.`, 409);
  if (fulfilling.has(id)) throw new OrderError("This order is already being fulfilled.", 409);
  if (!resellerConfigured()) throw new OrderError("Set RESELLER_API_LOGIN and RESELLER_API_PASSWORD first.", 503);

  fulfilling.add(id);
  try {
    // Reuse the sub-user if an earlier attempt created it but failed to add traffic.
    if (!order.subuserId) {
      const sub = await reseller.createSubUser({
        label: order.id,
        poolType: order.poolType,
        threads: config.defaultThreads,
        countries: order.country ? [order.country] : undefined,
      });
      updateOrder(id, { subuserId: sub.id, proxyLogin: sub.login, proxyPassword: sub.password });
    }
    if (!order.trafficAdded) {
      await reseller.addTraffic(order.subuserId!, order.gb + (order.bonusGb ?? 0));
      updateOrder(id, { trafficAdded: true });
    }
    const now = new Date();
    const expiresAt = new Date(now.getTime() + order.validDays * 24 * 60 * 60 * 1000);
    const done = updateOrder(id, { status: "active", activatedAt: now.toISOString(), expiresAt: expiresAt.toISOString(), error: undefined })!;
    logActivity("order.activated", `${id} activated: ${order.gb + (order.bonusGb ?? 0)} GB for ${who(order)}`, id);
    return done;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    updateOrder(id, { status: "failed", error: msg });
    logActivity("order.failed", `${id} could not be activated: ${msg}`, id);
    throw err;
  } finally {
    fulfilling.delete(id);
  }
}
