import type {
  Configuration,
  Mapping,
  Point,
  Row,
  SiteData,
  SiteDetails,
} from "./types";

type PackedPoint = Omit<Point, "source" | "note" | "decision_note" | "evidence"> & {
  source?: string;
  note?: string;
  decision_note?: string;
  evidence?: { label: string; url: string }[];
};

type PackedConfiguration = Omit<Configuration, "source"> & {
  source?: string;
};

export type PackedData = Omit<SiteData, "points" | "configurations" | "mappings"> & {
  points: PackedPoint[];
  configurations: PackedConfiguration[];
  mappings: (Partial<Mapping> & Pick<Mapping, "configuration_id" | "point_id">)[];
};

function hydratePoint(p: PackedPoint): Point {
  const decisionNote = p.decision_note ?? "";
  const out: Point = {
    ...p,
    source: p.source ?? "",
    decision_note: decisionNote,
    note: p.note ?? decisionNote,
    evidence: p.evidence ?? [],
  };
  if (out.note_en === undefined && out.decision_note_en !== undefined) {
    out.note_en = out.decision_note_en;
  }
  return out;
}

// The download files stay complete; site.json references shared configurations
// once instead of repeating their fields for every subscription point, and
// site-core.json omits detail-only prose loaded lazily from site-details.json.
export function unpackData(data: PackedData): SiteData {
  const configurations: Configuration[] = data.configurations.map((c) => ({
    ...c,
    source: c.source ?? "",
  }));
  const configs = new Map(configurations.map((c) => [c.configuration_id, c]));
  return {
    ...data,
    points: data.points.map(hydratePoint),
    configurations,
    mappings: data.mappings.map((m) => {
      const c = configs.get(m.configuration_id);
      if (!c) throw new Error(`Missing benchmark configuration: ${m.configuration_id}`);
      const { model, ...fields } = c;
      return {
        ...fields,
        ...m,
        source: m.source ?? fields.source ?? "",
        mapping_note: m.mapping_note ?? fields.mapping_note ?? "",
      } as Mapping;
    }),
  };
}

export function mergeSiteDetails(data: SiteData, details: SiteDetails): SiteData {
  return {
    ...data,
    points: data.points.map((p) => {
      const pd = details.points[p.id];
      if (!pd) return p;
      const merged: Point = {
        ...p,
        ...pd,
        source: pd.source ?? p.source,
        decision_note: pd.decision_note ?? p.decision_note,
        note: pd.note ?? pd.decision_note ?? p.note,
        evidence: pd.evidence ?? p.evidence,
      };
      if (pd.note_en !== undefined) merged.note_en = pd.note_en;
      else if (pd.decision_note_en !== undefined) merged.note_en = pd.decision_note_en;
      return merged;
    }),
    configurations: data.configurations.map((c) => {
      const cd = details.configurations[c.configuration_id];
      return cd ? { ...c, ...cd } : c;
    }),
    mappings: data.mappings.map((m) => {
      const cd = details.configurations[m.configuration_id];
      return cd ? { ...m, ...cd } : m;
    }),
  };
}

export function applyDetailsToRows(rows: Row[], details: SiteDetails): Row[] {
  return rows.map((r) => {
    const pd = details.points[r.point.id];
    const cd = r.mapping ? details.configurations[r.mapping.configuration_id] : undefined;
    if (!pd && !cd) return r;
    const point: Point = pd
      ? {
          ...r.point,
          ...pd,
          source: pd.source ?? r.point.source,
          decision_note: pd.decision_note ?? r.point.decision_note,
          note: pd.note ?? pd.decision_note ?? r.point.note,
          evidence: pd.evidence ?? r.point.evidence,
          ...(pd.note_en !== undefined
            ? { note_en: pd.note_en }
            : pd.decision_note_en !== undefined
              ? { note_en: pd.decision_note_en }
              : {}),
        }
      : r.point;
    const mapping = r.mapping && cd ? { ...r.mapping, ...cd } : r.mapping;
    return { ...r, point, mapping };
  });
}

let detailsPromise: Promise<SiteDetails> | null = null;
let detailsCache: SiteDetails | null = null;

export function getCachedSiteDetails(): SiteDetails | null {
  return detailsCache;
}

export function loadSiteDetails(
  fetcher: typeof fetch = globalThis.fetch,
): Promise<SiteDetails> {
  if (detailsCache) return Promise.resolve(detailsCache);
  if (!detailsPromise) {
    detailsPromise = fetcher("/data/site-details.json")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<SiteDetails>;
      })
      .then((details) => {
        detailsCache = details;
        return details;
      })
      .catch((err) => {
        detailsPromise = null;
        throw err;
      });
  }
  return detailsPromise;
}

export function resetSiteDetailsCache(): void {
  detailsPromise = null;
  detailsCache = null;
}
