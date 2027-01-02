import type { QueryOptions, Result } from "./types.js";

export type RecordRow = Record<string, unknown>;
export type DisplayOptions = Pick<QueryOptions, "sort" | "feeBand" | "config">;

export const POINT_COLUMNS = [
  "rank", "point_id", "model", "model_display", "company", "company_display",
  "channel", "plan_id", "plan", "plan_display", "billing", "price_usd",
  "monthly_tokens", "real_usd_per_mtok", "confidence", "workload", "data_date",
  "unmetered", "promo_until", "source", "decision_note", "evidence_json",
  "board", "configuration_id", "score", "benchmark_json",
];
export const LIST_COLUMNS = {
  models: ["model", "model_display", "company", "company_display", "plans", "channels", "points"],
  companies: ["company", "company_display", "models", "plans", "points"],
  channels: ["channel", "models", "plans", "points"],
  plans: ["plan_id", "plan_display", "channel", "companies_json", "models", "points"],
  boards: ["board", "name", "metric", "snapshot", "configurations"],
};
export const INFO_COLUMNS = ["snapshot", "source", "source_path", "counts_json", "conventions_json"];

export const dataSource = (source: string, sourcePath: string | null): string =>
  (source === "file" || source === "cache") && sourcePath ? `${source}: ${sourcePath}` : source;

export function summary(result: Result, exportedRows?: number, options?: DisplayOptions): string {
  const meta = result.meta;
  const lines: string[] = [];
  if (meta.command !== "info") {
    const source = dataSource(meta.source, meta.sourcePath);
    let line = `Snapshot: ${meta.snapshot} | Source: ${source}`;
    if (meta.view) line += ` | View: ${meta.view}`;
    if (meta.resource) line += ` | Resource: ${meta.resource}`;
    lines.push(line);
  }
  if (meta.board) {
    let board = `Board: ${meta.board} | Board snapshot: ${meta.boardSnapshot ?? "N/A"}`;
    if (meta.view === "table" || meta.command === "compare") board += ` | Config: ${options?.config ?? "best"}`;
    lines.push(board);
  }
  lines.push(`Total: ${meta.total} | Returned: ${meta.returned} | Truncated: ${meta.truncated}`);
  if (exportedRows !== undefined) lines.push(`exported_rows: ${exportedRows}`);
  if (meta.view === "price") lines.push("Order: USD/MTok ascending; ties by Point ID.");
  else if (meta.view === "allowance") {
    lines.push("Order: monthly tokens descending; ties by Point ID.");
    lines.push(`Fee band: ${options?.feeBand ?? "all"}`);
  } else if (meta.view === "table" && options) {
    const sort = options.sort.includes(":") ? options.sort : `${options.sort}:asc`;
    lines.push(`Order: ${sort}`);
  }
  for (const warning of meta.warnings) {
    lines.push(warning.point_id ? `${warning.message} [${warning.point_id}]` : warning.message);
  }
  return lines.join("\n") + "\n";
}
