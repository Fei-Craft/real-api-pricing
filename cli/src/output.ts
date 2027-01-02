import { renderCsv } from "./output-csv.js";
import type { DisplayOptions } from "./output-shared.js";
import { renderTable } from "./output-table.js";
import type { DatasetContext, Format, Result } from "./types.js";

/** Render without writing streams; data and diagnostic channels stay separate. */
export function renderResult(result: Result, format: Format, context?: DatasetContext, options?: DisplayOptions): { stdout: string; stderr: string } {
  if (format === "json") return { stdout: JSON.stringify(result, null, 2) + "\n", stderr: "" };
  if (format === "csv") return renderCsv(result, options);
  return renderTable(result, context, options);
}
