import type { Metadata } from "next";
import { Profile } from "@/components/profile/profile";
import { SiteHeader } from "@/components/site-header";
import "../dashboard-user/dashboard.css";
import "./profile.css";

export const metadata: Metadata = {
  title: "Your profile — Dataimplus",
  robots: { index: false },
};

export default function ProfilePage() {
  return (
    <>
      <SiteHeader />
      <div className="under-header">
        <div className="pf-root">
          <Profile />
        </div>
      </div>
    </>
  );
}
