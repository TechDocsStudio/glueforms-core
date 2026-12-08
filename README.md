# @glueforms/core

Open-source library for building and styling HTML forms. Compose native inputs, labels, selects, textareas and submit buttons, then add a consistent form layout with `form.css`. Customize colors, fonts, borders and spacing with CSS variables.

Pair it with [GlueForms](https://glueforms.com/form-api), the form backend for collecting submissions by email and in an inbox.

Use it for contact forms, quote requests, feedback and appointment requests on static websites or in your preferred framework. Add the accessible calendar and relative date limits when your form needs them. Native fields and form styles work without JavaScript.

[Form backend](https://glueforms.com) · [Form API](https://glueforms.com/form-api) · [Connection guide](https://glueforms.com/docs/connect) · [Form templates](https://glueforms.com/templates)

## Quick start

Copy this HTML into your page and replace `YOUR_FORM_URL` with your receiving endpoint. The links pin the stylesheet and script to version 0.2.2.

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Request a visit</title>
  <link rel="stylesheet"
    href="https://cdn.jsdelivr.net/npm/@glueforms/core@0.2.2/dist/form.css"
    integrity="sha384-TGJvWGKb5HR9c/pOOyrxibmzWBQEwaE0C5VMCPbEFNsaHh4DdgshxZT03RiwFmV5"
    crossorigin="anonymous">
  <script defer
    src="https://cdn.jsdelivr.net/npm/@glueforms/core@0.2.2/dist/auto.js"
    integrity="sha384-JeTKX1LrbUzbw2s0w55JPa8Y2N+OuxgW5ryopF/QPU0+mGeDT9oCZZ1W+F8j5uNk"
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

`form.css` includes calendar styles. Use `styles.css` instead when you only want the calendar styled. Neither stylesheet resets the page body or changes unrelated forms. Your own CSS stays on your website.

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

The library is MIT licensed. This license applies to the package, not the hosted GlueForms service. See [LICENSE](LICENSE) and [third-party notices](THIRD-PARTY-NOTICES.txt) for Lucide and Feather icon attribution.
