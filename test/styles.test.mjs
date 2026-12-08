import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
test("complete form CSS is opt-in and calendar-only bytes stay compatible", async () => {
  const [core, calendar] = await Promise.all([
    read("../dist/form.css"), read("../dist/styles.css"),
  ]);
  assert.equal(
    "sha384-" + createHash("sha384").update(calendar).digest("base64"),
    "sha384-wb+5DwkC7mn4E4dGc3KqY8IRSfHZKZgtGWIW37u4Nn3qxHiWNl8mMmfCVAG3ZBKs",
  );
  assert.match(core, /:where\(\.gf-form\)/);
  assert.match(core, /var\(--gf-font-size, 14px\)/);
  assert.match(
    core,
    /var\(--gf-calendar-accent, var\(--gf-primary, #2541e8\)\)/,
  );
  assert.doesNotMatch(core, /@import|@font-face/);
  const urls = [...core.matchAll(/url\("([^"]+)"\)/g)].map((match) => match[1]);
  assert.equal(urls.length, 2);
  const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
  for (const url of urls) {
    assert.ok(url.startsWith("data:image/svg+xml,"));
    assert.equal(decodeURIComponent(url.slice("data:image/svg+xml,".length)), icon);
  }
  assert.doesNotMatch(core.replaceAll(`url("${urls[0]}")`, ""), /url\(/);
  assert.doesNotMatch(calendar, /--gf-font-size/);
  const pkg = JSON.parse(await read("../package.json"));
  assert.equal(pkg.exports["./form.css"], "./dist/form.css");
  assert.ok(pkg.sideEffects.includes("./dist/form.css"));
});

test("CSS decorates only single selects without an existing SVG", async () => {
  const css = await read("../dist/form.css");
  const dom = new JSDOM(`<style>${css}</style><form class="gf-form">
    <div id="new" class="gf-select-wrap"><select><option>A</option></select></div>
    <div id="one" class="gf-select-wrap"><select size="1"><option>A</option></select></div>
    <div id="disabled" class="gf-select-wrap"><select disabled><option>A</option></select></div>
    <div id="legacy" class="gf-select-wrap"><select><option>A</option></select><svg></svg></div>
    <div id="multi" class="gf-select-wrap"><select multiple><option>A</option></select></div>
    <div id="list" class="gf-select-wrap"><select size="3"><option>A</option></select></div>
    <div id="zero" class="gf-select-wrap"><select size="0"><option>A</option></select></div>
    <div id="empty" class="gf-select-wrap"></div>
  </form><div id="unrelated" class="gf-select-wrap"><select><option>A</option></select></div>`);
  const rule = [...dom.window.document.styleSheets[0].cssRules].find((item) =>
    item.style?.getPropertyValue("mask").startsWith('url("data:image/svg+xml,')
  );
  assert.ok(rule, "The owned select mask rule exists");
  const target = rule.selectorText.replace(/::after$/, "");
  assert.deepEqual([...dom.window.document.querySelectorAll(target)].map((node) => node.id), ["new", "one", "disabled"]);
  dom.window.close();
});

test("choice groups and list layouts keep native semantics and authored overrides", async () => {
  const css = await read("../dist/form.css");
  const dom = new JSDOM(`<style>${css}
    #custom .gf-choice-group .gf-choice-field > label { font-weight: 700; }
  </style>
  <form class="gf-form" id="grouped">
    <fieldset class="gf-field gf-choice-group"><legend>Topics</legend>
      <div class="gf-choice-field"><input id="product" type="checkbox" name="topics" value="product" checked><label for="product">Product</label></div>
      <div class="gf-choice-field"><input id="support" type="checkbox" name="topics" value="support" checked><label for="support">Support</label></div>
    </fieldset>
    <div class="gf-react-choices gf-react-choices--list"><span>First</span><span>Second</span></div>
  </form>
  <form class="gf-form" id="plain"><label>Plain label</label><div class="gf-react-choices"><span>First</span><span>Second</span></div></form>
  <form class="gf-form" id="custom"><fieldset class="gf-choice-group"><div class="gf-choice-field"><label>Custom label</label></div></fieldset></form>
  <fieldset class="gf-choice-group" id="unrelated"><legend>Outside</legend><div class="gf-choice-field"><label>Unrelated</label></div></fieldset>`);
  const { document, getComputedStyle, FormData } = dom.window;
  const group = document.querySelector("#grouped .gf-choice-group");
  assert.equal(getComputedStyle(group).gap, "8px");
  assert.equal(getComputedStyle(group.querySelector("legend")).marginBottom, "8px");
  assert.equal(getComputedStyle(group.querySelector("label")).fontWeight, "400");
  assert.equal(getComputedStyle(document.querySelector("#plain label")).fontWeight, "500");
  assert.equal(getComputedStyle(document.querySelector("#custom label")).fontWeight, "700");
  assert.equal(getComputedStyle(document.querySelector("#grouped .gf-react-choices--list")).gridTemplateColumns, "1fr");
  assert.notEqual(getComputedStyle(document.querySelector("#plain .gf-react-choices")).gridTemplateColumns, "1fr");
  assert.notEqual(getComputedStyle(document.querySelector("#unrelated legend")).marginBottom, "8px");
  assert.deepEqual(new FormData(document.getElementById("grouped")).getAll("topics"), ["product", "support"]);
  dom.window.close();
});


test("informational content wraps without styling unrelated elements", async () => {
  const css = await read("../dist/form.css");
  const dom = new JSDOM(`<style>${css}
    #custom { overflow-wrap: break-word; }
  </style><form style="font: 18px serif; color: rgb(30, 40, 50)">
    <p id="paragraph" data-gf-content="label">${"x".repeat(200)}</p>
    <h3 id="heading" data-gf-content="label">${"x".repeat(200)}</h3>
    <p id="custom" data-gf-content="label">Own style</p>
    <p id="plain">Unmarked</p><input name="email" value="test@example.com">
  </form><p id="outside">Outside</p>`);
  const { document, getComputedStyle, FormData } = dom.window;
  for (const id of ["paragraph", "heading"]) {
    const style = getComputedStyle(document.getElementById(id));
    assert.equal(style.minWidth, "0px");
    assert.equal(style.overflowWrap, "anywhere");
    assert.equal(style.color, "rgb(30, 40, 50)");
  }
  assert.equal(getComputedStyle(document.getElementById("custom")).overflowWrap, "break-word");
  assert.notEqual(getComputedStyle(document.getElementById("plain")).overflowWrap, "anywhere");
  assert.notEqual(getComputedStyle(document.getElementById("outside")).overflowWrap, "anywhere");
  assert.deepEqual([...new FormData(document.querySelector("form")).keys()], ["email"]);
  dom.window.close();
});
