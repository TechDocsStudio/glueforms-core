# Changelog

## 0.4.0 (2026-12-08)

- Add appointment request fields with explicit business time zones, weekly schedules, dated exceptions and finite date ranges.
- Share slot validation and presentation across Core and declarative React `BookingField`.
- Show calendar and slots after enhancement, with native inputs reserved for the no-JavaScript fallback. Keep validation errors and focus in the visible picker.
- Preserve native Date and Time fields, ordinary submission and the existing `DateField` API.
- Load pinned ALTCHA 3.7.0 only when a configured verification widget is present. Infer its challenge endpoint from the form action and preserve explicit overrides.
- Add `CaptchaField` for React, bounded verification loading, accessible errors, explicit retry and cleanup.
- Reject incompatible older runtime ownership rather than reusing its controller.
- Wrap long Label content and style informational Markdown and inline checkbox links with the form theme.

This release includes the previously unpublished 0.2.3 and 0.3.0 work. The previous published release was 0.2.2.

## 0.2.2

- Include grouped checkbox and radio styles in `form.css`.
- Include the single-column choice layout used by React exports.
- Preserve CSS variable overrides and calendar-only assets.

## 0.2.1

- Draw select chevrons in `form.css` so new forms need no inline SVG.
- Preserve existing select SVGs without drawing a second icon.
- Keep calendar-only CSS and JavaScript behavior unchanged.

## 0.2.0

- Add optional `form.css` with complete form and calendar styles.
- Add CSS variables for typography, colors, borders and spacing.
- Preserve the calendar-only `styles.css` entry.

## 0.1.0

Initial release with civil date limits, accessible calendar selection and explicit styles.
