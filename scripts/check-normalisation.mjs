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

/** Read the UTF-8 CSVs generated for this project, including quoted commas and escaped quotes. */
function parseCsv(input) {
  const records = [];
  let record = [];
  let field = "";
  let quoted = false;
  const text = input.replace(/^\uFEFF/, "");

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character !== '"') {
        field += character;
      } else if (text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = false;
      }
    } else if (character === '"' && field === "") {
      quoted = true;
    } else if (character === ",") {
      record.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      record.push(field);
      records.push(record);
      record = [];
      field = "";
      if (character === "\r" && text[index + 1] === "\n") index += 1;
    } else {
      field += character;
    }
  }

  if (quoted) throw new Error("Unclosed quotation mark in CSV.");
  if (record.length || field) records.push([...record, field]);
  const [headers, ...rows] = records;
  if (!headers?.length || new Set(headers).size !== headers.length) {
    throw new Error("CSV requires distinct column names.");
  }
  return rows.map((row, index) => {
    if (row.length !== headers.length) {
      throw new Error(`CSV record ${index + 2} has the wrong number of columns.`);
    }
    return Object.fromEntries(headers.map((header, column) => [header, row[column]]));
  });
}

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
