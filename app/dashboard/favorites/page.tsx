"use client";
import * as React from "react";
import { FileManager } from "@/components/dashboard/file-manager";

export default function FavoritesPage() {
  return (
    <React.Suspense>
      <FileManager title="Favorites" description="Files you have starred." scope="favorites" />
    </React.Suspense>
  );
}
