import type { Metadata } from "next";
import { ProductsCatalog } from "@/components/products-section";
import { CustomerReviews } from "@/components/reviews/customer-reviews";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Products and pricing — Dataimplus",
  description: "DataImpulse residential, premium residential, mobile and datacenter proxy packages, priced per GB.",
};

export default function ProductsPage() {
  return (
    <>
      <SiteHeader />
      <main className="products-main">
        <ProductsCatalog />
        <CustomerReviews />
      </main>
      <SiteFooter />
    </>
  );
}
