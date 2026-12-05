"use client";

import { useEffect, useState } from "react";
import { api, type Me } from "@/lib/api";
import { signOut, useSession } from "@/lib/auth-client";
import { Avatar } from "../avatar";
import { OrderHistory, useOrders } from "../dashboard/user-dashboard";
import { openAuth } from "../site-header";

const PAID = ["paid", "active", "expired", "failed"];

function money(n: number) {
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// The customer's own page: who they are, wallet balance, and every order with its PDF invoice.
export function Profile() {
  const { data: session, isPending } = useSession();
  const user = session?.user;
  const [me, setMe] = useState<Me | null>(null);
  const { orders, error } = useOrders();

  useEffect(() => {
    if (user) api.me().then(setMe).catch(() => setMe(null));
  }, [user?.id]);

  if (isPending) return <main className="pf-page"><div className="pf-card pf-skeleton" aria-busy="true" /></main>;

  if (!user) {
    return (
      <main className="pf-page">
        <section className="pf-card pf-signin">
          <h1>Your profile</h1>
          <p>Log in to see your details, wallet balance, orders and invoices.</p>
          <button className="pf-btn" onClick={() => openAuth("signin")} type="button">Log in</button>
        </section>
      </main>
    );
  }

  const paid = (orders ?? []).filter((o) => PAID.includes(o.order.status));
  const spent = paid.reduce((n, o) => n + o.order.total, 0);
  const gb = paid.reduce((n, o) => n + o.order.gb + (o.order.bonusGb ?? 0), 0);
  const joined = new Date(user.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  return (
    <main className="pf-page">
      <section aria-labelledby="pf-name" className="pf-card pf-head">
        <Avatar className="pf-avatar" image={user.image} name={user.name || user.email} />
        <div className="pf-who">
          <h1 id="pf-name">{user.name || "Your profile"}</h1>
          <p>{user.email}</p>
          <small>Member since {joined}{me?.isAdmin ? " · Admin" : ""}</small>
        </div>
        <div className="pf-actions">
          {me?.isAdmin && <a className="pf-btn" href="/admin">Admin panel</a>}
          <a className="pf-btn is-ghost" href="/dashboard-user">Proxy dashboard</a>
          <button className="pf-btn is-ghost" onClick={() => signOut().then(() => { window.location.href = "/"; })} type="button">Log out</button>
        </div>
      </section>

      <section aria-label="Summary" className="pf-stats">
        <div className="pf-card pf-stat pf-wallet">
          <span>Wallet balance</span>
          <strong>{money(me?.wallet.balance ?? 0)}</strong>
          <small>Available to spend on Dataimplus</small>
        </div>
        <div className="pf-card pf-stat">
          <span>Orders</span>
          <strong>{orders ? orders.length : "…"}</strong>
          <small>{paid.length} paid</small>
        </div>
        <div className="pf-card pf-stat">
          <span>Total spent</span>
          <strong>{money(spent)}</strong>
          <small>{gb.toLocaleString("en-US")} GB bought</small>
        </div>
      </section>

      {error && <p className="pf-error" role="alert">{error}</p>}
      {orders && orders.length === 0 ? (
        <section className="pf-card pf-empty">
          <h2>No orders yet</h2>
          <p>Your orders and their PDF invoices will appear here.</p>
          <a className="pf-btn" href="/products">See packages</a>
        </section>
      ) : (
        <div className="ud-root pf-orders"><OrderHistory orders={orders} /></div>
      )}
    </main>
  );
}
