import { createBookingModel, bookingView } from "./booking-model.js";
const registryKey = Symbol.for("glueforms.public.booking.ownership");
const selector = 'fieldset[data-gf-booking="true"]';
function registry(document) {
  let record = document[registryKey];
  if (record && record.version !== "0.4.0")
    throw new Error(
      "An incompatible GlueForms booking runtime owns this document.",
    );
  if (!record) {
    record = { version: "0.4.0", roots: new Map(), fields: new Map() };
    Object.defineProperty(document, registryKey, {
      value: record,
      configurable: true,
    });
  }
  return record;
}
export function claimBooking(field, kind) {
  const record = registry(field.ownerDocument);
  if (record.fields.has(field))
    throw new Error("This booking field already has an owner.");
  record.fields.set(field, kind);
  return () => {
    record.fields.delete(field);
    if (!record.fields.size && !record.roots.size)
      delete field.ownerDocument[registryKey];
  };
}
/** Native constraint validation still decides whether the form can submit. */
export function isFirstBookingInvalid(input) {
  if (!input.willValidate) return false;
  const form = input.form;
  if (!form) return true;
  const window = input.ownerDocument.defaultView;
  const elements = Object.getOwnPropertyDescriptor(
    window.HTMLFormElement.prototype,
    "elements",
  ).get.call(form);
  return (
    [...elements].find((node) => node.willValidate && !node.validity.valid) ===
    input
  );
}
export function focusBookingInvalid(field, kind) {
  const selector =
    kind === "time"
      ? '[role="radio"][tabindex="0"]:not(:disabled)'
      : '[role="grid"] [tabindex="0"]:not(:disabled)';
  const target =
    field.querySelector(selector) ||
    field.querySelector('[role="grid"] [tabindex="0"]:not(:disabled)') ||
    field.querySelector('[data-gf-booking-error="true"]');
  target?.focus();
}
function mountBooking(field) {
  const document = field.ownerDocument,
    window = document.defaultView;
  const query = (pattern) =>
    window.Element.prototype.querySelector.call(field, pattern);
  const date = query('input[type="date"][data-gf-booking-date="true"]'),
    time = query('input[type="time"][data-gf-booking-time="true"]'),
    zone = query('input[type="hidden"][data-gf-booking-timezone="true"]');
  if (!date || !time || !zone)
    throw new Error(
      "Booking requires native date, time and time-zone controls.",
    );
  const manual = date.closest(".gf-booking-manual");
  const manualOwned = manual && field.contains(manual) ? manual : null;
  const manualWasHidden = manualOwned?.hidden;
  const record = registry(document);
  let errorId = (field.id || "gf-booking") + "-booking-error";
  while (document.getElementById(errorId)) {
    record.sequence = (record.sequence || 0) + 1;
    errorId = "gf-booking-error-" + record.sequence;
  }
  const release = claimBooking(field, "core"),
    life = new window.AbortController();
  const original = {
    min: date.getAttribute("min"),
    max: date.getAttribute("max"),
    enhanced: field.getAttribute("data-gf-booking-enhanced"),
    zoneDisabled: zone.disabled,
    dateMessage: date.validity.customError ? date.validationMessage : "",
    timeMessage: time.validity.customError ? time.validationMessage : "",
    dateAria: date.getAttribute("aria-invalid"),
    timeAria: time.getAttribute("aria-invalid"),
  };
  const ui = document.createElement("div");
  ui.className = "gf-booking-enhancement";
  if (manualOwned) field.insertBefore(ui, manualOwned);
  else field.append(ui);
  field.setAttribute("data-gf-booking-enhanced", "true");
  if (manualOwned) manualOwned.hidden = true;
  let disposed = false,
    changing = false,
    lastDate = date.value;
  const pending = new Set();
  const listen = (target, type, fn, capture = false) =>
    window.EventTarget.prototype.addEventListener.call(target, type, fn, {
      signal: life.signal,
      capture,
    });
  const restore = (node, key, value) =>
    value === null ? node.removeAttribute(key) : node.setAttribute(key, value);
  const focus = (kind, value) => {
    const node = [
      ...ui.querySelectorAll("[data-gf-booking-" + kind + "]"),
    ].find((item) => item.getAttribute("data-gf-booking-" + kind) === value);
    (
      (node && !node.disabled ? node : null) ||
      ui.querySelector('[role="grid"] [tabindex="0"]') ||
      ui.querySelector('[data-gf-booking-error="true"]')
    )?.focus();
  };
  function h(tag, props, ...children) {
    const svg = ["svg", "path"].includes(tag),
      node = svg
        ? document.createElementNS("http://www.w3.org/2000/svg", tag)
        : document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (key === "key" || value === null || value === undefined) continue;
      if (key.startsWith("on"))
        node.addEventListener(key.slice(2).toLowerCase(), value);
      else if (key === "className") node.setAttribute("class", value);
      else if (key === "disabled") node.disabled = !!value;
      else
        node.setAttribute(
          {
            tabIndex: "tabindex",
            strokeWidth: "stroke-width",
            strokeLinecap: "stroke-linecap",
            strokeLinejoin: "stroke-linejoin",
          }[key] || key,
          String(value),
        );
    }
    for (const child of children.flat(Infinity))
      if (child !== null && child !== undefined && child !== false)
        node.append(
          typeof child === "object"
            ? child
            : document.createTextNode(String(child)),
        );
    return node;
  }
  const model = createBookingModel({
    read: () => ({
      rules: field.getAttribute("data-gf-booking-rules"),
      errorId,
      value: { date: date.value, time: time.value },
      required: date.required || time.required,
      disabled: date.matches(":disabled") || time.matches(":disabled"),
      readOnly: date.readOnly || time.readOnly,
      lang: field.closest("[lang]")?.getAttribute("lang") || "en",
    }),
    commit(value, reason) {
      changing = true;
      for (const [node, next] of [
        [date, value.date],
        [time, value.time],
      ])
        if (node.value !== next) {
          node.value = next;
          node.dispatchEvent(new window.Event("input", { bubbles: true }));
          node.dispatchEvent(new window.Event("change", { bubbles: true }));
        }
      lastDate = date.value;
      changing = false;
      field.dispatchEvent(
        new window.CustomEvent("gf-booking-change", {
          bubbles: true,
          detail: { value: value.date && value.time ? value : null, reason },
        }),
      );
    },
    notify(state) {
      if (disposed) return;
      const active = ui.contains(document.activeElement)
          ? document.activeElement
          : null,
        focusedDay = active?.getAttribute("data-gf-booking-day"),
        focusedSlot = active?.getAttribute("data-gf-booking-slot"),
        focusedAction = active?.getAttribute("data-gf-booking-action"),
        focusedError = active?.getAttribute("data-gf-booking-error");
      date.setCustomValidity(state.dateError);
      time.setCustomValidity(state.timeError);
      if (state.disabled) {
        date.removeAttribute("aria-invalid");
        time.removeAttribute("aria-invalid");
      } else {
        date.setAttribute(
          "aria-invalid",
          String(!!state.dateError || (!date.readOnly && !date.validity.valid)),
        );
        time.setAttribute(
          "aria-invalid",
          String(!!state.timeError || (!time.readOnly && !time.validity.valid)),
        );
      }
      if (state.engine) {
        if (date.min !== state.engine.min) date.min = state.engine.min;
        if (date.max !== state.engine.max) date.max = state.engine.max;
      } else {
        restore(date, "min", original.min);
        restore(date, "max", original.max);
      }
      if (zone.disabled !== (original.zoneDisabled || state.disabled))
        zone.disabled = original.zoneDisabled || state.disabled;
      // A readonly or disabled existing request keeps its original business-zone value.
      if (
        state.rules &&
        ((!state.value.date && !state.value.time) || state.editable)
      )
        if (zone.value !== state.rules.timeZone)
          zone.value = state.rules.timeZone;
      ui.replaceChildren(bookingView(state, h, model, focus));
      if (focusedDay) focus("day", focusedDay);
      else if (focusedSlot) focus("slot", focusedSlot);
      else if (focusedAction) focus("action", focusedAction);
      else if (focusedError) focus("error", focusedError);
    },
  });
  function input(event) {
    if (changing) return;
    if (event.target === date && date.value !== lastDate) {
      lastDate = date.value;
      if (time.value) {
        changing = true;
        time.value = "";
        time.dispatchEvent(new window.Event("input", { bubbles: true }));
        time.dispatchEvent(new window.Event("change", { bubbles: true }));
        changing = false;
      }
    }
    model.refresh("input");
  }
  listen(date, "input", input);
  listen(date, "change", input);
  listen(time, "input", input);
  listen(time, "change", input);
  for (const node of [date, time])
    listen(
      node,
      "invalid",
      (event) => {
        event.preventDefault();
        const first = isFirstBookingInvalid(node);
        model.reportInvalid();
        if (first) {
          const token = window.setTimeout(() => {
            pending.delete(token);
            if (!disposed && node.isConnected && isFirstBookingInvalid(node))
              focusBookingInvalid(field, node === time ? "time" : "date");
          }, 0);
          pending.add(token);
        }
      },
      true,
    );
  let form = null,
    formLife = null;
  function refresh(reason = "clock") {
    const current = window.Element.prototype.closest.call(field, "form");
    if (current !== form) {
      formLife?.abort();
      form = current;
      if (form) {
        formLife = new window.AbortController();
        window.EventTarget.prototype.addEventListener.call(
          form,
          "reset",
          (event) => {
            const token = window.setTimeout(() => {
              pending.delete(token);
              if (!disposed && !event.defaultPrevented) {
                lastDate = date.value;
                model.refresh("reset");
              }
            }, 0);
            pending.add(token);
          },
          { signal: formLife.signal },
        );
      }
    }
    model.refresh(reason);
  }
  refresh();
  return {
    refresh,
    dispose() {
      if (disposed) return;
      disposed = true;
      model.dispose();
      life.abort();
      formLife?.abort();
      for (const timer of pending) window.clearTimeout(timer);
      ui.remove();
      if (manualOwned) manualOwned.hidden = manualWasHidden;
      restore(field, "data-gf-booking-enhanced", original.enhanced);
      restore(date, "min", original.min);
      restore(date, "max", original.max);
      restore(date, "aria-invalid", original.dateAria);
      restore(time, "aria-invalid", original.timeAria);
      date.setCustomValidity(original.dateMessage);
      time.setCustomValidity(original.timeMessage);
      zone.disabled = original.zoneDisabled;
      release();
    },
  };
}
export function initBooking(root, owner = "standalone") {
  const document = root?.nodeType === 9 ? root : root?.ownerDocument,
    window = document?.defaultView;
  if (
    !window ||
    !(root instanceof window.Document || root instanceof window.Element)
  )
    throw new TypeError("Booking init requires a Document or Element.");
  const record = registry(document);
  if (record.roots.has(root)) {
    const existing = record.roots.get(root);
    if (existing.owner !== owner)
      throw new Error(
        "Do not mix Core and standalone Booking ownership on this root.",
      );
    return existing.controller;
  }
  for (const other of record.roots.keys())
    if (
      window.Node.prototype.contains.call(root, other) ||
      window.Node.prototype.contains.call(other, root)
    )
      throw new Error("Booking roots overlap. Dispose the earlier root first.");
  let disposed = false,
    refreshing = false;
  const states = new Map(),
    life = new window.AbortController();
  const query = () => [
    ...(root === document
      ? window.Document.prototype.querySelectorAll
      : window.Element.prototype.querySelectorAll
    ).call(root, selector),
    ...(root.nodeType === 1 && root.matches(selector) ? [root] : []),
  ];
  function refresh() {
    if (disposed || refreshing) return;
    refreshing = true;
    try {
      const fields = new Set(query());
      for (const [field, state] of states)
        if (!fields.has(field)) {
          state.dispose();
          states.delete(field);
        }
      for (const field of fields) {
        if (!states.has(field)) states.set(field, mountBooking(field));
        else states.get(field).refresh();
      }
    } finally {
      refreshing = false;
    }
  }
  const observer = new window.MutationObserver(refresh);
  observer.observe(root, {
    subtree: true,
    attributes: true,
    attributeFilter: [
      "data-gf-booking-rules",
      "disabled",
      "readonly",
      "required",
      "lang",
    ],
  });
  const listen = (target, type) =>
    window.EventTarget.prototype.addEventListener.call(target, type, refresh, {
      signal: life.signal,
      capture: false,
    });
  listen(window, "focus");
  listen(document, "visibilitychange");
  const timer = window.setInterval(refresh, 60000);
  const controller = {
    refresh,
    dispose() {
      if (disposed) return;
      disposed = true;
      observer.disconnect();
      window.clearInterval(timer);
      life.abort();
      for (const state of states.values()) state.dispose();
      states.clear();
      record.roots.delete(root);
      if (!record.roots.size && !record.fields.size)
        delete document[registryKey];
    },
  };
  record.roots.set(root, { owner, controller });
  try {
    refresh();
  } catch (error) {
    controller.dispose();
    throw error;
  }
  return controller;
}
