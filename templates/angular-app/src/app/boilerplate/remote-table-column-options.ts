/**
 * What a `…Options()` endpoint says about one column: whether the server can sort it, filter it, and by which values.
 * `zb-remote-table-header` reads it to show the sort and filter controls, so the page never hardcodes them.
 */
export interface RemoteTableColumnOptions {
  sortable?: boolean;
  filterable?: boolean;
  values?: unknown[];
  [key: string]: unknown;
}
