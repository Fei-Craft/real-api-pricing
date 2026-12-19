import { displayPlan, manufacturer, modelFamilyLabel, price, searchTokens } from "./domain";
import type { Lang, Point } from "./types";

export type Dimension = "models" | "plans" | "selected";
export interface Choice {
  id: string;
  name: string;
  meta: string;
  search: string;
}
interface Group {
  id: string;
  name: string;
  logo: string;
  choices: Choice[];
}

// Drill down in one direction. The current dimension never filters itself,
// so checking the first pair leaves every other matching pair reachable.
export function selectionScope(
  points: Point[], dimension: Dimension, models: string[], plans: string[],
) {
  if (dimension === "models") return points;
  const byModel = new Set(models);
  const byPlan = new Set(dimension === "selected" ? plans : []);
  return points.filter((point) =>
    (!byModel.size || byModel.has(point.model)) && (!byPlan.size || byPlan.has(point.plan)),
  );
}

export function newComparisonIds(points: Point[], picked: string[], selected: string[] | null) {
  const visible = new Set(points.map((p) => p.id));
  for (const id of picked) visible.delete(id);
  // The first picked pair is the baseline. Preserve manual selection order.
  return selected === null ? [...visible] : selected.filter((id) => visible.delete(id));
}

// An exact point is one model on one plan. Keep its ID even when two
// channels share a display name or when a model has multiple scores.
export function selectionGroups(points: Point[], dimension: Dimension, lang: Lang) {
  const groups = new Map<string, Group>();
  const seen = new Set<string>();
  const zh = lang === "zh";
  const models = dimension === "models";
  const exact = dimension === "selected";
  const cheapest = new Map<string, number>();
  if (models) {
    for (const p of points) {
      cheapest.set(p.model, Math.min(cheapest.get(p.model) ?? Infinity, p.real_usd_per_mtok));
    }
  }
  const byFee = (a: Point, b: Point) =>
    (a.price_usd ?? Infinity) - (b.price_usd ?? Infinity);
  for (const p of models ? points : [...points].sort(byFee)) {
    const id = exact ? p.id : models ? p.model : p.plan;
    if (seen.has(id)) continue;
    seen.add(id);
    const maker = manufacturer(p.vendor);
    const model = modelFamilyLabel(p);
    const plan = displayPlan(p.plan, lang);
    const key = exact ? p.model : models ? maker : p.channel;
    let group = groups.get(key);
    if (!group) {
      group = { id: key, name: exact ? model : key, logo: models || exact ? maker : p.channel, choices: [] };
      groups.set(key, group);
    }
    const modelText = `${maker} ${p.vendor} ${model} ${p.model}`;
    const planText = `${plan} ${p.plan} ${p.plan_en ?? ""} ${p.channel} ${p.local_price ?? ""}`;
    const fee = p.billing === "metered" ? "API" : p.price_usd === 0
      ? (zh ? "免费" : "Free") : price(p.price_usd) + (zh ? "/月" : "/mo");
    group.choices.push({
      id,
      name: models ? model : plan,
      meta: exact ? `${p.channel} · ${price(p.real_usd_per_mtok)}/MTok`
        : models ? (zh ? "最低 " : "From ") + price(cheapest.get(id)!) + "/MTok" : fee,
      search: (exact ? `${modelText} ${p.model_display} ${p.plan_gen ?? ""} ${planText}` : models ? modelText : planText).toLowerCase(),
    });
  }
  return [...groups.values()].sort((a, b) =>
    exact ? a.name.localeCompare(b.name) : b.choices.length - a.choices.length || a.name.localeCompare(b.name),
  );
}

export function filterChoices(groups: Group[], query: string, selectedOnly: Set<string> | null) {
  const terms = query.split(/[,，\n]/).map(searchTokens).filter((tokens) => tokens.length);
  if (!terms.length && !selectedOnly) return groups;
  return groups.flatMap((group) => {
    const choices = group.choices.filter((c) =>
      (!selectedOnly || selectedOnly.has(c.id)) &&
      (!terms.length || terms.some((tokens) => tokens.every((t) => c.search.includes(t)))),
    );
    return choices.length ? [{ ...group, choices }] : [];
  });
}

// Only change the listed items. Searches and collapsed groups must never
// silently replace selections made on a previous pass.
export function toggleChoices(current: Set<string>, choices: Choice[], mode: "toggle" | "add" = "toggle") {
  const remove = mode === "toggle" && choices.every((c) => current.has(c.id));
  const next = new Set(current);
  for (const { id } of choices) remove ? next.delete(id) : next.add(id);
  return [...next];
}
