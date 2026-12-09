export interface FolderRow {
  id: string;
  name: string;
  parent_id: string | null;
  created_at?: string;
}

/** Flat list of every folder with its full path label, for pickers. */
export function buildFolderOptions(rows: FolderRow[], exclude?: Set<string>) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const label = (f: FolderRow): string => {
    const parts: string[] = [];
    let cur: FolderRow | undefined = f;
    for (let i = 0; cur && i < 14; i++) {
      parts.unshift(cur.name);
      cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
    }
    return parts.join(" / ");
  };
  return rows
    .filter((r) => !exclude?.has(r.id))
    .map((r) => ({ id: r.id, label: label(r) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** All descendant ids of a folder (used to stop a folder being moved into itself in the UI). */
export function descendantIds(rows: FolderRow[], rootId: string): Set<string> {
  const out = new Set<string>([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const r of rows) {
      if (r.parent_id && out.has(r.parent_id) && !out.has(r.id)) {
        out.add(r.id);
        grew = true;
      }
    }
  }
  return out;
}

export const FILES_CHANGED = "bc:files-changed";
export const notifyFilesChanged = () => window.dispatchEvent(new Event(FILES_CHANGED));
