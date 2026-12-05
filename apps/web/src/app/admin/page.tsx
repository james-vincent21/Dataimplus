import type { Metadata } from "next";
import { AdminPanel } from "@/components/admin/admin-panel";
import "./admin.css";

export const metadata: Metadata = {
  title: "Admin — Dataimplus",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <div className="ad-root">
      <AdminPanel />
    </div>
  );
}
