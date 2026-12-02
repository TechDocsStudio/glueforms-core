import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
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
  assert.doesNotMatch(core, /@import|@font-face|url\(/);
  assert.doesNotMatch(calendar, /--gf-font-size/);
  const pkg = JSON.parse(await read("../package.json"));
  assert.equal(pkg.exports["./form.css"], "./dist/form.css");
  assert.ok(pkg.sideEffects.includes("./dist/form.css"));
});
