import { initBooking } from "../../shared/booking-dom.js";
export { parseRules } from "../../shared/booking-rules.js";
import { mountCaptcha } from "../../shared/captcha.js";
import { nativeSelectable } from "../../shared/native.js";
import { acquire } from "../../shared/ownership.js";
import {
  copy,
  civil,
  iso,
  parse,
  today,
  bounds,
  inBounds,
  bounded as clamp,
  monthDate,
  canNavigate as canMove,
  keyDate,
  language,
  formats,
} from "../../shared/dates.js";
const selector =
  'input[type="date"][data-gf-calendar="true"],input[type="date"][data-gf-date-policy="today"],input[type="date"][data-gf-date-policy="tomorrow"]';
export function init(root) {
  return acquire(root, "core", (document, window, release) => {
    const {
      Element,
      Document,
      Event,
      EventTarget,
      HTMLFormElement,
      AbortController,
      MutationObserver,
    } = window;
    let bookingController = null;
    const captchaStates = new Map();
    const states = new Map(),
      forms = new Map(),
      pending = new Set();
    const lifetime = new AbortController();
    let disposed = false,
      refreshing = false,
      sequence = 0;
    const query = (node, pattern) =>
      Element.prototype.querySelector.call(node, pattern);
    const queryAll = (node, pattern) =>
      node === document
        ? Document.prototype.querySelectorAll.call(node, pattern)
        : Element.prototype.querySelectorAll.call(node, pattern);
    const listen = (
      target,
      name,
      handler,
      signal = lifetime.signal,
      capture = false,
    ) =>
      EventTarget.prototype.addEventListener.call(target, name, handler, {
        signal,
        capture,
      });
    const listenOwned = (state, target, name, handler) =>
      listen(target, name, handler, state.controller.signal);
    function node(tag, className, text) {
      const result = document.createElement(tag);
      result.className = className;
      if (text !== undefined) result.textContent = text;
      return result;
    }
    function icon(path) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      for (const [key, value] of Object.entries({
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "aria-hidden": "true",
        focusable: "false",
      }))
        svg.setAttribute(key, value);
      const line = document.createElementNS(svg.namespaceURI, "path");
      line.setAttribute("d", path);
      svg.append(line);
      return svg;
    }
    const unavailable = (state) =>
      state.input.readOnly ||
      Element.prototype.matches.call(state.input, ":disabled");
    const allowed = (state, value) =>
      nativeSelectable(
        state.probe,
        value,
        state,
        state.input.getAttribute("step"),
        state.input.getAttribute("value"),
      );
    const bounded = (state, value) => clamp(value, state);
    const canNavigate = (state, offset) =>
      canMove(state.display, offset, state);
    function changed(input) {
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
    function refresh(state) {
      const input = state.input,
        currentDay = today();
      const observed = input.getAttribute("min");
      if (observed !== state.appliedMin) state.authoredMin = observed;
      state.policy = input.getAttribute("data-gf-date-policy") || "any";
      Object.assign(
        state,
        bounds(
          state.authoredMin,
          input.getAttribute("max"),
          state.policy,
          currentDay,
        ),
      );
      const desired = state.min || state.authoredMin;
      state.appliedMin = desired;
      if (input.getAttribute("min") !== desired) {
        if (desired === null) input.removeAttribute("min");
        else input.setAttribute("min", desired);
      }
      const boundsKey = JSON.stringify([state.min, state.max]);
      const constraintsChanged =
        state.boundsKey !== boundsKey || state.forceClear;
      if (!unavailable(state)) {
        state.boundsKey = boundsKey;
        state.forceClear = false;
      }
      if (
        constraintsChanged &&
        input.value &&
        !inBounds(input.value, state) &&
        !unavailable(state)
      ) {
        input.value = "";
        state.announcement.textContent = state.words[10];
        changed(input);
      }
      state.cursor = bounded(
        state,
        state.cursor || input.value || iso(currentDay),
      );
      if (!state.display) state.display = parse(state.cursor) || currentDay;
      const start = iso(
        civil(state.display.getFullYear(), state.display.getMonth(), 1),
      );
      const end = iso(
        civil(state.display.getFullYear(), state.display.getMonth() + 1, 0),
      );
      if (
        state.cursor &&
        ((state.min && end < state.min) || (state.max && start > state.max))
      )
        state.display = parse(state.cursor);
      state.today = iso(currentDay);
    }
    function focusDate(state, value) {
      value = bounded(state, value);
      if (!value) return;
      if (!allowed(state, value)) {
        const direction = value < (state.cursor || state.input.value) ? -1 : 1;
        let date = parse(value),
          attempts = 0;
        while (
          attempts++ < 366 &&
          inBounds(value, state) &&
          !allowed(state, value)
        ) {
          date = civil(
            date.getFullYear(),
            date.getMonth(),
            date.getDate() + direction,
          );
          value = iso(date);
        }
        if (!allowed(state, value)) return;
      }
      state.cursor = value;
      state.display = parse(value);
      render(state);
      const button = query(state.widget, '[data-gf-date="' + value + '"]');
      if (button && !button.disabled) button.focus();
    }
    function select(state, value) {
      refresh(state);
      if (unavailable(state) || (value && !allowed(state, value))) {
        render(state);
        return;
      }
      if (state.input.value !== value) {
        state.input.value = value;
        state.announcement.textContent = value
          ? state.words[9] + state.fullFormat.format(parse(value))
          : state.words[8];
        changed(state.input);
      }
      if (value) focusDate(state, value);
      else {
        render(state);
        state.input.focus();
      }
    }
    function onKey(state, event) {
      const button = event.target.closest("[data-gf-date]");
      if (!button) return;
      refresh(state);
      if (unavailable(state)) return;
      const date = keyDate(
        button.getAttribute("data-gf-date"),
        event.key,
        event.shiftKey,
      );
      if (!date) return;
      event.preventDefault();
      if (parse(iso(date))) focusDate(state, iso(date));
    }
    function render(state) {
      if (!state.widget) return;
      const locked = unavailable(state);
      const display = civil(
        state.display.getFullYear(),
        state.display.getMonth(),
        1,
      );
      state.title.textContent = state.monthFormat.format(display);
      state.days.replaceChildren();
      const offset = (display.getDay() + 6) % 7;
      const start = civil(
        display.getFullYear(),
        display.getMonth(),
        1 - offset,
      );
      const count =
        Math.ceil(
          (offset +
            civil(display.getFullYear(), display.getMonth() + 1, 0).getDate()) /
            7,
        ) * 7;
      const values = [];
      for (let index = 0; index < count; index++)
        values.push(
          iso(
            civil(
              start.getFullYear(),
              start.getMonth(),
              start.getDate() + index,
            ),
          ),
        );
      const focusValue =
        values.includes(state.cursor) && allowed(state, state.cursor)
          ? state.cursor
          : values.find((value) => allowed(state, value));
      for (let week = 0; week < count / 7; week++) {
        const row = node("div", "gf-calendar-row");
        row.setAttribute("role", "row");
        for (let day = 0; day < 7; day++) {
          const value = values[week * 7 + day];
          const date = parse(value);
          const cell = node("div", "gf-calendar-cell");
          cell.setAttribute("role", "gridcell");
          const selected = value === state.input.value;
          cell.setAttribute("aria-selected", String(selected));
          if (!date) {
            cell.setAttribute("aria-disabled", "true");
            row.append(cell);
            continue;
          }
          const button = node(
            "button",
            "gf-calendar-day",
            String(date.getDate()),
          );
          button.type = "button";
          button.setAttribute("data-gf-date", value);
          button.setAttribute(
            "data-outside",
            String(date.getMonth() !== display.getMonth()),
          );
          button.setAttribute("aria-label", state.fullFormat.format(date));
          button.setAttribute("aria-pressed", String(selected));
          if (value === state.today)
            button.setAttribute("aria-current", "date");
          button.disabled = locked || !allowed(state, value);
          button.tabIndex = value === focusValue && !button.disabled ? 0 : -1;
          cell.setAttribute("aria-disabled", String(button.disabled));
          cell.append(button);
          row.append(cell);
        }
        state.days.append(row);
      }
      for (const [button, offset] of state.navigation)
        button.disabled = locked || !canNavigate(state, offset);
      state.clear.disabled = locked || !state.input.value;
      const selectedDate = parse(state.input.value);
      state.selection.textContent = selectedDate
        ? state.dateFormat.format(selectedDate)
        : state.words[8];
      state.selection.setAttribute("data-selected", String(!!selectedDate));
      state.policyLabel.textContent =
        state.policy === "today"
          ? state.words[6]
          : state.policy === "tomorrow"
            ? state.words[7]
            : state.words[5];
    }
    function build(state) {
      const widget = node("div", "gf-calendar");
      widget.setAttribute("data-gf-calendar-ui", "");
      if (state.input.id)
        widget.setAttribute("data-gf-calendar-for", state.input.id);
      widget.glueformsDateInput = state.input;
      widget.setAttribute("role", "group");
      const labelText =
        state.input.getAttribute("aria-label") ||
        Array.from(state.input.labels || [])
          .map((label) => label.textContent.trim())
          .join(" ");
      widget.setAttribute("aria-label", labelText || state.words[11]);
      state.widget = widget;
      const header = node("div", "gf-calendar-header");
      state.title = node("span", "gf-calendar-month");
      let titleId;
      do {
        titleId = "gf-calendar-month-" + ++sequence;
      } while (document.getElementById(titleId));
      state.title.id = titleId;
      state.title.setAttribute("aria-live", "polite");
      state.title.setAttribute("aria-atomic", "true");
      const previous = node("div", "gf-calendar-nav");
      const next = node("div", "gf-calendar-nav");
      state.navigation = [];
      for (const [offset, label, path, group] of [
        [-12, 2, "m11 18-6-6 6-6m8 12-6-6 6-6", previous],
        [-1, 0, "m15 18-6-6 6-6", previous],
        [1, 1, "m9 18 6-6-6-6", next],
        [12, 3, "m5 18 6-6-6-6m8 12 6-6-6-6", next],
      ]) {
        const button = node("button", "gf-calendar-nav-button");
        button.type = "button";
        button.setAttribute("aria-label", state.words[label]);
        button.title = state.words[label];
        button.append(icon(path));
        group.append(button);
        state.navigation.push([button, offset]);
        listenOwned(state, button, "click", () => {
          refresh(state);
          if (unavailable(state) || !canNavigate(state, offset)) {
            render(state);
            return;
          }
          state.display = monthDate(state.display, offset);
          state.cursor = bounded(state, iso(state.display));
          render(state);
        });
      }
      header.append(previous, state.title, next);
      const grid = node("div", "gf-calendar-grid");
      grid.setAttribute("role", "grid");
      grid.setAttribute("aria-labelledby", titleId);
      const weekdays = node("div", "gf-calendar-row");
      weekdays.setAttribute("role", "row");
      const shortWeekday = new Intl.DateTimeFormat(state.locale, {
        weekday: "short",
      });
      const fullWeekday = new Intl.DateTimeFormat(state.locale, {
        weekday: "long",
      });
      for (let day = 0; day < 7; day++) {
        const date = civil(2024, 0, 1 + day);
        const label = node(
          "div",
          "gf-calendar-weekday",
          shortWeekday.format(date),
        );
        label.setAttribute("role", "columnheader");
        label.setAttribute("aria-label", fullWeekday.format(date));
        weekdays.append(label);
      }
      state.days = node("div", "gf-calendar-days");
      state.days.setAttribute("role", "rowgroup");
      grid.append(weekdays, state.days);
      const footer = node("div", "gf-calendar-footer");
      state.policyLabel = node("span", "gf-calendar-policy");
      state.clear = node("button", "gf-calendar-clear", state.words[4]);
      state.clear.type = "button";
      listenOwned(state, state.clear, "click", () => select(state, ""));
      footer.append(state.policyLabel, state.clear);
      state.selection = node("div", "gf-calendar-selection");
      widget.append(header, grid, footer, state.selection, state.announcement);
      const label = Element.prototype.closest.call(state.input, "label");
      (label || state.input).insertAdjacentElement("afterend", widget);
      listenOwned(state, grid, "click", (event) => {
        const button = Element.prototype.closest.call(
          event.target,
          "[data-gf-date]",
        );
        if (button && !button.disabled) {
          event.preventDefault();
          select(state, button.getAttribute("data-gf-date"));
        }
      });
      listenOwned(state, grid, "keydown", (event) => onKey(state, event));
    }

    function destroy(state) {
      state.controller.abort();
      if (state.widget) state.widget.remove();
      else state.announcement.remove();
      if (state.input.getAttribute("min") === state.appliedMin) {
        if (state.authoredMin === null) state.input.removeAttribute("min");
        else state.input.setAttribute("min", state.authoredMin);
      }
      states.delete(state.input);
    }
    function make(input) {
      const locale = language(
        input.closest("[lang]")?.getAttribute("lang") ||
          document.documentElement.lang,
      );
      const f = formats(locale);
      const state = {
        input,
        probe: document.createElement("input"),
        locale,
        words: copy[locale],
        cursor: "",
        display: null,
        controller: new AbortController(),
        authoredMin: input.getAttribute("min"),
        appliedMin: input.getAttribute("min"),
        monthFormat: f.month,
        fullFormat: f.full,
        dateFormat: f.date,
        announcement: node("span", "gf-calendar-sr-only"),
      };
      state.announcement.setAttribute("role", "status");
      state.announcement.setAttribute("aria-live", "polite");
      state.announcement.setAttribute("aria-atomic", "true");
      states.set(input, state);
      if (input.getAttribute("data-gf-calendar") === "true") build(state);
      else
        (input.closest("label") || input).insertAdjacentElement(
          "afterend",
          state.announcement,
        );
      listenOwned(state, input, "focus", () => refreshAll());
      for (const type of ["input", "change"])
        listenOwned(state, input, type, () => {
          if (parse(input.value)) {
            state.cursor = input.value;
            state.display = parse(input.value);
          }
          refreshAll();
        });
      return state;
    }
    function syncForms() {
      const owners = new Set(
        Array.from(states.keys(), (input) => input.form).filter(Boolean),
      );
      for (const [form, controller] of forms)
        if (!owners.has(form)) {
          controller.abort();
          forms.delete(form);
        }
      for (const form of owners) {
        if (forms.has(form)) continue;
        const controller = new AbortController();
        forms.set(form, controller);
        const skipped = (submitter) =>
          Element.prototype.hasAttribute.call(form, "novalidate") ||
          !!submitter?.formNoValidate;
        const validate = (event, submitter) => {
          refreshAll();
          if (
            !skipped(submitter) &&
            !HTMLFormElement.prototype.checkValidity.call(form)
          ) {
            event.preventDefault();
            event.stopImmediatePropagation();
            HTMLFormElement.prototype.reportValidity.call(form);
          }
        };
        listen(
          form,
          "click",
          (event) => {
            const target = event.target.closest?.("button,input");
            if (
              target &&
              target.form === form &&
              ["submit", "image"].includes(target.type)
            )
              validate(event, target);
          },
          controller.signal,
          true,
        );
        listen(
          form,
          "keydown",
          (event) => {
            if (
              event.key === "Enter" &&
              event.target.matches?.(
                "input:not([type=button]):not([type=reset])",
              )
            ) {
              const submitter = ["submit", "image"].includes(event.target.type)
                ? event.target
                : Array.from(
                    Object.getOwnPropertyDescriptor(
                      HTMLFormElement.prototype,
                      "elements",
                    ).get.call(form),
                  ).find(
                    (el) =>
                      ["submit", "image"].includes(el.type) && !el.disabled,
                  );
              validate(event, submitter);
            }
          },
          controller.signal,
          true,
        );
        listen(
          form,
          "submit",
          (event) => validate(event, event.submitter),
          controller.signal,
          true,
        );
        listen(
          form,
          "reset",
          (event) => {
            const token = window.setTimeout(() => {
              pending.delete(token);
              if (disposed || event.defaultPrevented) return;
              for (const state of states.values())
                if (state.input.form === form) {
                  state.cursor = "";
                  state.display = null;
                  state.forceClear = true;
                  state.announcement.textContent = "";
                }
              refreshAll();
            }, 0);
            pending.add(token);
          },
          controller.signal,
        );
      }
    }
    function refreshAll(retryCaptcha = false) {
      if (disposed || refreshing) return;
      refreshing = true;
      try {
        const inputs = new Set(queryAll(root, selector));
        if (
          root.nodeType === 1 &&
          Element.prototype.matches.call(root, selector)
        )
          inputs.add(root);
        for (const [input, state] of states)
          if (!inputs.has(input)) destroy(state);
        for (const input of inputs) {
          let state = states.get(input);
          const locale = language(
            input.closest("[lang]")?.getAttribute("lang") ||
              document.documentElement.lang,
          );
          if (
            state &&
            (state.locale !== locale ||
              !!state.widget !==
                (input.getAttribute("data-gf-calendar") === "true"))
          ) {
            destroy(state);
            state = null;
          }
          if (!state) state = make(input);
          refresh(state);
          render(state);
        }
        const widgets = new Set(queryAll(root, "altcha-widget"));
        if (
          root.nodeType === 1 &&
          Element.prototype.matches.call(root, "altcha-widget")
        )
          widgets.add(root);
        for (const [widget, controller] of captchaStates)
          if (!widgets.has(widget)) {
            controller.dispose();
            captchaStates.delete(widget);
          }
        for (const widget of widgets) {
          if (!captchaStates.has(widget))
            captchaStates.set(widget, mountCaptcha(widget));
          else captchaStates.get(widget).refresh(retryCaptcha === true);
        }
        if (!bookingController) bookingController = initBooking(root, "core");
        else bookingController.refresh();
        syncForms();
      } finally {
        refreshing = false;
      }
    }
    const observer = new MutationObserver((records) => {
      if (
        records.some(
          (record) =>
            record.target instanceof Element &&
            (record.target.matches("input,fieldset") ||
              record.attributeName === "lang"),
        )
      )
        refreshAll();
    });
    observer.observe(document.documentElement, {
      subtree: true,
      attributes: true,
      attributeFilter: [
        "min",
        "max",
        "step",
        "value",
        "disabled",
        "readonly",
        "lang",
        "data-gf-calendar",
        "data-gf-date-policy",
        "form",
      ],
    });
    listen(window, "focus", refreshAll);
    listen(document, "visibilitychange", () => {
      if (!document.hidden) refreshAll();
    });
    let lastDay = iso(today());
    const timer = window.setInterval(() => {
      const day = iso(today());
      if (day !== lastDay) {
        lastDay = day;
        refreshAll();
      }
    }, 30000);
    const controller = {
      refresh: () => refreshAll(true),
      dispose() {
        if (disposed) return;
        disposed = true;
        observer.disconnect();
        for (const controller of captchaStates.values()) controller.dispose();
        captchaStates.clear();
        bookingController?.dispose();
        window.clearInterval(timer);
        for (const token of pending) window.clearTimeout(token);
        pending.clear();
        lifetime.abort();
        for (const control of forms.values()) control.abort();
        forms.clear();
        for (const state of states.values()) destroy(state);
        release();
      },
    };
    try {
      refreshAll();
    } catch (error) {
      controller.dispose();
      throw error;
    }
    return controller;
  });
}
