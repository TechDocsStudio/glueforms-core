# @glueforms/core

Styles and accessible date fields for HTML forms. Add an expanded calendar, allow any date or only future dates, and keep ordinary inputs for names, email, messages and time. Customize colors, fonts and spacing with CSS variables.

## Do I need GlueForms?

No. The styles and calendar work in the browser without a GlueForms account. To receive submissions, set your form's `action` to an endpoint that accepts HTML forms. Use your own backend or a service such as [GlueForms](https://glueforms.com).

This library does not send requests, store responses or manage booking availability. The browser submits the form normally when the visitor presses Send.

## Get a form URL with GlueForms

1. Create a [GlueForms account](https://glueforms.com) and verify your email.
2. Choose **Connect a form I already have** to set up a form, or select an existing one from **Forms**.
3. Copy its submission URL and replace `YOUR_FORM_URL` in the example. Send a test, then check **Messages**.

See the [connection guide](https://glueforms.com/docs/connect) for notifications and other setup options.

## Quick start

Copy this HTML into your page and replace `YOUR_FORM_URL` with your receiving endpoint. The links pin the stylesheet and script to version 0.2.0.

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Request a visit</title>
  <link rel="stylesheet"
    href="https://cdn.jsdelivr.net/npm/@glueforms/core@0.2.0/dist/form.css"
    integrity="sha384-ZUTrnXTnKDOg64k25ttk0X7n7QukbCTEs521n8vmDjimpUtyjhd4Q7X78L/tCidG"
    crossorigin="anonymous">
  <script defer
    src="https://cdn.jsdelivr.net/npm/@glueforms/core@0.2.0/dist/auto.js"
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

## Use with a bundler

Import `init` from `@glueforms/core` and import your chosen stylesheet separately. Call `init(formElement)` to enhance one form. The returned controller has `refresh()` for new fields or programmatic values and `dispose()` for cleanup. Importing the module alone has no browser effects.

Use either manual initialization or `auto.js` for the document. Their scopes must not overlap. The calendar supports keyboard navigation and English, Spanish, German, Portuguese, Italian and French through the page's `lang` attribute.

## Develop

Use Node.js 24 and npm. Run `npm ci`, `npm test` and `npm pack`. Tests build the package first. Canonical sources are in `core/src/` and `shared/`. Generated files go to `dist/` and readable npm sources to `source/`.

## License

MIT. See [LICENSE](LICENSE) and [third-party notices](THIRD-PARTY-NOTICES.txt) for Lucide and Feather icon attribution.
