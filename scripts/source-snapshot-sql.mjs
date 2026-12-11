import { sourceDefinitions } from "./source-rows.mjs";

const sqlValue = value => {
  if (value === null) return "null";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "'" + value.replaceAll("'", "''") + "'";
};

function values(rows) {
  return rows.map(row => "  (" + row.map(sqlValue).join(", ") + ")").join(",\n");
}

export function stage(name, columns, rows) {
  const declaration = `create temporary table ${name} (\n  ${columns.join(",\n  ")}\n) on commit drop;`;
  if (!rows.length) return declaration;
  return declaration + `\ninsert into ${name} values\n${values(rows)};`;
}

function verificationSql(definition) {
  const { source, fields } = definition;
  const fingerprint = fields
    .map(field => `coalesce(octet_length(${field})::text || ':' || ${field}, '-1:')`)
    .join(" ||\n               ");
  return `  if exists (
    select 1
    from (select raw_id, content_hash from ac2_expected_sources where source = '${source}') e
    full join (
      select raw_id, md5(${fingerprint}) as content_hash
      from public.source_${source}
    ) actual using (raw_id)
    where e.content_hash is distinct from actual.content_hash
  ) then
    raise exception 'Source ${source} differs from the CSV used for this identity run';
  end if;`;
}

export function sourceSnapshotSql(input) {
  const expected = stage("ac2_expected_sources", [
    "source text", "raw_id text", "content_hash text", "primary key (source, raw_id)",
  ], input.map(row => [row.source, row.raw.raw_id, row.contentHash]));
  return `${expected}

do $verify$
begin
${sourceDefinitions.map(verificationSql).join("\n")}
end
$verify$;`;
}
