import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import { UserDashboard } from "@/components/dashboard/user-dashboard";
import "./dashboard.css";

const montserrat = Montserrat({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap" });

export const metadata: Metadata = {
  title: "Dashboard — Dataimplus",
  robots: { index: false },
};

export default function DashboardUserPage() {
  return (
    <div className={`ud-root ${montserrat.className}`}>
      <UserDashboard />
    </div>
  );
}
