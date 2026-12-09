"use client";
import * as React from "react";
import { FileManager } from "@/components/dashboard/file-manager";

export default function DocumentsPage() {
  return (
    <React.Suspense>
      <FileManager title="Documents" description="PDF, Word, PowerPoint, Excel and text files from every folder." scope="kind" kind="document" />
    </React.Suspense>
  );
}
