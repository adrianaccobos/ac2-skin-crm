import { normalizeCity } from "./normalisation";

export const segmentLabels = {
  sample_conversion: "Sample to first purchase",
  replenishment: "Product replenishment",
} as const;

export type SegmentKind = keyof typeof segmentLabels;
export type SegmentCriteria = {
  kind: SegmentKind;
  sku: string;
  min_days: number;
  max_days: number;
  city: string;
};

export const defaultSegment: SegmentCriteria = {
  kind: "sample_conversion", sku: "", min_days: 7, max_days: 30, city: "",
};

export function parseSegmentCriteria(input: unknown): SegmentCriteria | null {
  if (!input || typeof input !== "object") return null;
  const { kind, sku, min_days, max_days, city } = input as Record<string, unknown>;
  if (kind !== "sample_conversion" && kind !== "replenishment") return null;
  if (typeof sku !== "string" || (sku !== "" && !/^AC\d{3}$/.test(sku))) return null;
  if (kind === "replenishment" && !sku) return null;
  if (typeof min_days !== "number" || typeof max_days !== "number"
      || !Number.isInteger(min_days) || !Number.isInteger(max_days)
      || min_days < 0 || max_days < min_days || max_days > 730) return null;
  if (typeof city !== "string" || city.length > 70) return null;
  const normalizedCity = city.trim() ? normalizeCity(city) : "";
  if (normalizedCity === null) return null;
  return { kind, sku, min_days, max_days, city: normalizedCity };
}
