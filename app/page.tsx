"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="hero-surface flex min-h-screen items-center justify-center overflow-hidden px-5 py-16">
      <section className="w-full max-w-3xl text-center">
        <p className="mb-8 inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-5 py-2 text-sm font-semibold text-muted backdrop-blur">
          Assalamualaikum JRONFire
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#bfefff] shadow-[0_0_8px_2px_rgba(191,239,255,0.75)]" />
        </p>

        <h1 className="font-display text-4xl font-extrabold leading-tight sm:text-6xl">
          Your Digital World, All in One Place.
        </h1>

        <p className="mx-auto mt-6 max-w-2xl text-base text-muted sm:text-lg">
          Store your files, organize your content, and share everything securely with BAD CODER.
        </p>

        <div className="mt-10 flex justify-center">
          <Link href="/login" className={buttonClass("primary", "lg", "w-full sm:w-auto")}>
            Get Started <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </main>
  );
}
