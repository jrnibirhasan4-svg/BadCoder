"use client";
import * as React from "react";
import { FileManager } from "@/components/dashboard/file-manager";

export default function TrashPage() {
  return (
    <React.Suspense>
      <FileManager title="Trash" description="Restore files, or delete them permanently to free up space. Files here still count toward your storage." scope="trash" />
    </React.Suspense>
  );
}
