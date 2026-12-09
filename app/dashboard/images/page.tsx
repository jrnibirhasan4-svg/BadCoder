"use client";
import * as React from "react";
import { FileManager } from "@/components/dashboard/file-manager";

export default function ImagesPage() {
  return (
    <React.Suspense>
      <FileManager title="Images" description="JPG, PNG and WEBP files from every folder." scope="kind" kind="image" />
    </React.Suspense>
  );
}
