import assert from "node:assert/strict";
import * as api from "../shared/booking-rules.js";
let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (error) {
    console.error("FAIL:", name, error.message);
    process.exitCode = 1;
  }
}
const week = (rows) =>
  Object.fromEntries(
    Array.from({ length: 7 }, (_, i) => [i + 1, rows.map((r) => [...r])]),
  );
const rules = (changes) => ({
  version: 1,
  timeZone: "UTC",
  durationMinutes: 30,
  stepMinutes: 15,
  leadTimeMinutes: 0,
  horizonDays: 0,
  weekly: week([["09:00", "10:00"]]),
  exceptions: {},
  ...changes,
});
const date = "2026-12-10",
  midnight = Date.parse(date + "T00:00:00Z");
const times = (r, day = date, now = midnight) =>
  api
    .createEngine(r, now)
    .slots(day)
    .map((s) => s.time);
test("end fit / end exclusive", () =>
  assert.deepEqual(times(rules()), ["09:00", "09:15", "09:30"]));
test("step exceeds duration", () =>
  assert.deepEqual(times(rules({ stepMinutes: 45 })), ["09:00"]));
test("adjacent intervals not merged", () =>
  assert.deepEqual(
    times(
      rules({
        durationMinutes: 60,
        weekly: week([
          ["09:00", "09:30"],
          ["09:30", "10:00"],
        ]),
      }),
    ),
    [],
  ));
test("midnight close resolves next date", () => {
  const slots = api
    .createEngine(rules({ weekly: week([["23:30", "24:00"]]) }), midnight)
    .slots(date);
  assert.equal(slots.length, 1);
  assert.equal(
    new Date(slots[0].end).toISOString(),
    "2026-12-11T00:00:00.000Z",
  );
});
test("closed exception replaces open weekly", () =>
  assert.deepEqual(times(rules({ exceptions: { [date]: [] } })), []));
test("exception opens closed weekday", () =>
  assert.deepEqual(
    times(
      rules({ weekly: week([]), exceptions: { [date]: [["11:00", "11:30"]] } }),
    ),
    ["11:00"],
  ));
test("exception replaces, not combines weekly", () =>
  assert.deepEqual(
    times(rules({ exceptions: { [date]: [["11:00", "11:30"]] } })),
    ["11:00"],
  ));
test("fixed date range empty intersection", () =>
  assert.equal(
    api.createEngine(rules({ minDate: "2026-12-11" }), midnight).empty,
    true,
  ));
test("zero horizon today only", () =>
  assert.deepEqual(
    api.createEngine(rules(), midnight).slots("2026-12-11"),
    [],
  ));
test("lead exact boundary allowed", () =>
  assert.equal(
    times(
      rules({ leadTimeMinutes: 30 }),
      date,
      Date.parse(date + "T08:30:00Z"),
    )[0],
    "09:00",
  ));
test("lead millisecond beyond excludes", () =>
  assert.equal(
    times(
      rules({ leadTimeMinutes: 30 }),
      date,
      Date.parse(date + "T08:30:00.001Z"),
    )[0],
    "09:15",
  ));
test("business date differs from UTC visitor", () =>
  assert.equal(
    api.createEngine(
      rules({ timeZone: "Asia/Tokyo" }),
      Date.parse("2026-12-10T23:00:00Z"),
    ).today,
    "2026-12-11",
  ));
test("leap date valid", () => assert.ok(api.parseDate("2028-02-29")));
test("invalid leap date rejected", () =>
  assert.equal(api.parseDate("2027-02-29"), null));
test("small year preserved", () =>
  assert.equal(api.addDays("0001-01-01", 1), "0001-01-02"));
test("year rollover", () =>
  assert.equal(api.addDays("2026-12-31", 1), "2027-01-01"));
for (const [zone, day, minute] of [
  ["Europe/Madrid", "2026-03-29", 150],
  ["Europe/Madrid", "2026-10-25", 150],
  ["America/New_York", "2026-03-08", 150],
  ["America/New_York", "2026-11-01", 90],
])
  test("gap/fold excluded " + zone + day, () =>
    assert.equal(api.resolveCivil(day, minute, zone), null),
  );
test("Madrid normal time resolves", () =>
  assert.equal(
    api.resolveCivil("2026-03-29", 180, "Europe/Madrid"),
    Date.parse("2026-03-29T01:00:00Z"),
  ));
test("NY normal time resolves", () =>
  assert.equal(
    api.resolveCivil("2026-03-08", 180, "America/New_York"),
    Date.parse("2026-03-08T07:00:00Z"),
  ));
test("elapsed mismatch across spring transition", () =>
  assert.deepEqual(
    times(
      rules({
        timeZone: "Europe/Madrid",
        weekly: week([["01:00", "03:00"]]),
        durationMinutes: 120,
      }),
      "2026-03-29",
      Date.parse("2026-03-28T23:00:00Z"),
    ),
    [],
  ));
test("elapsed mismatch across autumn transition", () =>
  assert.deepEqual(
    times(
      rules({
        timeZone: "Europe/Madrid",
        weekly: week([["01:00", "03:00"]]),
        durationMinutes: 120,
      }),
      "2026-10-25",
      Date.parse("2026-10-24T22:00:00Z"),
    ),
    [],
  ));
for (const [name, change] of [
  ["unknown key", { extra: 1 }],
  ["wrong type", { durationMinutes: "30" }],
  [
    "overlap",
    {
      weekly: week([
        ["09:00", "11:00"],
        ["10:00", "12:00"],
      ]),
    },
  ],
  ["overnight", { weekly: week([["22:00", "02:00"]]) }],
  [
    "missing weekday",
    { weekly: { 12: [], 3: [], 4: [], 5: [], 6: [], 7: [] } },
  ],
  ["invalid zone", { timeZone: "No/Such_Zone" }],
  ["offset zone", { timeZone: "+02:00" }],
  ["invalid exceptiondate", { exceptions: { "2027-02-29": [] } }],
  ["reversed bounds", { minDate: "2026-12-12", maxDate: "2026-12-10" }],
  ["too many intervals", { weekly: week(Array(9).fill(["09:00", "10:00"])) }],
  [
    "too many exceptions",
    {
      exceptions: Object.fromEntries(
        Array.from({ length: 101 }, (_, i) => [
          api.addDays("2026-01-01", i),
          [],
        ]),
      ),
    },
  ],
  ["oversized JSON", { extra: "x".repeat(17000) }],
])
  test("reject " + name, () =>
    assert.throws(() => api.validateRules(rules(change))),
  );
test("minute precision maximum is finite, not truncated", () =>
  assert.equal(
    times(
      rules({
        weekly: week([["00:00", "24:00"]]),
        durationMinutes: 1,
        stepMinutes: 1,
      }),
    ).length,
    1440,
  ));
console.log(
  JSON.stringify({
    passed,
    failed: process.exitCode ? true : false,
    node: process.version,
  }),
);
