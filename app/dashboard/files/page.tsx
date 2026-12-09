"use client";
import * as React from "react";
import { FileManager } from "@/components/dashboard/file-manager";

export default function FilesPage() {
  return (
    <React.Suspense>
      <FileManager title="My Files" description="Everything you have uploaded, organized in folders." scope="files" />
    </React.Suspense>
  );
}
