# @glueforms/core

Version 0.1.0.

Enhance ordinary date inputs with an accessible calendar or relative date limits. The package does not submit forms or contact a service. Native date and time inputs keep their usual behavior. A GlueForms subscription is not required by this library.

```html
<form id="booking">
<label for="visit">Visit date</label>
<input id="visit" name="visit" type="date" data-gf-calendar="true" data-gf-date-policy="tomorrow">
</form>
```

```js
import { init } from '@glueforms/core';
import '@glueforms/core/styles.css';

const controller = init(document.querySelector('#booking'));
controller.refresh(); // After adding fields or changing values programmatically.
controller.dispose(); // Before removing the form.
```

Importing the ESM entry is safe without a browser. `init` needs a Document or Element. Matching roots reuse their controller. Overlapping roots throw before changing the page. Disposal removes generated UI and handlers, restores authored date limits and preserves the visitor's value.

The `auto.js` entry is a classic browser script. After DOM readiness it initializes the document and exposes `window.GlueForms.controller`. Load its stylesheet separately. Use the auto entry or manual roots, with no overlapping ownership. Do not mix document-wide auto initialization with React DateField instances.

Supported policies are `any`, `today` and `tomorrow`. Values are local `YYYY-MM-DD` dates. Native min, max and step still apply. The expanded calendar supports keyboard navigation and six languages: English, Spanish, German, Portuguese, Italian and French. Weeks start on Monday. Time fields remain ordinary `<input type="time" step="60">` controls.

Native input/change events remain native. Selecting a different date or clearing one emits a bubbling input event followed by change. Navigation emits neither. The library respects disabled, readonly, native validation, reset, noValidate and formNoValidate. Call `refresh()` before explicit programmatic validity checks if the relative limit must be current at that instant.

Include CSS explicitly. Theme with `--gf-calendar-accent`, `--gf-calendar-accent-text`, `--gf-calendar-background`, `--gf-calendar-text`, `--gf-calendar-muted`, `--gf-calendar-border` and `--gf-calendar-radius` on an ancestor. Preserve contrast when changing colors.

MIT applies to this package's original code. Lucide and inherited Feather notices are included. Readable library sources are in `source/` and source maps include their contents. The GlueForms application is not included or relicensed.

## Install version 0.1.0

After version 0.1.0 is published and verified on npm, install the exact version:

```sh
npm install @glueforms/core@0.1.0
```

Until publication is verified, use the local archive produced by `npm pack`.

For a plain HTML page, the intended versioned CDN snippet is:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@glueforms/core@0.1.0/dist/styles.css" integrity="sha384-wb+5DwkC7mn4E4dGc3KqY8IRSfHZKZgtGWIW37u4Nn3qxHiWNl8mMmfCVAG3ZBKs" crossorigin="anonymous">
<script defer src="https://cdn.jsdelivr.net/npm/@glueforms/core@0.1.0/dist/auto.js" integrity="sha384-Wu9DQ+dLYPFjclwITa4z4ZKN5Kiz8Bu454wlu+3Fc2M9U9jmZs/lNgcMDMJbFXw0" crossorigin="anonymous"></script>
```

Use this CDN snippet only after both URLs have been verified against the integrity values. `release-manifest.json` records the candidate hashes and currently leaves publication unverified. Native inputs remain usable if an asset does not load. The package does not configure your Content Security Policy. Permit these external assets in the page's script and style policy when using them.

## Develop locally

Use Node.js 24 and npm for development. This is a build-tool requirement, not a browser or SSR runtime requirement. From this repository's root:

```sh
npm ci
npm test
npm pack
```

The test command builds the package first. The build produces `dist/` and readable `source/` files. They are generated locally and included in the npm archive. No installation or build command publishes a package.

Canonical sources are in `core/src/` and `shared/`. Shared helpers are included in this repository, so building does not require the GlueForms application or another checkout.
