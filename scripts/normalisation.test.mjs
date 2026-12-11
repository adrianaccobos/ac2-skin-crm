import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeEmail, normalizePhone, normalizeName, normalizeCity,
  normalizeDate, normalizeAmount, normalizeOptIn, normalizeIdentity,
} from "../lib/normalisation.ts";

const cases = {
  normalizeEmail: [normalizeEmail, [
    ["  DEMO@EXAMPLE.INVALID ", "demo@example.invalid"],
    ["A.Dri+shop@example.invalid", "a.dri+shop@example.invalid"],
    ["a..b@example.invalid", null], ["broken@example", null], ["", null],
  ]],
  normalizePhone: [normalizePhone, [
    ["(+34) 612-345-678", "+34612345678"],
    ["+34 (612) 345 678", "+34612345678"], ["612 345 678", "+34612345678"],
    ["0034 612 345 678", "+34612345678"], ["0044 7700 900123", "+447700900123"],
    ["07700-900123", "+447700900123"], ["12AB", null], ["612345678 ext 4", null],
  ]],
  normalizeName: [normalizeName, [
    ["  MARÍA  LÓPEZ ", "maria lopez"], ["Ana-María O’Connor", "ana-maria o'connor"],
    ["+44 7700 900123", null], ["  ", null],
  ]],
  normalizeCity: [normalizeCity, [
    ["  Alcalá   de Henares ", "alcala de henares"], ["Las Rozas", "las rozas"],
    ["Madrid 28001", null], [null, null],
  ]],
  normalizeDate: [normalizeDate, [
    ["02/12/2026", { iso: "2026-12-02T00:00:00.000Z", precision: "day" }],
    ["2024-02-29", { iso: "2024-02-29T00:00:00.000Z", precision: "day" }],
    ["2026-12-11T16:00:00Z", { iso: "2026-12-11T16:00:00.000Z", precision: "second" }],
    ["31/04/2026", null], ["2026-02-29", null], ["2026-10-12T24:00:00Z", null], ["", null],
  ]],
  normalizeAmount: [normalizeAmount, [
    ["24,00 €", 2400], ["32.50", 3250], ["18", 1800],
    ["1.234,00 €", null], ["-32.00", null], ["", null],
  ]],
  normalizeOptIn: [normalizeOptIn, [
    [" YES ", true], ["No", false], ["", null], ["maybe", null],
  ]],
};

for (const [name, [normalize, examples]] of Object.entries(cases)) {
  for (const [input, expected] of examples) {
    test(`${name} handles ${JSON.stringify(input)}`, () => {
      assert.deepEqual(normalize(input), expected);
    });
  }
}

test("recover a misplaced number while preserving the original row", () => {
  const raw = Object.freeze({ full_name: "07700 900123", city: "Madrid", phone: "" });
  assert.deepEqual(normalizeIdentity(raw), {
    name: null, city: "madrid", email: null, phone: "+447700900123", phoneRecoveredFromName: true,
  });
  assert.equal(raw.full_name, "07700 900123");
});

test("use the dedicated phone when both fields hold different numbers", () => {
  const result = normalizeIdentity({ full_name: "07700 900123", city: "Madrid", phone: "07700 900456" });
  assert.equal(result.phone, "+447700900456");
  assert.equal(result.phoneRecoveredFromName, false);
});

test("a missing number and an ordinary name stay separate", () => {
  const result = normalizeIdentity({ full_name: "Ángela Ríos", city: "Madrid", phone: "" });
  assert.equal(result.name, "angela rios");
  assert.equal(result.phone, null);
});
