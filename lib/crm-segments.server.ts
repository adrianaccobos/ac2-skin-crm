import "server-only";
import { createHash } from "node:crypto";
import { getCrmServerClient, requireCrmSuccess } from "./crm-data";
import { parseSegmentCriteria, type SegmentCriteria } from "./crm-segment-rules";

type AudienceMember = {
  contact_id: number; full_name: string | null; email: string; latest_activity: string; sku: string;
};

export type SavedSegment = { id: number; name: string; criteria: SegmentCriteria };
export type CatalogueProduct = { sku: string; name: string };

export async function listSegmentOptions() {
  const db = getCrmServerClient();
  const [results, products] = await Promise.all([
    db.from("segment").select("segment_id,name,criteria").eq("channel", "email").order("segment_id"),
    db.from("product").select("sku,name").order("sku"),
  ]);
  requireCrmSuccess(results);
  requireCrmSuccess(products);

  const saved = (results.data ?? []).flatMap(row => {
    const criteria = parseSegmentCriteria(row.criteria);
    return criteria ? [{ id: row.segment_id as number, name: row.name as string, criteria }] : [];
  });
  return { saved, products: (products.data ?? []) as CatalogueProduct[] };
}

export async function evaluateSegment(criteria: SegmentCriteria) {
  const result = await getCrmServerClient().rpc("crm_email_segment_snapshot", { p_criteria: criteria });
  requireCrmSuccess(result);
  if (!Array.isArray(result.data)) throw new Error("Invalid segment response");
  const people = result.data as AudienceMember[];
  const version = createHash("sha256").update(JSON.stringify(people.map(person => [person.contact_id, person.email]))).digest("hex");
  return { people, version };
}

export async function saveSegment(name: string, criteria: SegmentCriteria) {
  const result = await getCrmServerClient().from("segment").insert({ name, channel: "email", criteria })
    .select("segment_id,name").single();
  if (result.error?.code === "23505") return null;
  requireCrmSuccess(result);
  return { id: result.data?.segment_id as number, name };
}

export function asAudienceCsv(people: AudienceMember[]) {
  const safeCell = (value: string) => {
    const safe = /^[=+\-@\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return ["email", ...people.map(person => safeCell(person.email))].join("\r\n") + "\r\n";
}
