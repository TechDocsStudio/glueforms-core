const DAY = 86400000;
const pad = (n) => String(n).padStart(2, "0");
function civil(y, m, d) {
  const result = new Date(0);
  result.setUTCHours(0, 0, 0, 0);
  result.setUTCFullYear(y, m - 1, d);
  return result;
}
function iso(date) {
  return (
    String(date.getUTCFullYear()).padStart(4, "0") +
    "-" +
    pad(date.getUTCMonth() + 1) +
    "-" +
    pad(date.getUTCDate())
  );
}
function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return null;
  const [y, m, d] = value.split("-").map(Number);
  if (y < 1 || y > 9999) return null;
  const result = civil(y, m, d);
  return iso(result) === value ? result : null;
}
function addDays(value, days) {
  const date = parseDate(value);
  if (!date) throw new Error("Invalid date.");
  date.setUTCDate(date.getUTCDate() + days);
  return iso(date);
}
function weekday(value) {
  return parseDate(value).getUTCDay() || 7;
}
function minutes(value, end = false) {
  if (end && value === "24:00") return 1440;
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
    ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
    : NaN;
}
function clock(value) {
  return pad(Math.floor(value / 60)) + ":" + pad(value % 60);
}
const formatters = new Map(),
  offsetCache = new Map(),
  resolveCache = new Map();
function formatter(zone) {
  if (!formatters.has(zone))
    formatters.set(
      zone,
      new Intl.DateTimeFormat("en-CA-u-ca-gregory-nu-latn", {
        timeZone: zone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }),
    );
  return formatters.get(zone);
}
function parts(instant, zone) {
  const p = {};
  for (const item of formatter(zone).formatToParts(new Date(instant)))
    if (item.type !== "literal") p[item.type] = item.value;
  return {
    date: p.year.padStart(4, "0") + "-" + p.month + "-" + p.day,
    time: p.hour + ":" + p.minute,
    second: Number(p.second),
  };
}
function businessDate(instant, zone) {
  return parts(instant, zone).date;
}
function offsets(date, zone) {
  const key = zone + "|" + date;
  if (offsetCache.has(key)) return offsetCache.get(key);
  const base = parseDate(date).getTime(),
    values = new Set();
  // Sample both sides of any civil-day transition, then verify every inverse exactly.
  for (let h = -36; h <= 36; h += 6) {
    const instant = base + h * 3600000,
      p = parts(instant, zone);
    values.add(
      parseDate(p.date).getTime() +
        minutes(p.time) * 60000 +
        p.second * 1000 -
        instant,
    );
  }
  if (offsetCache.size >= 800) offsetCache.clear();
  offsetCache.set(key, [...values]);
  return [...values];
}
function resolveCivil(date, minute, zone) {
  if (minute === 1440) {
    date = addDays(date, 1);
    minute = 0;
  }
  if (!parseDate(date)) return null;
  const key = zone + "|" + date + "|" + minute;
  if (resolveCache.has(key)) return resolveCache.get(key);
  const wanted = clock(minute),
    base = parseDate(date).getTime() + minute * 60000,
    matches = [];
  for (const offset of offsets(date, zone)) {
    const instant = base - offset,
      p = parts(instant, zone);
    if (p.date === date && p.time === wanted && p.second === 0)
      matches.push(instant);
  }
  const unique = [...new Set(matches)];
  const result = unique.length === 1 ? unique[0] : null;
  if (resolveCache.size >= 20000) resolveCache.clear();
  resolveCache.set(key, result);
  return result;
}
const requiredKeys = [
  "version",
  "timeZone",
  "durationMinutes",
  "stepMinutes",
  "leadTimeMinutes",
  "horizonDays",
  "weekly",
  "exceptions",
];
function validateRules(input) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new Error("Rules must be an object.");
  const encoded = JSON.stringify(input);
  if (new TextEncoder().encode(encoded).length > 16384)
    throw new Error("Rules exceed 16 KiB.");
  if (
    requiredKeys.some((key) => !Object.hasOwn(input, key)) ||
    Object.keys(input).some(
      (key) => ![...requiredKeys, "minDate", "maxDate"].includes(key),
    )
  )
    throw new Error("Rules contain missing or unknown properties.");
  if (input.version !== 1) throw new Error("Unsupported rules version.");
  const limits = {
    durationMinutes: [1, 1440],
    stepMinutes: [1, 1440],
    leadTimeMinutes: [0, 525600],
    horizonDays: [0, 365],
  };
  for (const [key, [min, max]] of Object.entries(limits))
    if (!Number.isInteger(input[key]) || input[key] < min || input[key] > max)
      throw new Error(key + ": value outside its allowed range.");
  if (
    typeof input.timeZone !== "string" ||
    !/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(input.timeZone)
  )
    throw new Error("Use a named IANA time zone.");
  try {
    formatter(input.timeZone);
  } catch {
    throw new Error("The time zone is not supported by this environment.");
  }
  for (const key of ["minDate", "maxDate"])
    if (Object.hasOwn(input, key) && !parseDate(input[key]))
      throw new Error("Date bounds must contain valid Gregorian dates.");
  if (input.minDate && input.maxDate && input.minDate > input.maxDate)
    throw new Error("minDate must not exceed maxDate.");
  function intervals(rows) {
    if (!Array.isArray(rows) || rows.length > 8)
      throw new Error("A day may contain at most eight intervals.");
    let previousEnd = -1,
      count = 0;
    for (const row of rows) {
      if (!Array.isArray(row) || row.length !== 2)
        throw new Error("Each interval needs exactly a start and end.");
      const start = minutes(row[0]),
        end = minutes(row[1], true);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end)
        throw new Error(
          "Use HH:mm with an end after the start. Midnight may end at 24:00.",
        );
      if (start < previousEnd)
        throw new Error("Intervals must be sorted without overlaps.");
      previousEnd = end;
      count += Math.max(
        0,
        Math.floor((end - start - input.durationMinutes) / input.stepMinutes) +
          1,
      );
    }
    if (count > 1440) throw new Error("Too many candidate starts in one day.");
  }
  if (
    !input.weekly ||
    Array.isArray(input.weekly) ||
    typeof input.weekly !== "object" ||
    Object.keys(input.weekly).sort().join(",") !== "1,2,3,4,5,6,7"
  )
    throw new Error("Weekly rules need exactly the seven weekday keys.");
  Object.values(input.weekly).forEach(intervals);
  if (
    !input.exceptions ||
    typeof input.exceptions !== "object" ||
    Array.isArray(input.exceptions) ||
    Object.keys(input.exceptions).length > 100
  )
    throw new Error("Rules may contain at most 100 exceptions.");
  for (const [date, rows] of Object.entries(input.exceptions)) {
    if (!parseDate(date))
      throw new Error("An exception has an invalid Gregorian date.");
    intervals(rows);
  }
  return input;
}
function createEngine(rules, now = Date.now()) {
  validateRules(rules);
  if (!Number.isFinite(now)) throw new Error("Invalid clock instant.");
  const today = businessDate(now, rules.timeZone),
    min = rules.minDate && rules.minDate > today ? rules.minDate : today;
  let max = addDays(today, rules.horizonDays);
  if (!parseDate(max)) max = "9999-12-31";
  if (rules.maxDate && rules.maxDate < max) max = rules.maxDate;
  const cutoff = now + rules.leadTimeMinutes * 60000;
  function slots(date, firstOnly = false) {
    if (!parseDate(date) || date < min || date > max) return [];
    const rows = Object.hasOwn(rules.exceptions, date)
      ? rules.exceptions[date]
      : rules.weekly[weekday(date)];
    const result = [];
    for (const [from, to] of rows)
      for (
        let minute = minutes(from), end = minutes(to, true);
        minute + rules.durationMinutes <= end;
        minute += rules.stepMinutes
      ) {
        const instant = resolveCivil(date, minute, rules.timeZone);
        if (instant === null || instant < cutoff) continue;
        const finish = resolveCivil(
          date,
          minute + rules.durationMinutes,
          rules.timeZone,
        );
        if (
          finish === null ||
          finish - instant !== rules.durationMinutes * 60000
        )
          continue;
        result.push({ time: clock(minute), instant, end: finish });
        if (firstOnly) return result;
      }
    return result.sort((a, b) => a.instant - b.instant);
  }
  return {
    today,
    min,
    max,
    empty: min > max,
    slots,
    allows(date, time) {
      return slots(date).some((slot) => slot.time === time);
    },
  };
}
export function parseRules(value) {
  if (typeof value !== "string") validateRules(value);
  const encoded = typeof value === "string" ? value : JSON.stringify(value);
  if (
    typeof encoded !== "string" ||
    new TextEncoder().encode(encoded).length > 16384
  )
    throw new Error("Booking rules must fit within 16 KiB.");
  const rules = JSON.parse(encoded);
  validateRules(rules);
  return rules;
}
export {
  civil,
  iso,
  parseDate,
  addDays,
  weekday,
  minutes,
  clock,
  businessDate,
  resolveCivil,
  createEngine,
  validateRules,
};
