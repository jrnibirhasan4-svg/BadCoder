"use client";
import * as React from "react";
import { ChevronLeft, ChevronRight, Search, type LucideIcon } from "lucide-react";
import { Input } from "@/components/ui/field";
import { EmptyState, ErrorNotice, Skeleton } from "@/components/ui/feedback";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  className?: string;
  /** hide below the sm breakpoint */
  hideOnMobile?: boolean;
}

interface Props<T> {
  resource: string;
  columns: Column<T>[];
  /** extra query string, e.g. "status=suspended" */
  query?: string;
  searchPlaceholder?: string;
  searchable?: boolean;
  pageSize?: number;
  /** change this value to force a reload */
  refreshKey?: number;
  empty: { icon: LucideIcon; title: string; description?: string };
  onRowClick?: (row: T) => void;
  toolbar?: React.ReactNode;
}

/** Server-paginated, searchable admin table backed by /api/admin/list/[resource]. */
export function DataTable<T extends { id: string | number }>({
  resource,
  columns,
  query = "",
  searchPlaceholder = "Search",
  searchable = true,
  pageSize = 20,
  refreshKey = 0,
  empty,
  onRowClick,
  toolbar,
}: Props<T>) {
  const [rows, setRows] = React.useState<T[] | null>(null);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(0);
  const [search, setSearch] = React.useState("");
  const [q, setQ] = React.useState("");
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);
  React.useEffect(() => setPage(0), [query]);

  const load = React.useCallback(() => {
    const qs = new URLSearchParams(query);
    qs.set("limit", String(pageSize));
    qs.set("offset", String(page * pageSize));
    if (q) qs.set("q", q);
    api<{ rows: T[]; total: number }>(`/api/admin/list/${resource}?${qs}`)
      .then((r) => {
        setRows(r.rows);
        setTotal(r.total);
        setError("");
      })
      .catch((e) => setError(e.message));
  }, [resource, query, pageSize, page, q]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(load, [load, refreshKey]);

  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div>
      {(searchable || toolbar) && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {searchable && (
            <div className="relative w-full sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={searchPlaceholder} aria-label={searchPlaceholder} className="h-10 pl-10" />
            </div>
          )}
          {toolbar && <div className="ml-auto flex flex-wrap items-center gap-2">{toolbar}</div>}
        </div>
      )}
      {error && <ErrorNotice message={error} onRetry={load} />}

      <div className="card overflow-hidden">
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-surface-2/50 text-xs font-semibold uppercase tracking-wide text-muted">
                {columns.map((c) => (
                  <th key={c.key} scope="col" className={cn("px-4 py-3", c.hideOnMobile && "hidden sm:table-cell", c.className)}>
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {!rows
                ? Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i}>
                      {columns.map((c) => (
                        <td key={c.key} className={cn("px-4 py-3.5", c.hideOnMobile && "hidden sm:table-cell")}>
                          <Skeleton className="h-4" />
                        </td>
                      ))}
                    </tr>
                  ))
                : rows.map((r) => (
                    <tr
                      key={r.id}
                      onClick={onRowClick ? () => onRowClick(r) : undefined}
                      className={cn("transition hover:bg-surface-2/50", onRowClick && "cursor-pointer")}
                    >
                      {columns.map((c) => (
                        <td key={c.key} className={cn("px-4 py-3 align-middle", c.hideOnMobile && "hidden sm:table-cell", c.className)}>
                          {c.render(r)}
                        </td>
                      ))}
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        {rows && rows.length === 0 && <EmptyState icon={empty.icon} title={empty.title} description={empty.description} className="py-12" />}
        {rows && rows.length > 0 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-[13px] text-muted">
            <span>
              {page * pageSize + 1} to {Math.min((page + 1) * pageSize, total)} of {total.toLocaleString()}
            </span>
            <div className="flex items-center gap-1">
              <button onClick={() => setPage((p) => p - 1)} disabled={page === 0} aria-label="Previous page" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-surface-2 disabled:opacity-40">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2">
                {page + 1} / {pages}
              </span>
              <button onClick={() => setPage((p) => p + 1)} disabled={page + 1 >= pages} aria-label="Next page" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-surface-2 disabled:opacity-40">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
