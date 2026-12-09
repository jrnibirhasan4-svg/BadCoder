import { api } from "@/lib/client";

/** Asks the server for a 2-minute signed URL, then triggers a normal browser download. */
export async function downloadFile(id: string) {
  const { url, name } = await api<{ url: string; name: string }>(`/api/files/${id}/url?mode=download`);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
