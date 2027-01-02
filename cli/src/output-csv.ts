import { stringify } from "csv-stringify/sync";
import {
  INFO_COLUMNS,
  LIST_COLUMNS,
  POINT_COLUMNS,
  summary,
  type DisplayOptions,
  type RecordRow,
} from "./output-shared.js";
import type { QueryRow, Result, ShowRow } from "./types.js";

const jsonCell = (value: unknown): string | null =>
  value === null || value === undefined ? null : JSON.stringify(value);

/** Protect spreadsheet text while preserving numeric values and identifiers. */
function spreadsheetText(value: string | null | undefined): string | null | undefined {
  return value && /^(?:[ \u00a0]*[=+@-]|[\t\r\n])/.test(value) ? `'${value}` : value;
}

function pointCsv(row: QueryRow, benchmark = row.benchmark): RecordRow {
  const p = row.point;
  return {
    rank: row.rank ?? null, point_id: p.id, model: p.model,
    model_display: spreadsheetText(p.model_display), company: p.company,
    company_display: spreadsheetText(p.company_display), channel: p.channel,
    plan_id: p.plan_id, plan: spreadsheetText(p.plan), plan_display: spreadsheetText(p.plan_display),
    billing: p.billing, price_usd: p.price_usd, monthly_tokens: p.monthly_tokens,
    real_usd_per_mtok: p.real_usd_per_mtok, confidence: p.confidence,
    workload: p.workload ?? null, data_date: p.data_date ?? null,
    unmetered: p.unmetered ?? false, promo_until: p.promo_until ?? null,
    source: spreadsheetText(p.source), decision_note: spreadsheetText(p.decision_note),
    evidence_json: jsonCell(p.evidence), board: benchmark?.board ?? null,
    configuration_id: benchmark?.configuration_id ?? null, score: benchmark?.score ?? null,
    benchmark_json: jsonCell(benchmark),
  };
}

function csvRows(result: Result): { columns: string[]; rows: RecordRow[] } {
  if (result.meta.command === "list") {
    const resource = result.meta.resource!;
    return {
      columns: LIST_COLUMNS[resource],
      rows: (result.rows as RecordRow[]).map((row) => ({
        ...row,
        model_display: spreadsheetText(row.model_display as string | undefined),
        company_display: spreadsheetText(row.company_display as string | undefined),
        plan_display: spreadsheetText(row.plan_display as string | undefined),
        name: spreadsheetText(row.name as string | undefined),
        metric: spreadsheetText(row.metric as string | undefined),
        companies_json: jsonCell(row.companies),
      })),
    };
  }
  if (result.meta.command === "info") return {
    columns: INFO_COLUMNS,
    rows: (result.rows as RecordRow[]).map((row) => ({
      snapshot: row.snapshot, source: row.source, source_path: row.source_path,
      counts_json: jsonCell(row.counts), conventions_json: jsonCell(row.conventions),
    })),
  };
  if (result.meta.command === "show") return {
    columns: POINT_COLUMNS,
    rows: (result.rows as ShowRow[]).flatMap((row) =>
      (row.benchmarks.length ? row.benchmarks : [null]).map((b) =>
        pointCsv({ point: row.point, benchmark: b }, b))),
  };
  return { columns: POINT_COLUMNS, rows: (result.rows as QueryRow[]).map((row) => pointCsv(row)) };
}

export function renderCsv(result: Result, options?: DisplayOptions): { stdout: string; stderr: string } {
  const { columns, rows } = csvRows(result);
  return {
    stdout: stringify(rows, { header: true, columns, cast: { boolean: (value) => String(value) } }),
    stderr: summary(result, rows.length, options),
  };
}
