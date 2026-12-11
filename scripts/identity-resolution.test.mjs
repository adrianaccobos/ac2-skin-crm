import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseCsv } from "./read-source-csv.mjs";
import { readSourceRows } from "./source-rows.mjs";
import { resolveIdentities } from "../lib/identity-resolution.mjs";

const input = await readSourceRows();
const result = resolveIdentities(input);
const truthRows = parseCsv(await readFile(new URL("../data/ground_truth_rows.csv", import.meta.url), "utf8"));
const personByRaw = new Map(truthRows.map(row => [`${row.source}:${row.raw_id}`, row.synthetic_person_id]));
const personForLink = link => personByRaw.get(`${link.source}:${link.rawId}`);

test("each of the 670 rows is linked once or queued in pass 4", () => {
  const links = new Set(result.links.map(link => `${link.source}:${link.rawId}`));
  const queued = new Set(result.reviews.filter(r => r.pass === 4).map(r => `${r.source}:${r.rawId}`));
  assert.equal(links.size, 638);
  assert.equal(links.size, result.links.length);
  assert.equal(queued.size, 32);
  assert.equal(links.size + queued.size, input.length);
  assert.ok([...queued].every(key => !links.has(key)));
});

test("no contact combines two different synthetic people", () => {
  for (const links of Map.groupBy(result.links, link => link.anchor).values()) {
    assert.equal(new Set(links.map(personForLink)).size, 1);
  }
  assert.equal(new Set(result.links.map(personForLink)).size, 259);
});

test("different emails for the same phone and name are linked and flagged", () => {
  const flagged = result.links.filter(link => link.method === "phone_name_flagged");
  assert.equal(flagged.length, 12);
  for (const link of flagged) {
    assert.ok(result.reviews.some(review => review.pass === 3 && review.rawId === link.rawId && review.anchor === link.anchor));
  }
});

test("shared phones and a shared name and city do not combine separate people", () => {
  for (const [first, second] of [["P050", "P051"], ["P024", "P025"]]) {
    const firstContact = result.links.find(link => personForLink(link) === first)?.anchor;
    const secondContact = result.links.find(link => personForLink(link) === second)?.anchor;
    assert.ok(firstContact && secondContact);
    assert.notEqual(firstContact, secondContact);
    for (const person of [first, second]) {
      const row = truthRows.find(row => row.source === "store" && row.synthetic_person_id === person);
      assert.ok(result.reviews.some(review => review.pass === 4 && review.rawId === row.raw_id));
    }
  }
});

test("the demonstration contact links web, event and store evidence", () => {
  const demo = result.links.filter(link => personForLink(link) === "P001");
  assert.equal(new Set(demo.map(link => link.anchor)).size, 1);
  assert.deepEqual(new Set(demo.map(link => link.source)), new Set(["online", "events", "store"]));
  assert.ok(demo.some(link => link.source === "events" && link.method === "email_exact"));
  assert.ok(demo.some(link => link.source === "store" && link.method === "phone_exact"));
});

test("reversing input order produces the same resolution", () => {
  assert.deepEqual(resolveIdentities([...input].reverse()), result);
});
