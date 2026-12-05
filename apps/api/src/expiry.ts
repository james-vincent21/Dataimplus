// Packages are valid for a set number of days. Once an active order passes its expiresAt,
// its remaining traffic is dropped (POST /sub-user/balance/drop) and the order is marked expired.
import { logActivity } from "./activity.js";
import { listOrders, updateOrder } from "./orders.js";
import { reseller, resellerConfigured } from "./reseller.js";

const SWEEP_EVERY_MS = 60 * 60 * 1000;

export async function expireDueOrders(now = Date.now()) {
  if (!resellerConfigured()) return;
  const due = listOrders().filter((o) => o.status === "active" && o.subuserId && o.expiresAt && Date.parse(o.expiresAt) <= now);
  for (const order of due) {
    try {
      await reseller.dropBalance(order.subuserId!);
      updateOrder(order.id, { status: "expired" });
      logActivity("order.expired", `${order.id} reached the end of its ${order.validDays} days; remaining traffic removed`, order.id);
      console.log(`Order ${order.id} expired; remaining traffic dropped.`);
    } catch (err) {
      // Left active; the next sweep tries again.
      console.error(`Could not expire ${order.id}:`, err);
    }
  }
}

export function startExpirySweep() {
  const run = () => void expireDueOrders();
  run();
  setInterval(run, SWEEP_EVERY_MS).unref();
}
