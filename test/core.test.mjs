import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { init } from "../core/src/index.js";
import { civil, iso, parse, bounds, inBounds } from "../shared/dates.js";
const dom = (body) =>
  new JSDOM('<!doctype html><html lang="en"><body>' + body + "</body></html>", {
    url: "https://example.test/",
  });
test("civil years, leap dates and tomorrow overflow stay within native bounds", () => {
  assert.equal(iso(parse("0001-01-01")), "0001-01-01");
  assert.equal(parse("1900-02-29"), null);
  assert.equal(iso(parse("2000-02-29")), "2000-02-29");
  assert.equal(
    bounds("2020-01-01", "", "tomorrow", civil(2026, 11, 31)).min,
    "2027-01-01",
  );
  assert.equal(
    inBounds("9999-12-31", bounds("", "", "tomorrow", civil(9999, 11, 31))),
    false,
  );
});
test("ownership is idempotent, disjoint, rejects overlap and disposes generated DOM only", () => {
  const window = dom(
      '<form id="a"><input id="d" type="date" name="day" min="2000-01-01" data-gf-calendar="true"></form><form id="b"></form>',
    ).window,
    doc = window.document;
  const root = doc.getElementById("a"),
    input = doc.getElementById("d");
  const first = init(root);
  assert.equal(init(root), first);
  assert.throws(() => init(doc), /overlap/);
  assert.equal(doc.querySelectorAll(".gf-calendar").length, 1);
  const second = init(doc.getElementById("b"));
  second.dispose();
  input.value = "2026-12-02";
  first.refresh();
  first.dispose();
  first.dispose();
  first.refresh();
  assert.equal(input.value, "2026-12-02");
  assert.equal(input.min, "2000-01-01");
  assert.equal(doc.querySelector(".gf-calendar"), null);
  const again = init(doc);
  again.dispose();
  window.close();
});
test("root input selection emits one pair, refresh reads authored bounds and leaves off-step values", () => {
  const window = dom(
      '<input id="d" type="date" data-gf-calendar="true" value="2026-12-02" min="2026-12-01" step="2">',
    ).window,
    doc = window.document,
    input = doc.querySelector("input");
  const controller = init(input);
  assert.equal(input.value, "2026-12-02");
  const events = [];
  for (const type of ["input", "change"])
    input.addEventListener(type, () => events.push(type));
  doc.querySelector('[data-gf-date="2026-12-03"]').click();
  assert.deepEqual(events, ["input", "change"]);
  doc.querySelector('[data-gf-date="2026-12-03"]').click();
  assert.equal(events.length, 2);
  input.min = "2026-12-05";
  controller.refresh();
  assert.equal(input.value, "");
  assert.equal(events.length, 4);
  controller.dispose();
  assert.equal(input.min, "2026-12-05");
  window.close();
});
test("refresh discovers/removes controls, reset updates without duplicate events", async () => {
  const window = dom(
      '<form><input type="date" data-gf-calendar="true" value="2026-12-02"></form>',
    ).window,
    doc = window.document,
    form = doc.querySelector("form"),
    input = doc.querySelector("input");
  const controller = init(form);
  input.value = "2026-12-04";
  controller.refresh();
  let count = 0;
  input.addEventListener("change", () => count++);
  form.reset();
  await new Promise((r) => window.setTimeout(r, 5));
  assert.equal(input.value, "2026-12-02");
  assert.equal(count, 0);
  assert.equal(
    doc.querySelector("[aria-pressed=true]")?.getAttribute("data-gf-date"),
    "2026-12-02",
  );
  input.removeAttribute("data-gf-calendar");
  controller.refresh();
  assert.equal(doc.querySelector(".gf-calendar"), null);
  controller.dispose();
  window.close();
});
test("disabled fieldset first legend remains native; readonly values never clear", () => {
  const window = dom(
      '<fieldset disabled><legend><input id="a" type="date" data-gf-calendar="true" min="2027-01-01" value="2026-12-02"></legend><input id="b" type="date" data-gf-calendar="true" min="2027-01-01" value="2026-12-02"></fieldset><input id="c" type="date" readonly data-gf-date-policy="tomorrow" value="2000-01-01">',
    ).window,
    doc = window.document;
  const controller = init(doc);
  assert.equal(doc.getElementById("a").value, "");
  assert.equal(doc.getElementById("b").value, "2026-12-02");
  assert.equal(doc.getElementById("c").value, "2000-01-01");
  controller.dispose();
  window.close();
});
test("native invalid typing keeps its event sequence and Enter honors the focused submitter", () => {
  const window = dom(
      '<form><input id="d" type="date" min="2026-01-01" data-gf-calendar="true" required><button type="submit">Normal</button><input id="skip" type="submit" formnovalidate></form>',
    ).window,
    doc = window.document,
    input = doc.getElementById("d");
  const controller = init(doc);
  let count = 0;
  input.addEventListener("change", () => count++);
  input.value = "2025-12-31";
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
  input.dispatchEvent(new window.Event("change", { bubbles: true }));
  assert.equal(input.value, "2025-12-31");
  assert.equal(count, 1);
  const key = new window.KeyboardEvent("keydown", {
    key: "Enter",
    bubbles: true,
    cancelable: true,
  });
  doc.getElementById("skip").dispatchEvent(key);
  assert.equal(key.defaultPrevented, false);
  controller.dispose();
  window.close();
});
