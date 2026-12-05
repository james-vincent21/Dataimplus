import type { Metadata } from "next";
import { AdminPanel } from "@/components/admin/admin-panel";
import { SiteHeader } from "@/components/site-header";
import "./admin.css";

export const metadata: Metadata = {
  title: "Admin — Dataimplus",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <>
      <SiteHeader />
      <div className="under-header">
        <div className="ad-root">
          <AdminPanel />
        </div>
      </div>
    </>
  );
}
