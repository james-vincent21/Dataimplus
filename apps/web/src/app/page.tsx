import { DataimplusSection, FeaturedSection } from "@/components/featured-section";
import { Hero } from "@/components/hero";
import { FeaturedPackages } from "@/components/products-section";
import { CustomerReviews } from "@/components/reviews/customer-reviews";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <Hero />
      <FeaturedSection />
      <DataimplusSection />
      <FeaturedPackages />
      <CustomerReviews />
      <SiteFooter />
    </>
  );
}
