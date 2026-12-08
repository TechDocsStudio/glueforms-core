# @glueforms/core

Open-source library for building and styling HTML forms. Compose native inputs, labels, selects, textareas and submit buttons, then add a consistent form layout with `form.css`. Customize colors, fonts, borders and spacing with CSS variables.

Pair it with [GlueForms](https://glueforms.com/form-api), the form backend for collecting submissions by email and in an inbox.

Use it for contact forms, quote requests, feedback and appointment requests on static websites or in your preferred framework. Add the accessible calendar and relative date limits when your form needs them. Native fields and form styles work without JavaScript.

[Form backend](https://glueforms.com) · [Form API](https://glueforms.com/form-api) · [Connection guide](https://glueforms.com/docs/connect) · [Form templates](https://glueforms.com/templates)

## Quick start

Copy this HTML into your page and replace `YOUR_FORM_URL` with your receiving endpoint. The links pin the stylesheet and script to version 0.4.0.

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Request a visit</title>
  <link rel="stylesheet"
    href="https://cdn.jsdelivr.net/npm/@glueforms/core@0.4.0/dist/form.css"
    integrity="sha384-3CIHgev0jbKszn2I8isea2HYxAzW8mprBNbfhNktjrB40XKbhyKK5Whb2CUauRLd"
    crossorigin="anonymous">
  <script defer
    src="https://cdn.jsdelivr.net/npm/@glueforms/core@0.4.0/dist/auto.js"
    integrity="sha384-1vulP5oKLWoA16GG4YcG96uKKefYzaDpL9hokTAljshXjKiI4s8dUlT9+DbYCFeS"
    crossorigin="anonymous"></script>
</head>
<body>
  <form class="gf-form" action="YOUR_FORM_URL" method="POST">
    <h1>Request a visit</h1>
    <div class="gf-field">
      <label for="email">Your email</label>
      <input id="email" name="replyto" type="email" required>
    </div>
    <div class="gf-field">
      <label for="date">Preferred date</label>
      <input id="date" name="date" type="date" required
        data-gf-calendar="true" data-gf-date-policy="tomorrow">
    </div>
    <div class="gf-field">
      <label for="time">Preferred time</label>
      <input id="time" name="time" type="time" step="60">
    </div>
    <button type="submit">Send request</button>
  </form>
</body>
</html>
```

Remove `data-gf-calendar` for the native date picker. The policy can be `any`, `today` or `tomorrow`. Dates use the visitor's local day and submit as `YYYY-MM-DD`. Native `min`, `max`, `step`, `required`, `disabled` and `readonly` still apply.

For scheduled appointment requests, use [Booking](#appointment-requests). Add [spam verification](#spam-verification) when your receiving endpoint supports it.

## Customize the form

Add this to your site's stylesheet. Put the variables on `:root` to theme all forms, or on one `.gf-form` to theme it separately:

```css
.gf-form {
  --gf-font-family: Georgia, serif;
  --gf-font-size: 16px;
  --gf-text: #172033;
  --gf-background: #fff;
  --gf-primary: #1649b8;
  --gf-primary-text: #fff;
  --gf-border: #b7c1d3;
  --gf-radius: 12px;
  --gf-gap: 24px;
  --gf-padding: 24px;
}
```

`form.css` includes calendar, Booking and informational content styles. Use `styles.css` instead when you only want the calendar styled. Neither stylesheet resets the page body or changes unrelated forms. Your own CSS stays on your website.

## Spam verification

Add optional proof-of-work verification when your receiving endpoint supports ALTCHA. The package loads ALTCHA only for configured verification widgets.

Place a widget inside a form with a valid receiving URL. When using the 0.4.0 runtime, no separate ALTCHA script or repeated challenge URL is needed:

```html
<form action="https://example.com/s/my-form" method="POST">
  <label for="replyto">Email</label>
  <input id="replyto" name="replyto" type="email" required>
  <altcha-widget language="en"></altcha-widget>
  <button type="submit">Send</button>
</form>
```

The runtime derives `https://example.com/s/my-form/challenge`. Your receiver must implement that endpoint and validate the proof before accepting a submission. GlueForms provides both endpoints. For another receiver, an explicit `challenge` attribute overrides inference.

Call `init(root)` as usual in an ESM integration. Call the returned controller’s `refresh()` after adding widgets or to retry a failed load. `dispose()` releases owned guards, observers, status elements and derived attributes.

### Loading, errors and cleanup

The loader uses the fixed Core 0.4.0 `dist/altcha.js` asset, containing the exact ALTCHA 3.7.0 internationalized bundle. It sets SHA-384 integrity and anonymous CORS. Widgets share one load per document. A previously registered compatible custom element is reused without replacing it or claiming that its bytes were verified.

Missing actions, `YOUR_FORM_URL`, query-only actions and non-HTTP URLs show a configuration error without starting a load. Derived endpoints discard the action’s query and fragment and end in `/challenge`, with no trailing slash. Explicit challenge URLs can contain query parameters. Embedded URL credentials are rejected.

Loading and widget initialization have a ten-second timeout. A failure shows a Retry button. Only an explicit retry starts another load. Ordinary submission is blocked until verification is ready and complete. The runtime never sends a form or retries a submission. Changing the endpoint resets the previous proof. A language change keeps verification state.

Disposal ignores late callbacks and removes owned state. It cannot unregister a custom element already defined in the document. Do not mix the 0.4.0 runtime with older GlueForms runtime ownership on the same document. Dispose the earlier owner first. Do not let `auto.js` or `init(document)` and React `CaptchaField` initialize the same widget. Choose one owner for each widget.

### Content Security Policy

Allow the exact pinned Core script and its `dist/altcha.js` asset in `script-src`, your challenge origin in `connect-src`, `blob:` in `worker-src`, and the inline styles required by ALTCHA. The loader propagates an available script nonce, but this does not remove ALTCHA’s worker and style requirements. No `unsafe-eval` permission is needed. A nonce-only policy has not been verified. Server-side verification remains required regardless of browser policy.

## Informational text

The stylesheet includes wrapping for `data-gf-content="label"` in `form.css`. Long URLs and other unbroken text can wrap within their container. This opt-in rule also works in forms without `gf-form` and leaves unmarked text unchanged.

Use a paragraph or heading for instructions. The block has no input name and adds nothing to the submitted fields:

```html
<p data-gf-content="label">We will confirm your request by email.</p>
```

This marker needs no JavaScript and does not change validation or form submission.

## Checkbox and radio groups

Use a fieldset and legend for related choices. `form.css` includes their layout, spacing and label weights:

```html
<fieldset class="gf-field gf-choice-group">
  <legend>Topics</legend>
  <div class="gf-choice-field">
    <input id="product" name="topics" type="checkbox" value="product" checked>
    <label for="product">Product updates</label>
  </div>
  <div class="gf-choice-field">
    <input id="support" name="topics" type="checkbox" value="support">
    <label for="support">Support</label>
  </div>
</fieldset>
```

Place the fieldset inside your `.gf-form`. Use `type="radio"` and the same field name for a single choice. Your own CSS can override the group styles. A `gf-react-choices--list` modifier on `gf-react-choices` gives exported choice cards a single-column layout.

## Native selects

Wrap a single select in `gf-select-wrap`. The stylesheet draws its chevron, so the HTML needs no icon markup:

```html
<div class="gf-field">
  <label for="topic">Topic</label>
  <div class="gf-select-wrap">
    <select id="topic" name="topic">
      <option value="sales">Sales</option>
      <option value="support">Support</option>
    </select>
  </div>
</div>
```

The select keeps its native menu, keyboard behavior and form submission. The icon follows the wrapper's text color and does not intercept clicks. Existing wrappers with an inline SVG keep that icon without adding another. Multi-selects and list selects do not receive the chevron.

If your website uses a Content Security Policy, allow `data:` in `img-src` for the stylesheet's embedded Lucide icon. The CSS adds no network request for the icon.

## Receive submissions with GlueForms

[GlueForms](https://glueforms.com) is a form backend for HTML forms, React apps and static websites. It receives submissions, sends email notifications and keeps messages in an inbox, so you can collect responses without building your own backend.

Use the [form API](https://glueforms.com/form-api) for contact forms, quote requests, feedback and other website forms. Keep your website and design, and send named fields to your form's submission URL with a normal POST request.

1. Create a [GlueForms account](https://glueforms.com) and verify your email.
2. Choose **Connect a form I already have** to set up a form, or select an existing one from **Forms**.
3. Copy its submission URL into `YOUR_FORM_URL` in the example. Send a test, then check **Messages**.

The [connection guide](https://glueforms.com/docs/connect) covers setup, email notifications and testing. The open-source library handles presentation in the browser. The hosted GlueForms service handles receiving and storing submissions. You can also use the library with your own form endpoint.

### Templates, integrations and AI tools

- Start with [HTML form templates](https://glueforms.com/templates) or [React form templates](https://glueforms.com/templates/react).
- Create [hosted forms](https://glueforms.com/hosted-forms) to collect responses through a shareable link without a website.
- Connect [integrations](https://glueforms.com/docs/integrations) such as Google Sheets, Slack, Notion and webhooks with Pro.
- Use the scoped [private API](https://glueforms.com/docs/private-api) or authorize an AI assistant through [MCP](https://glueforms.com/docs/mcp) with Pro to work with forms and messages.
- Browse the [AI-readable documentation index](https://glueforms.com/llms.txt) for product guides and integration references.

## Use with a bundler

Import `init` from `@glueforms/core` and import your chosen stylesheet separately. Call `init(formElement)` to enhance one form. The returned controller has `refresh()` for new fields or programmatic values and `dispose()` for cleanup. Importing the module alone has no browser effects.

Use either manual initialization or `auto.js` for the document. Their scopes must not overlap. The calendar supports keyboard navigation and English, Spanish, German, Portuguese, Italian and French through the page's `lang` attribute.

## Develop

Use Node.js 24 and npm. Run `npm ci`, `npm test` and `npm pack`. Tests build the package first. Canonical sources are in `core/src/` and `shared/`. Generated files go to `dist/` and readable npm sources to `source/`.

## License

The library is MIT licensed. This license applies to the package, not the hosted GlueForms service. See [LICENSE](LICENSE) and [third-party notices](THIRD-PARTY-NOTICES.txt) for Lucide and Feather icon attribution and the vendored ALTCHA license.


## Appointment requests

Booking collects a request that the business must check and confirm. It does not reserve capacity, synchronize calendars, send submissions or promise availability. Native Date and Time fields and the existing `DateField` API keep their behavior.

Use an explicit business time zone. The example uses `UTC`. It does not infer a zone from the visitor or editor language. Rules contain version, timeZone, durationMinutes, stepMinutes, leadTimeMinutes, horizonDays, all seven weekly day keys and exceptions. Monday is key 1 and Sunday is key 7. A dated exception replaces the weekly intervals, and an empty interval list closes that day. Optional minDate and maxDate further restrict the date range.

```js
const rules = {
  version: 1,
  timeZone: 'UTC',
  durationMinutes: 30,
  stepMinutes: 30,
  leadTimeMinutes: 120,
  horizonDays: 30,
  weekly: {
    1: [['09:00', '17:00']], 2: [['09:00', '17:00']],
    3: [['09:00', '17:00']], 4: [['09:00', '17:00']],
    5: [['09:00', '13:00']], 6: [], 7: []
  },
  exceptions: {}
};
```

Rules reject unknown keys, unsupported zones, malformed dates, overlapping or unsorted intervals, more than eight intervals per day and more than 100 exceptions. Decoded JSON is limited to 16 KiB before parsing. Duration and step accept integers from 1 to 1,440 minutes, lead time from 0 to 525,600 minutes, and horizon from 0 to 365 days. Horizon includes today in the business zone. A slot may finish at closing but must not cross an interval boundary. Missing or ambiguous daylight-saving times and slots with a different elapsed duration are excluded.

With JavaScript, the calendar and time slots are the only booking inputs shown. Native date and time inputs remain available without JavaScript and keep normal form validation and submission semantics. Validation errors focus the visible calendar or time slots. Use separate Date and Time fields when you want manual entry.

The native fallback posts three ordinary values: `appointment_date`, `appointment_time` and `appointment_timezone`. Without JavaScript, the business must check the manually entered time against its schedule. Duration stays in the rules. No hidden UTC value or slot inventory identifier is added. A partial selection is invalid even for an optional field. Leaving both date and time empty is valid when optional.

Required, disabled, readonly, reset, novalidate and formnovalidate retain native meaning. Booking does not intercept submission. Readonly values stay visible, including a stale value with an error. Readonly inputs are excluded from native validation. The receiving backend must validate and confirm the request.

Generated controls default to English. A supported explicit lang selects English, Spanish, German, French, Italian or Portuguese wording. Labels, descriptions and the confirmation notice are editable plain text. Booking and informational Markdown styles use the existing form theme variables. Package code renders already sanitized HTML content. It does not parse Markdown.

Use `parseRules` to validate configuration before placing its JSON in the `data-gf-booking-rules` attribute. Serialize attribute values with your template engine's HTML escaping.

```js
import { init, parseRules } from '@glueforms/core';
parseRules(rules);
const controller = init(document);
// After inserting or changing fields:
controller.refresh();
// Before removing the owning surface:
controller.dispose();
```

The canonical field is a fieldset with `data-gf-booking="true"`. Its rules attribute contains the complete escaped JSON object. Include labeled native date and time inputs marked `data-gf-booking-date="true"` and `data-gf-booking-time="true"`, plus a hidden input marked `data-gf-booking-timezone="true"`. Give them unique names based on one field name and the `_date`, `_time` and `_timezone` suffixes. Include the visible business zone and a notice that the business will confirm the request.

The following field requests a Monday appointment in UTC. Place it inside the form from the quick start. The `auto.js` script discovers it without a separate Booking script:

```html
<fieldset id="appointment" data-gf-booking="true"
  data-gf-booking-rules='{"version":1,"timeZone":"UTC","durationMinutes":30,"stepMinutes":30,"leadTimeMinutes":120,"horizonDays":30,"weekly":{"1":[["09:00","17:00"]],"2":[],"3":[],"4":[],"5":[],"6":[],"7":[]},"exceptions":{}}'>
  <legend>Request an appointment</legend>
  <div class="gf-booking-manual">
    <label for="appointment-date">Date</label>
    <input id="appointment-date" type="date" name="appointment_date"
      data-gf-booking-date="true" required>
    <label for="appointment-time">Time</label>
    <input id="appointment-time" type="time" name="appointment_time"
      data-gf-booking-time="true" required>
    <input id="appointment-timezone" type="hidden" name="appointment_timezone"
      data-gf-booking-timezone="true" value="UTC">
    <p class="gf-booking-summary">UTC · 30 min</p>
  </div>
  <p class="gf-booking-notice">The business will confirm your request.</p>
</fieldset>
```

Core initialization discovers booking fields. Refresh discovers newly inserted fields, and disposal removes only the enhancement and its listeners. The standalone `booking-auto.js` and `booking.css` build contains only Booking, without DateField or CAPTCHA. It exposes `window.GlueFormsBooking.init(root)` and the automatically initialized document controller. Do not mix standalone Booking and Core ownership on the same root. Mixing is rejected rather than mounting a second calendar or disposing another owner's field.
