import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { readFile } from "node:fs/promises";
import { init, parseRules } from "../dist/index.js";
import { initBooking } from "../shared/booking-dom.js";
import { createBookingModel, bookingFacts } from "../shared/booking-model.js";
const now = Date.parse("2026-12-10T00:00:00Z");
const rules = (overrides = {}) => ({
  version: 1,
  timeZone: "UTC",
  durationMinutes: 30,
  stepMinutes: 30,
  leadTimeMinutes: 0,
  horizonDays: 3,
  weekly: Object.fromEntries(
    [1, 2, 3, 4, 5, 6, 7].map((day) => [day, [["09:00", "11:00"]]]),
  ),
  exceptions: {},
  ...overrides,
});
function fixture(extra = "", r = rules()) {
  const dom = new JSDOM(
    `<form action="/s/test"><fieldset id="meeting" data-gf-booking="true" data-gf-booking-rules='${JSON.stringify(r)}'><legend>Request appointment</legend><label for="d">Date</label><input id="d" type="date" name="meeting_date" data-gf-booking-date="true" ${extra}><label for="t">Time</label><input id="t" type="time" name="meeting_time" data-gf-booking-time="true" ${extra}><input type="hidden" name="meeting_timezone" value="UTC" data-gf-booking-timezone="true"><p>The business confirms requests.</p></fieldset><button>Send</button></form>`,
    {
      url: "https://example.test",
      runScripts: "outside-only",
      pretendToBeVisual: true,
    },
  );
  return dom;
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
function fixed(t) {
  t.mock.timers.enable({ apis: ["Date"], now });
}
test("parseRules uses finite exact rules and clones input without execution", () => {
  const original = rules(),
    result = parseRules(original);
  assert.deepEqual(result, original);
  assert.notEqual(result, original);
  assert.throws(() => parseRules(" ".repeat(16385)));
  assert.throws(() => parseRules({ ...original, unknown: true }));
  assert.throws(() => parseRules({ ...original, extra: () => 1 }));
  assert.throws(() => parseRules({ ...original, timeZone: "not-a-zone" }));
  assert.throws(() =>
    parseRules({ ...original, weekly: { ...original.weekly, 8: [] } }),
  );
  assert.throws(() =>
    parseRules({ ...original, exceptions: { "2026-02-30": [] } }),
  );
  assert.throws(() =>
    parseRules({
      ...original,
      weekly: {
        ...original.weekly,
        1: [
          ["09:00", "11:00"],
          ["10:00", "12:00"],
        ],
      },
    }),
  );
});
test("booking is scoped, keyboard operable and posts exactly three native values", async (t) => {
  fixed(t);
  const dom = fixture("required"),
    doc = dom.window.document,
    handle = init(doc);
  try {
    assert.equal(init(doc), handle);
    const field = doc.querySelector("fieldset");
    assert.equal(
      field.querySelectorAll('[role=grid] [tabindex="0"]').length,
      1,
    );
    field.querySelector('[data-gf-booking-day="2026-12-10"]').click();
    field.querySelector('[data-gf-booking-slot="09:00"]').click();
    assert.deepEqual(
      [...new dom.window.FormData(doc.querySelector("form"))],
      [
        ["meeting_date", "2026-12-10"],
        ["meeting_time", "09:00"],
        ["meeting_timezone", "UTC"],
      ],
    );
    assert.equal(doc.querySelector("form").checkValidity(), true);
    const slot = field.querySelector('[data-gf-booking-slot="09:00"]');
    slot.focus();
    slot.dispatchEvent(
      new dom.window.KeyboardEvent("keydown", {
        key: "ArrowRight",
        bubbles: true,
        cancelable: true,
      }),
    );
    assert.equal(doc.querySelector("#t").value, "09:30");
    assert.equal(
      doc.activeElement.getAttribute("data-gf-booking-slot"),
      "09:30",
    );
    field.querySelector('[data-gf-booking-day="2026-12-11"]').click();
    assert.equal(doc.querySelector("#t").value, "");
    const event = new dom.window.Event("submit", {
      bubbles: true,
      cancelable: true,
    });
    doc.querySelector("form").dispatchEvent(event);
    assert.equal(
      event.defaultPrevented,
      false,
      "Booking never intercepts submit",
    );
    handle.dispose();
    assert.equal(field.querySelector(".gf-booking-ui"), null);
    assert.equal(field.hasAttribute("data-gf-booking-enhanced"), false);
  } finally {
    handle.dispose();
    dom.window.close();
  }
});
test("manual invalid values remain correctable, optional partial invalid, disabled and readonly preserve", async (t) => {
  fixed(t);
  const dom = fixture(),
    doc = dom.window.document,
    handle = init(doc);
  try {
    const date = doc.querySelector("#d"),
      time = doc.querySelector("#t"),
      field = doc.querySelector("fieldset");
    assert.equal(doc.querySelector("form").checkValidity(), true);
    date.value = "2026-12-10";
    date.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    time.value = "08:00";
    time.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    assert.equal(time.value, "08:00");
    assert.equal(time.validity.customError, true);
    date.readOnly = time.readOnly = true;
    handle.refresh();
    assert.equal(time.value, "08:00");
    assert.equal(time.willValidate, false);
    assert.equal(time.getAttribute("aria-invalid"), "true");
    field.disabled = true;
    handle.refresh();
    assert.deepEqual(
      [...new dom.window.FormData(doc.querySelector("form"))],
      [],
    );
    assert.equal(time.value, "08:00");
    assert.equal(field.querySelector("[data-gf-booking-day]").disabled, true);
    field.disabled = false;
    date.readOnly = time.readOnly = false;
    handle.refresh();
    date.value = "";
    date.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    assert.equal(time.value, "");
    assert.equal(doc.querySelector("form").checkValidity(), true);
  } finally {
    handle.dispose();
    dom.window.close();
  }
});
test("rules update invalidates an accepted slot once; cancelled reset and disposal preserve native ownership", async (t) => {
  fixed(t);
  const dom = fixture(),
    doc = dom.window.document,
    field = doc.querySelector("fieldset"),
    handle = init(doc);
  try {
    const date = doc.querySelector("#d"),
      time = doc.querySelector("#t");
    date.defaultValue = "2026-12-10";
    time.defaultValue = "09:30";
    date.value = "2026-12-10";
    time.value = "09:00";
    handle.refresh();
    let changes = 0;
    field.addEventListener("gf-booking-change", (event) => {
      if (event.detail.reason === "constraint") changes++;
    });
    field.setAttribute(
      "data-gf-booking-rules",
      JSON.stringify(
        rules({ exceptions: { "2026-12-10": [["10:00", "11:00"]] } }),
      ),
    );
    await tick();
    assert.equal(date.value, "2026-12-10");
    assert.equal(time.value, "");
    assert.equal(changes, 1);
    handle.refresh();
    assert.equal(changes, 1);
    const form = doc.querySelector("form"),
      cancel = (event) => event.preventDefault();
    form.addEventListener("reset", cancel);
    form.reset();
    await tick();
    assert.equal(time.value, "");
    form.removeEventListener("reset", cancel);
    form.reset();
    await tick();
    assert.equal(time.value, "09:30");
    assert.equal(time.validity.customError, true);
    field.setAttribute("data-gf-booking-rules", "null");
    await tick();
    assert.match(field.textContent, /needs to be corrected/);
    assert.equal(date.validity.customError, true);
  } finally {
    handle.dispose();
    dom.window.close();
  }
});
test("separate standalone bundle refuses mixed Core ownership without unmounting first owner", async (t) => {
  fixed(t);
  const dom = fixture(),
    doc = dom.window.document;
  const source = await readFile(
    new URL("../dist/booking-auto.js", import.meta.url),
    "utf8",
  );
  dom.window.eval(source);
  doc.dispatchEvent(new dom.window.Event("DOMContentLoaded"));
  const first = dom.window.GlueFormsBooking.controller;
  try {
    assert.throws(() => init(doc), /mix Core and standalone/);
    assert.ok(doc.querySelector(".gf-booking-ui"));
    first.refresh();
    assert.equal(doc.querySelectorAll(".gf-booking-ui").length, 1);
    assert.equal(dom.window.GlueFormsBooking.init(doc), first);
  } finally {
    first.dispose();
    dom.window.close();
  }
});
test("controlled constraints propose once and retain parent value; DST and zone changes never reinterpret", () => {
  let config = {
      rules: rules(),
      value: { date: "2026-12-10", time: "09:00" },
      lang: "en",
    },
    clock = now,
    snapshot,
    proposals = [];
  const model = createBookingModel({
    read: () => config,
    commit: (value, reason) => proposals.push({ value, reason }),
    notify: (value) => (snapshot = value),
    now: () => clock,
  });
  model.refresh();
  clock = Date.parse("2026-12-10T09:01Z");
  model.refresh();
  model.refresh();
  assert.equal(proposals.length, 1);
  assert.equal(snapshot.value.time, "09:00");
  assert.ok(snapshot.timeError);
  config = { ...config, rules: rules({ timeZone: "Europe/Madrid" }) };
  model.refresh();
  assert.equal(proposals.length, 2);
  assert.equal(snapshot.selectionZone, "UTC");
  assert.ok(snapshot.dateError);
  model.dispose();
});

test("disabled constraint changes defer invalidation until the field becomes editable", () => {
  let config = { rules: rules(), value: { date: "2026-12-10", time: "09:00" } },
    snapshot;
  const proposals = [];
  const model = createBookingModel({
    read: () => config,
    commit: (value, reason) => {
      proposals.push(reason);
      config = { ...config, value };
    },
    notify: (value) => (snapshot = value),
    now: () => now,
  });
  model.refresh();
  config = {
    ...config,
    disabled: true,
    rules: rules({ exceptions: { "2026-12-10": [] } }),
  };
  model.refresh();
  assert.equal(config.value.time, "09:00");
  assert.equal(proposals.length, 0);
  config = { ...config, disabled: false };
  model.refresh();
  assert.equal(config.value.time, "");
  assert.equal(config.value.date, "");
  assert.deepEqual(proposals, ["constraint"]);
  model.dispose();
});

test("manual date changes and native reset show the selected month without hijacking input focus", async (t) => {
  fixed(t);
  const dom = fixture("", rules({ horizonDays: 60 })),
    doc = dom.window.document,
    date = doc.querySelector("#d"),
    time = doc.querySelector("#t");
  date.defaultValue = "2026-12-10";
  time.defaultValue = "09:00";
  const handle = init(doc);
  try {
    date.focus();
    date.value = "2027-01-12";
    date.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    assert.match(doc.querySelector(".gf-booking-nav").textContent, /January/);
    assert.match(
      doc.querySelector(".gf-booking-summary").textContent,
      /2027-01-12/,
    );
    assert.equal(doc.activeElement, date);
    doc.querySelector("form").reset();
    await tick();
    assert.match(doc.querySelector(".gf-booking-nav").textContent, /December/);
    assert.equal(date.value, "2026-12-10");
  } finally {
    handle.dispose();
    dom.window.close();
  }
});

function wrapNative(field) {
  const wrapper = field.ownerDocument.createElement("div");
  wrapper.className = "gf-booking-manual";
  for (const node of [...field.querySelectorAll("label,input")])
    wrapper.append(node);
  field.append(wrapper);
  return wrapper;
}
test("enhancement hides native fallback, validates through visible UI and restores fallback on disposal", async (t) => {
  fixed(t);
  const dom = fixture("required"),
    doc = dom.window.document,
    field = doc.querySelector("fieldset"),
    form = doc.querySelector("form"),
    wrapper = wrapNative(field),
    handle = init(doc);
  try {
    assert.equal(wrapper.hidden, true);
    assert.equal(field.querySelector("details,summary"), null);
    assert.equal(
      field.querySelector(".gf-booking-error"),
      null,
      "pristine required selection is neutral",
    );
    assert.equal(form.reportValidity(), false);
    await tick();
    assert.ok(doc.activeElement.matches("[data-gf-booking-day]"));
    const error = field.querySelector(".gf-booking-error");
    assert.ok(error.textContent);
    assert.equal(
      field.querySelector("[role=grid]").getAttribute("aria-describedby"),
      error.id,
    );
    field.querySelector('[data-gf-booking-day="2026-12-10"]').click();
    assert.equal(
      field.querySelector(".gf-booking-error"),
      null,
      "date-only selection is neutral until validation",
    );
    assert.equal(form.reportValidity(), false);
    await tick();
    assert.ok(doc.activeElement.matches("[data-gf-booking-slot]"));
    field.querySelector('[data-gf-booking-slot="09:00"]').click();
    assert.equal(form.reportValidity(), true);
    assert.deepEqual(
      [...new dom.window.FormData(form)],
      [
        ["meeting_date", "2026-12-10"],
        ["meeting_time", "09:00"],
        ["meeting_timezone", "UTC"],
      ],
    );
    assert.equal(doc.querySelector("#d").type, "date");
    handle.dispose();
    assert.equal(wrapper.hidden, false);
  } finally {
    handle.dispose();
    dom.window.close();
  }
});
test("validation focuses only the first invalid field, including across booking widgets", async (t) => {
  fixed(t);
  const dom = fixture("required"),
    doc = dom.window.document,
    field = doc.querySelector("fieldset"),
    form = doc.querySelector("form");
  wrapNative(field);
  const second = field.cloneNode(true);
  second.id = "other";
  for (const node of second.querySelectorAll("[id]"))
    node.id = "other-" + node.id;
  for (const node of second.querySelectorAll("[name]"))
    node.name = "other_" + node.name;
  form.append(second);
  const earlier = doc.createElement("input");
  earlier.required = true;
  form.prepend(earlier);
  const handle = init(doc);
  try {
    const button = doc.createElement("button");
    button.type = "button";
    doc.body.append(button);
    button.focus();
    assert.equal(form.reportValidity(), false);
    await tick();
    assert.equal(
      doc.activeElement,
      button,
      "booking does not steal focus from an earlier invalid field",
    );
    earlier.value = "ready";
    assert.equal(form.reportValidity(), false);
    await tick();
    assert.ok(field.contains(doc.activeElement));
    assert.ok(doc.activeElement.matches("[data-gf-booking-day]"));
    field.querySelector('[data-gf-booking-day="2026-12-10"]').click();
    field.querySelector('[data-gf-booking-slot="09:00"]').click();
    assert.equal(form.reportValidity(), false);
    await tick();
    assert.ok(second.contains(doc.activeElement));
  } finally {
    handle.dispose();
    dom.window.close();
  }
});
test("invalid configuration focuses its visible error and native validation remains opt-out at submission", async (t) => {
  fixed(t);
  const dom = fixture("required", null),
    doc = dom.window.document,
    form = doc.querySelector("form"),
    field = doc.querySelector("fieldset");
  wrapNative(field);
  const handle = init(doc);
  try {
    assert.ok(field.querySelector(".gf-booking-error"));
    assert.equal(form.reportValidity(), false);
    await tick();
    assert.ok(doc.activeElement.matches("[data-gf-booking-error]"));
    let submissions = 0;
    form.addEventListener("submit", (event) => {
      submissions++;
      event.preventDefault();
    });
    const submitter = form.querySelector('button:not([type="button"])');
    form.requestSubmit(submitter);
    assert.equal(submissions, 0);
    form.noValidate = true;
    form.requestSubmit(submitter);
    assert.equal(submissions, 1);
    form.noValidate = false;
    submitter.formNoValidate = true;
    // jsdom 31 requestSubmit ignores submitter.formNoValidate; native browser QA covers its bypass.
    assert.equal(submitter.formNoValidate, true);
    assert.equal(submitter.hasAttribute("formnovalidate"), true);
    assert.equal(form.reportValidity(), false);
    await tick();
  } finally {
    handle.dispose();
    dom.window.close();
  }
});

test("pointer focus keeps day and slot click targets connected until activation", (t) => {
  fixed(t);
  const dom = fixture(),
    doc = dom.window.document,
    handle = init(doc);
  try {
    const day = doc.querySelector('[data-gf-booking-day="2026-12-10"]');
    day.dispatchEvent(
      new dom.window.MouseEvent("mousedown", { bubbles: true }),
    );
    day.focus();
    assert.equal(day.isConnected, true);
    day.dispatchEvent(new dom.window.MouseEvent("mouseup", { bubbles: true }));
    day.click();
    assert.equal(doc.querySelector("#d").value, "2026-12-10");
    const slot = doc.querySelector('[data-gf-booking-slot="09:30"]');
    slot.dispatchEvent(
      new dom.window.MouseEvent("mousedown", { bubbles: true }),
    );
    slot.focus();
    assert.equal(slot.isConnected, true);
    slot.dispatchEvent(new dom.window.MouseEvent("mouseup", { bubbles: true }));
    slot.click();
    assert.equal(doc.querySelector("#t").value, "09:30");
  } finally {
    handle.dispose();
    dom.window.close();
  }
});

test("navigation keeps focus on its replacement and clearing returns focus to the calendar", (t) => {
  fixed(t);
  const dom = fixture("", rules({ horizonDays: 90 })),
    doc = dom.window.document,
    handle = init(doc);
  try {
    const next = doc.querySelector('[data-gf-booking-action="next"]');
    next.focus();
    next.click();
    assert.equal(
      doc.activeElement.getAttribute("data-gf-booking-action"),
      "next",
    );
    const day = doc.querySelector('[data-gf-booking-day="2027-01-12"]');
    day.click();
    const clear = doc.querySelector('[data-gf-booking-action="clear"]');
    clear.focus();
    clear.click();
    assert.equal(doc.activeElement.hasAttribute("data-gf-booking-day"), true);
    assert.equal(doc.querySelector("#d").value, "");
  } finally {
    handle.dispose();
    dom.window.close();
  }
});

test("invalid focus runs after native validation focus and disposal cancels pending focus", async (t) => {
  fixed(t);
  const dom = fixture("required"),
    doc = dom.window.document,
    form = doc.querySelector("form"),
    field = doc.querySelector("fieldset");
  wrapNative(field);
  const later = doc.createElement("input");
  later.required = true;
  form.append(later);
  const handle = init(doc);
  try {
    assert.equal(form.reportValidity(), false);
    await Promise.resolve();
    later.focus(); // Native validation can focus another invalid control after the invalid-event microtask checkpoint.
    await tick();
    assert.ok(doc.activeElement.matches("[data-gf-booking-day]"));
    assert.equal(form.reportValidity(), false);
    handle.dispose();
    later.focus();
    await tick();
    assert.equal(doc.activeElement, later);
  } finally {
    handle.dispose();
    dom.window.close();
  }
});
