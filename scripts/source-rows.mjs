import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { parseCsv } from "./read-source-csv.mjs";

export const sourceDefinitions = [
  { source: "online", reference: "order_id", fields: ["raw_id", "order_id", "full_name", "city", "email", "phone", "ordered_at", "items", "amount_eur", "email_opt_in"] },
  { source: "events", reference: "registration_id", fields: ["raw_id", "registration_id", "full_name", "city", "email", "phone", "event_name", "attended_at", "sample_sku", "skin_quiz", "email_opt_in"] },
  { source: "store", reference: "ticket_id", fields: ["raw_id", "ticket_id", "full_name", "city", "phone", "sold_at", "items", "amount_eur"] },
];

export async function readSourceRows() {
  const batches = await Promise.all(sourceDefinitions.map(async (definition, sourceRank) => {
    const { source, reference, fields } = definition;
    const csv = await readFile(new URL(`../data/source_${source}.csv`, import.meta.url), "utf8");
    return parseCsv(csv).map(raw => {
      if (!fields.every(field => field in raw) || !raw.raw_id || !raw[reference]) {
        throw new Error(`Invalid row in the ${source} CSV.`);
      }
      const payload = fields.map(field => `${Buffer.byteLength(raw[field])}:${raw[field]}`).join("");
      return {
        source, sourceRank, raw, reference: raw[reference],
        contentHash: createHash("md5").update(payload).digest("hex"),
      };
    });
  }));
  return batches.flat();
}
