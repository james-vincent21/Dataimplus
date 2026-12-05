import type { Metadata } from "next";
import { Checkout } from "@/components/checkout/checkout";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import "./checkout.css";

export const metadata: Metadata = {
  title: "Checkout — Dataimplus",
  robots: { index: false },
};

type Search = { [key: string]: string | string[] | undefined };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

// /checkout?package=<id>&qty=2  or  /checkout?product=<id>&gb=25
export default async function CheckoutPage({ searchParams }: { searchParams: Promise<Search> }) {
  const q = await searchParams;
  const qty = Number(one(q.qty));
  const gb = Number(one(q.gb));
  return (
    <>
      <SiteHeader />
      <main className="products-main co-main-wrap">
        <Checkout
          selection={{
            packageId: one(q.package),
            qty: Number.isFinite(qty) && qty > 0 ? qty : undefined,
            productId: one(q.product),
            gb: Number.isFinite(gb) && gb > 0 ? gb : undefined,
          }}
        />
      </main>
      <SiteFooter />
    </>
  );
}
