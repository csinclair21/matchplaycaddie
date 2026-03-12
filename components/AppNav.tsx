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

  const links: NavLink[] = [
    { href: "/", label: "Home" },
    { href: "/leaderboard", label: "Leaderboard" },
    { href: "/teams", label: "Teams" },
    { href: "/score-entry", label: "Enter Scores" },
    { href: "/match-view", label: "Match View" },
    { href: "/schedule", label: "Schedule" },
    { href: "/money", label: "Money" },
    { href: "/claim", label: "Claim / Switch Player" },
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