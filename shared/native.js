import { inBounds } from "./dates.js";
// The browser owns date step parsing and rounding. A detached, writable probe
// preserves those rules without changing the successful form control.
export function nativeSelectable(probe, value, range, step, defaultValue) {
  if (!inBounds(value, range)) return false;
  probe.type = "date";
  for (const [name, candidate] of Object.entries({
    min: range.min || "",
    step: step ?? "",
    value: defaultValue ?? "",
  })) {
    const text = String(candidate);
    if (probe.getAttribute(name) !== text) probe.setAttribute(name, text);
  }
  probe.value = value;
  return !probe.validity.stepMismatch;
}
