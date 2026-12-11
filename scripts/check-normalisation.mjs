import { parseCsv } from "./read-source-csv.mjs";
import { readFile } from "node:fs/promises";
import {
  normalizeIdentity,
  normalizeDate,
  normalizeAmount,
  normalizeOptIn,
} from "../lib/normalisation.ts";

const sources = [
  { name: "online", reference: "order_id", date: "ordered_at", email: true, purchases: true },
  { name: "store", reference: "ticket_id", date: "sold_at", email: false, purchases: true },
  { name: "events", reference: "registration_id", date: "attended_at", email: true, purchases: false },
];

function summarize(rows, source) {
  const normalized = rows.map(row => ({
    ...normalizeIdentity(row),
    date: normalizeDate(row[source.date]),
    amount: source.purchases ? normalizeAmount(row.amount_eur) : null,
    consent: source.email ? normalizeOptIn(row.email_opt_in) : null,
  }));
  const nulls = field => normalized.filter(row => row[field] === null).length;

  return {
    source: source.name,
    rows: rows.length,
    duplicateRows: rows.length - new Set(rows.map(row => row[source.reference])).size,
    nullName: nulls("name"),
    nullCity: nulls("city"),
    nullEmail: source.email ? nulls("email") : null,
    nullPhone: nulls("phone"),
    nullDate: nulls("date"),
    nullAmount: source.purchases ? nulls("amount") : null,
    unknownEmailConsent: source.email ? nulls("consent") : null,
    phoneRecoveredFromName: normalized.filter(row => row.phoneRecoveredFromName).length,
  };
}

const report = await Promise.all(sources.map(async source => {
  const file = new URL(`../data/source_${source.name}.csv`, import.meta.url);
  return summarize(parseCsv(await readFile(file, "utf8")), source);
}));

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.table(report);
}
