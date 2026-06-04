"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type NavLink = {
  href: string;
  label: string;
};

export default function AppNav() {
  const pathname = usePathname();
  const [adminHref, setAdminHref] = useState("/admin");

  useEffect(() => {
    const isAdmin = localStorage.getItem("admin_ok") === "true";
    setAdminHref(isAdmin ? "/admin/home" : "/admin");
  }, []);

  // Leaderboard, Money, and Claim/Switch Player are intentionally omitted from
  // the nav for the event: Leaderboard/Money show wrong/blank data for the
  // friday_combined/nassau formats (to be wired post-event), and Claim is
  // de-emphasized in favor of the clean landing flow. The pages/routes still
  // exist and remain reachable by direct URL — only the nav links are removed.
  const links: NavLink[] = [
    { href: "/", label: "Home" },
    { href: "/teams", label: "Teams" },
    { href: "/score-entry", label: "Enter Scores" },
    { href: "/match-view", label: "Match View" },
    { href: "/schedule", label: "Schedule" },
    { href: adminHref, label: "Admin" },
  ];

  return (
    <div className="sticky top-0 z-50 border-b bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 py-3">
        {links.map((link) => {
          const isActive =
            pathname === link.href ||
            (link.href !== "/" &&
              link.href !== "/admin" &&
              pathname.startsWith(link.href));

          return (
            <Link
              key={`${link.label}-${link.href}`}
              href={link.href}
              className={`whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium ${
                isActive
                  ? "bg-black text-white"
                  : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}