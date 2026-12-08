import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { init } from "../core/src/index.js";
import { CAPTCHA_ASSET } from "../shared/captcha.js";
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
function fixture(html) {
  return new JSDOM(
    '<!doctype html><html><head><script nonce="test-nonce"></script></head><body>' +
      html +
      "</body></html>",
    { url: "https://example.test/page/" },
  );
}
function define(window) {
  class Widget extends window.HTMLElement {
    state = "unverified";
    resets = 0;
    configure(options) {
      this.configuration = { ...this.configuration, ...options };
    }
    getState() {
      return this.state;
    }
    reset() {
      this.state = "unverified";
      this.resets++;
      for (const input of this.querySelectorAll("input")) input.value = "";
    }
  }
  window.customElements.define("altcha-widget", Widget);
}
function submit(window, form) {
  const event = new window.Event("submit", { bubbles: true, cancelable: true });
  form.dispatchEvent(event);
  return event;
}

test("loads one pinned asset only for valid widgets, configures before upgrade and guards submission", async () => {
  const dom = fixture(
    '<form action="/s/one/?q=1#x"><input name="getAttribute"><altcha-widget></altcha-widget></form><form action="/s/two"><altcha-widget language="es"></altcha-widget></form>',
  );
  const { window } = dom,
    doc = window.document,
    handle = init(doc);
  try {
    const widgets = [...doc.querySelectorAll("altcha-widget")],
      script = doc.querySelector("script[src]");
    assert.equal(doc.querySelectorAll("script[src]").length, 1);
    assert.equal(script.src, CAPTCHA_ASSET.url);
    assert.equal(script.integrity, CAPTCHA_ASSET.integrity);
    assert.equal(script.crossOrigin, "anonymous");
    assert.equal(script.nonce, "test-nonce");
    assert.equal(
      widgets[0].getAttribute("challenge"),
      "https://example.test/s/one/challenge",
    );
    assert.equal(widgets[0].getAttribute("language"), "en");
    assert.equal(widgets[1].getAttribute("language"), "es");
    assert.equal(
      submit(window, doc.querySelector("form")).defaultPrevented,
      true,
    );
    define(window);
    script.dispatchEvent(new window.Event("load"));
    await tick();
    assert.equal(
      widgets[0].configuration.challenge,
      "https://example.test/s/one/challenge",
    );
    assert.equal(
      submit(window, doc.querySelector("form")).defaultPrevented,
      true,
    );
    widgets[0].state = "verified";
    assert.equal(
      submit(window, doc.querySelector("form")).defaultPrevented,
      false,
    );
    handle.dispose();
    await tick();
    assert.equal(doc.querySelectorAll(".gf-captcha-status").length, 0);
    assert.equal(widgets[0].hasAttribute("challenge"), false);
    assert.equal(widgets[0].hasAttribute("language"), false);
    assert.equal(widgets[1].getAttribute("language"), "es");
    assert.equal(doc.querySelectorAll("script[src]").length, 0);
  } finally {
    handle.dispose();
    dom.window.close();
  }
});
test("placeholder, missing, query-only, credentials and non-HTTP actions never load", () => {
  for (const action of [
    null,
    "",
    "YOUR_FORM_URL",
    "/YOUR_FORM_URL",
    "?foo=1",
    "#form",
    "javascript:alert(1)",
    "https://user:pass@example.test/s/x",
  ]) {
    const dom = fixture("<form><altcha-widget></altcha-widget></form>");
    const form = dom.window.document.querySelector("form");
    if (action !== null) form.setAttribute("action", action);
    const handle = init(dom.window.document);
    assert.equal(
      dom.window.document.querySelectorAll("script[src]").length,
      0,
      action,
    );
    assert.equal(
      form.querySelector("altcha-widget").hasAttribute("challenge"),
      false,
    );
    assert.equal(submit(dom.window, form).defaultPrevented, true);
    assert.match(form.textContent, /valid form action/);
    handle.dispose();
    dom.window.close();
  }
});
test("explicit override wins, action changes reset derived verification and language does not", async () => {
  const dom = fixture(
    '<form action="/s/one"><altcha-widget></altcha-widget><altcha-widget challenge="/custom?token=test" language="fr"></altcha-widget></form>',
  );
  define(dom.window);
  const doc = dom.window.document,
    handle = init(doc);
  await tick();
  try {
    const [derived, explicit] = doc.querySelectorAll("altcha-widget");
    assert.equal(doc.querySelectorAll("script[src]").length, 0);
    assert.equal(explicit.getAttribute("challenge"), "/custom?token=test");
    derived.state = "verified";
    const resets = derived.resets;
    derived.setAttribute("language", "de");
    await tick();
    assert.equal(derived.resets, resets);
    assert.equal(derived.state, "verified");
    doc.querySelector("form").setAttribute("action", "../s/two///?other=1#f");
    await tick();
    assert.equal(
      derived.getAttribute("challenge"),
      "https://example.test/s/two/challenge",
    );
    assert.equal(derived.state, "unverified");
    assert.ok(derived.resets > resets);
    assert.equal(explicit.getAttribute("challenge"), "/custom?token=test");
    explicit.setAttribute("challenge", "https://verify.example.test/proof?k=2");
    await tick();
    assert.equal(
      explicit.configuration.challenge,
      "https://verify.example.test/proof?k=2",
    );
    handle.dispose();
    assert.equal(
      explicit.getAttribute("challenge"),
      "https://verify.example.test/proof?k=2",
    );
  } finally {
    handle.dispose();
    dom.window.close();
  }
});
test("network failure only retries on explicit refresh, not focus or mutation", async () => {
  const dom = fixture(
    '<form action="/s/one"><altcha-widget></altcha-widget></form>',
  );
  const doc = dom.window.document,
    handle = init(doc);
  try {
    const first = doc.querySelector("script[src]");
    first.dispatchEvent(new dom.window.Event("error"));
    await tick();
    assert.match(
      doc.querySelector(".gf-captcha-status").textContent,
      /could not load/,
    );
    dom.window.dispatchEvent(new dom.window.Event("focus"));
    doc.querySelector("altcha-widget").setAttribute("language", "es");
    await tick();
    assert.equal(doc.querySelector("script[src]"), null);
    handle.refresh();
    const second = doc.querySelector("script[src]");
    assert.ok(second);
    assert.notEqual(first, second);
    second.dispatchEvent(new dom.window.Event("error"));
    await tick();
    doc.querySelector(".gf-captcha-status button").click();
    assert.ok(doc.querySelector("script[src]"));
  } finally {
    handle.dispose();
    await tick();
    dom.window.close();
  }
});
test("one explicit Retry recovers every widget sharing the failed asset", async () => {
  const dom = fixture(
    '<form action="/s/a"><altcha-widget></altcha-widget></form><form action="/s/b"><altcha-widget></altcha-widget></form>',
  );
  const doc = dom.window.document,
    handle = init(doc);
  try {
    doc
      .querySelector("script[src]")
      .dispatchEvent(new dom.window.Event("error"));
    await tick();
    assert.equal(doc.querySelectorAll("altcha-widget[inert]").length, 2);
    doc.querySelector(".gf-captcha-status button").click();
    assert.equal(doc.querySelectorAll("script[src]").length, 1);
    define(dom.window);
    doc
      .querySelector("script[src]")
      .dispatchEvent(new dom.window.Event("load"));
    await tick();
    assert.equal(doc.querySelectorAll("altcha-widget[inert]").length, 0);
    for (const widget of doc.querySelectorAll("altcha-widget"))
      widget.state = "verified";
    for (const form of doc.querySelectorAll("form"))
      assert.equal(submit(dom.window, form).defaultPrevented, false);
    for (const feedback of doc.querySelectorAll(".gf-captcha-status"))
      assert.equal(feedback.hidden, true);
  } finally {
    handle.dispose();
    dom.window.close();
  }
});
test("timeout blocks, disposal cancels waiting and late registration cannot resurrect feedback", async () => {
  const dom = fixture(
    '<form action="/s/one"><altcha-widget></altcha-widget></form>',
  );
  const real = dom.window.setTimeout.bind(dom.window);
  dom.window.setTimeout = (callback, delay) =>
    real(callback, delay === 10000 ? 2 : delay);
  const doc = dom.window.document,
    handle = init(doc);
  await new Promise((r) => setTimeout(r, 15));
  assert.match(
    doc.querySelector(".gf-captcha-status").textContent,
    /could not load/,
  );
  assert.equal(
    submit(dom.window, doc.querySelector("form")).defaultPrevented,
    true,
  );
  handle.dispose();
  await tick();
  define(dom.window);
  await tick();
  assert.equal(doc.querySelector(".gf-captcha-status"), null);
  assert.equal(doc.querySelector("script[src]"), null);
  dom.window.close();
});
test("late widget readiness after timeout requires explicit retry", async () => {
  const dom = fixture(
    '<form action="/s/one"><altcha-widget></altcha-widget></form>',
  );
  const real = dom.window.setTimeout.bind(dom.window);
  dom.window.setTimeout = (callback, delay) =>
    real(callback, delay === 10000 ? 2 : delay);
  const doc = dom.window.document,
    handle = init(doc);
  try {
    await new Promise((resolve) => setTimeout(resolve, 15));
    define(dom.window);
    doc
      .querySelector("altcha-widget")
      .dispatchEvent(new dom.window.Event("load"));
    await tick();
    assert.match(
      doc.querySelector(".gf-captcha-status").textContent,
      /could not load/,
    );
    assert.equal(
      doc.querySelector("altcha-widget").hasAttribute("inert"),
      true,
    );
    handle.refresh();
    await tick();
    assert.equal(doc.querySelector(".gf-captcha-status").hidden, true);
    assert.equal(
      doc.querySelector("altcha-widget").hasAttribute("inert"),
      false,
    );
  } finally {
    handle.dispose();
    dom.window.close();
  }
});
test("refresh discovers dynamic widgets and removal disposes only its owned state", async () => {
  const dom = fixture('<form action="/s/one"></form>');
  define(dom.window);
  const doc = dom.window.document,
    handle = init(doc);
  assert.equal(doc.querySelector(".gf-captcha-status"), null);
  const widget = doc.createElement("altcha-widget");
  doc.querySelector("form").append(widget);
  handle.refresh();
  await tick();
  assert.ok(doc.querySelector(".gf-captcha-status"));
  widget.remove();
  handle.refresh();
  assert.equal(doc.querySelector(".gf-captcha-status"), null);
  handle.dispose();
  dom.window.close();
});

test("vendored ALTCHA boots in Spanish without challenge requests before interaction", async () => {
  const dom = new JSDOM(
    '<form action="/s/test"><altcha-widget language="es"></altcha-widget></form>',
    {
      url: "https://example.test/",
      runScripts: "outside-only",
      pretendToBeVisual: true,
    },
  );
  dom.window.matchMedia = () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  });
  Object.defineProperty(dom.window, "isSecureContext", { value: true });
  let requests = 0;
  dom.window.fetch = () => {
    requests++;
    throw new Error("No challenge request expected.");
  };
  const handle = init(dom.window.document),
    script = dom.window.document.querySelector("script[src]");
  try {
    const source = await readFile(
      new URL("../vendor/altcha.js", import.meta.url),
      "utf8",
    );
    assert.equal(
      "sha384-" + createHash("sha384").update(source).digest("base64"),
      CAPTCHA_ASSET.integrity,
    );
    dom.window.eval(source);
    script.dispatchEvent(new dom.window.Event("load"));
    await new Promise((resolve) => setTimeout(resolve, 30));
    const widget = dom.window.document.querySelector("altcha-widget");
    assert.equal(widget.getState(), "unverified");
    assert.match(widget.textContent, /No soy un robot/);
    assert.equal(
      widget.getConfiguration().challenge,
      "https://example.test/s/test/challenge",
    );
    assert.equal(requests, 0);
    dom.window.document.querySelector("form").removeAttribute("action");
    await tick();
    assert.equal(widget.getConfiguration().challenge, null);
    assert.equal(widget.hasAttribute("inert"), true);
    assert.equal(requests, 0);
    dom.window.document
      .querySelector("form")
      .setAttribute("action", "/s/restored");
    await tick();
    assert.equal(widget.hasAttribute("inert"), false);
    assert.equal(
      widget.getConfiguration().challenge,
      "https://example.test/s/restored/challenge",
    );
    assert.equal(
      dom.window.document.querySelector(".gf-captcha-status").hidden,
      true,
    );
  } finally {
    handle.dispose();
    await tick();
    dom.window.close();
  }
});
test("new runtime rejects an old protocol controller before loading resources", () => {
  const dom = fixture(
    '<form action="/s/one"><altcha-widget></altcha-widget></form>',
  );
  dom.window.document[Symbol.for("glueforms.public.date-fields.ownership")] = {
    version: "0.2.0",
    owners: new Map(),
  };
  assert.throws(() => init(dom.window.document), /incompatible/);
  assert.equal(dom.window.document.querySelector("script[src]"), null);
  dom.window.close();
});

test("explicit relative query overrides remain exact and cancelled resets keep proof", async () => {
  const dom = fixture(
    '<form action="/s/a"><altcha-widget challenge="?token=own"></altcha-widget></form>',
  );
  define(dom.window);
  const doc = dom.window.document,
    handle = init(doc);
  await tick();
  try {
    const form = doc.querySelector("form"),
      widget = doc.querySelector("altcha-widget");
    assert.equal(widget.getAttribute("challenge"), "?token=own");
    widget.state = "verified";
    const cancel = (event) => event.preventDefault();
    form.addEventListener("reset", cancel);
    form.reset();
    await tick();
    assert.equal(widget.state, "verified");
    form.removeEventListener("reset", cancel);
    form.reset();
    await tick();
    assert.equal(widget.state, "unverified");
  } finally {
    handle.dispose();
    dom.window.close();
  }
});
