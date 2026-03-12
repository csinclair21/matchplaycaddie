"use client";

import Link from "next/link";

const adminLinks = [
  {
    href: "/admin/players",
    title: "Players",
    description: "Edit players, handicaps, and team assignments",
  },
  {
    href: "/admin/teams",
    title: "Teams",
    description: "Rename teams and review rosters",
  },
  {
    href: "/admin/courses",
    title: "Courses",
    description: "Configure courses, pars, and stroke indexes",
  },
  {
    href: "/admin/round-setup",
    title: "Round Setup",
    description: "Set round format, course, pairings, and clear scores",
  },
  {
    href: "/admin/match-play",
    title: "Match Play",
    description: "View match status and unlock completed matches",
  },
  {
    href: "/admin/money",
    title: "Money Admin",
    description: "Set team winner override for payouts",
  },
];

export default function AdminHomePage() {
  return (
    <div className="min-h-screen p-6">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-3xl font-semibold">Admin Tools</h1>
        <p className="mt-2 text-gray-600">
          Manage event setup, scoring controls, and payouts.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
          {adminLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-xl border p-5 transition hover:bg-gray-50"
            >
              <div className="text-xl font-semibold">{link.title}</div>
              <div className="mt-2 text-gray-600">{link.description}</div>
            </Link>
          ))}
        </div>

        <div className="mt-10 border-t pt-6">
          <div className="text-sm font-medium text-gray-500">Public Site</div>
          <div className="mt-3">
            <Link
              href="/"
              className="inline-flex rounded-md border px-4 py-2 hover:bg-gray-50"
            >
              Go to Public Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}