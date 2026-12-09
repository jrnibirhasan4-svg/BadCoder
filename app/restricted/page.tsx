"use client";
import * as React from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

/** Landing spot for suspended or blocked accounts. Clears any leftover session cookie. */
export default function RestrictedPage() {
  React.useEffect(() => {
    fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  }, []);
  return (
    <div className="grid min-h-screen place-items-center px-5">
      <div className="card max-w-md p-8 text-center">
        <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-danger/12">
          <ShieldAlert className="h-7 w-7 text-danger" />
        </div>
        <h1 className="text-xl font-extrabold">Your account access has been restricted.</h1>
        <p className="mt-2 text-sm text-muted">If you believe this is a mistake, contact the site owner.</p>
        <Link href="/" className={buttonClass("outline", "md", "mt-6")}>
          Back to home
        </Link>
      </div>
    </div>
  );
}
