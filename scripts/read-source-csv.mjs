/** Read the UTF-8 CSVs generated for this project, including quoted commas and escaped quotes. */
export function parseCsv(input) {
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

