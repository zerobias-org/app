"use client";

import { useCallback, useEffect, useState } from "react";
import type { ProductExtended } from "@zerobias-com/portal-sdk";
import { useSession } from "@/context/session-context";
import { toUserMessage } from "@/lib/errors";
import { RemoteTable, type Column, type ColumnOptionsMap, type FilterState, type SortState } from "@/components/RemoteTable";

const PAGE_SIZE = 10;

const COLUMNS: Column<ProductExtended>[] = [
  {
    key: "imageUrl",
    header: "Logo",
    width: "56px",
    // eslint-disable-next-line @next/next/no-img-element
    cell: (p) => (p.imageUrl ? <img src={p.imageUrl.toString()} alt={p.name} width={20} height={20} /> : null),
  },
  { key: "name", header: "Name", cell: (p) => p.name },
  { key: "code", header: "Code", cell: (p) => <code>{p.code}</code> },
  {
    key: "status",
    header: "Status",
    // The options endpoint calls this column `status`; the search body wants a `statuses` array.
    filterParam: "statuses",
    cell: (p) => <span className={`chip ${p.status?.toString() === "published" ? "success" : "neutral"}`}>{p.status?.toString()}</span>,
  },
];

/**
 * Remote table: RemoteTable over a server-paged, sortable, filterable endpoint (the product catalog, there in every
 * org). Two calls work together:
 *
 *   portalClient.getProductApi().searchProductsOptions()  which columns the server can sort and filter, and by what
 *   portalClient.getProductApi().search(body, page, size, sort)  one page of rows
 *
 * The page owns the query state (page, sort, filters, search); every change re-runs `load()`.
 */
export function RemoteTableExample() {
  const { api, org } = useSession();
  const [rows, setRows] = useState<ProductExtended[]>([]);
  const [options, setOptions] = useState<ColumnOptionsMap | undefined>();
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<SortState | null>(null);
  const [filters, setFilters] = useState<FilterState>({});
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // The server's sort and filter options, once.
  useEffect(() => {
    if (!api) return;
    api.portalClient.getProductApi().searchProductsOptions()
      .then((res) => setOptions(res.options as unknown as ColumnOptionsMap))
      .catch((err) => console.warn("searchProductsOptions failed; the table falls back to a plain list", err));
  }, [api]);

  const load = useCallback(() => {
    if (!api) return;
    const body: Record<string, unknown> = {};
    if (search.trim()) body.search = search.trim();
    for (const [key, values] of Object.entries(filters)) {
      if (!values.length) continue;
      body[COLUMNS.find((c) => c.key === key)?.filterParam ?? key] = values;
    }
    return api.portalClient.getProductApi()
      .search(body as never, page, PAGE_SIZE, sort ? ({ active: sort.active, direction: sort.direction } as never) : undefined)
      .then((results) => {
        setRows(results.items);
        setError(null);
      })
      .catch((err) => {
        console.error("Product search failed", err);
        setError(toUserMessage(err));
        setRows([]);
      })
      .finally(() => setLoading(false));
  }, [api, page, sort, filters, search]);

  useEffect(() => {
    void load();
  }, [load, org?.id]);

  // A new sort, filter or search starts again at page 1.
  const changeQuery = <T,>(setter: (v: T) => void) => (value: T) => {
    setLoading(true);
    setPage(1);
    setter(value);
  };

  return (
    <div className="page table-page">
      <div className="doc" data-testid="remote-table-intro">
        <h1>Remote table</h1>
        <p className="lead">The product catalog, paged, sorted, filtered and searched on the server.</p>
        <details>
          <summary>How it works</summary>
          <ol>
            <li>The page keeps the query: <code>page</code>, <code>sort</code>, <code>filters</code>, <code>search</code>. Each change
              re-runs <code>load()</code>; a new sort, filter or search goes back to page 1.</li>
            <li><code>load()</code> builds the search body and calls <code>getProductApi().search(body, page, size, sort)</code>.
              <code>sort</code> is already the SDK&apos;s <code>SortObject</code> shape (<code>active</code>, <code>direction</code>).</li>
            <li><code>searchProductsOptions()</code> says which columns the server can sort and filter, and by which values;
              <code>RemoteTable</code> shows those controls. Nothing here hardcodes them.</li>
            <li>A column&apos;s <code>filterParam</code> maps its filter to a different body field (<code>status</code> →
              <code>statuses</code>).</li>
            <li>Paging is next/previous: the search endpoints don&apos;t return a total, so a short page means the last one.</li>
          </ol>
          <p>The source is <code>src/boilerplate/RemoteTableExample.tsx</code>; the table is <code>src/components/RemoteTable.tsx</code>.</p>
        </details>
      </div>
      <div className="table-box">
        <RemoteTable
          columns={COLUMNS}
          rows={rows}
          rowKey={(p) => p.id.toString()}
          loading={loading}
          error={error}
          emptyMessage="No products found."
          columnOptions={options}
          sort={sort}
          onSortChange={changeQuery(setSort)}
          filters={filters}
          onFiltersChange={changeQuery(setFilters)}
          search={search}
          onSearchChange={changeQuery(setSearch)}
          searchPlaceholder="Search products…"
          page={page}
          pageSize={PAGE_SIZE}
          hasNext={rows.length === PAGE_SIZE}
          onPageChange={(next) => {
            setLoading(true);
            setPage(next);
          }}
        />
      </div>
    </div>
  );
}
