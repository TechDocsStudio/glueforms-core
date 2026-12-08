import {
  parseRules,
  createEngine,
  parseDate,
  addDays,
  civil,
  iso,
  weekday,
} from "./booking-rules.js";
const copy = {
  en: [
    "Choose a date",
    "Choose a time",
    "Previous month",
    "Next month",
    "Choose a date to see its times.",
    "No times match this schedule.",
    "Choose a date and time offered by this schedule.",
    "This schedule needs to be corrected.",
    "The schedule changed. Please choose another time.",
    "No times offered",
    "Clear",
    "min",
    "The business will confirm your request.",
    "Request an appointment",
    "Date",
    "Time",
    "Required",
  ],
  es: [
    "Elige una fecha",
    "Elige una hora",
    "Mes anterior",
    "Mes siguiente",
    "Elige una fecha para ver sus horas.",
    "No hay horas que coincidan con el horario.",
    "Elige una fecha y una hora admitidas por este horario.",
    "Es necesario corregir este horario.",
    "El horario ha cambiado. Elige otra hora.",
    "Sin horas ofrecidas",
    "Borrar",
    "min",
    "El negocio confirmará tu solicitud.",
    "Solicitar una cita",
    "Fecha",
    "Hora",
    "Obligatorio",
  ],
  de: [
    "Datum wählen",
    "Uhrzeit wählen",
    "Vorheriger Monat",
    "Nächster Monat",
    "Wähle ein Datum, um die Zeiten zu sehen.",
    "Keine passenden Zeiten.",
    "Wähle ein angebotenes Datum und eine Uhrzeit.",
    "Dieser Zeitplan muss korrigiert werden.",
    "Der Zeitplan hat sich geändert. Wähle eine andere Zeit.",
    "Keine Zeiten angeboten",
    "Löschen",
    "Min.",
    "Der Anbieter bestätigt deine Anfrage.",
    "Termin anfragen",
    "Datum",
    "Uhrzeit",
    "Erforderlich",
  ],
  fr: [
    "Choisir une date",
    "Choisir une heure",
    "Mois précédent",
    "Mois suivant",
    "Choisissez une date pour voir les horaires.",
    "Aucun horaire ne correspond.",
    "Choisissez une date et une heure proposées.",
    "Ce calendrier doit être corrigé.",
    "Les horaires ont changé. Choisissez une autre heure.",
    "Aucun horaire proposé",
    "Effacer",
    "min",
    "Le professionnel confirmera votre demande.",
    "Demander un rendez-vous",
    "Date",
    "Heure",
    "Obligatoire",
  ],
  it: [
    "Scegli una data",
    "Scegli un orario",
    "Mese precedente",
    "Mese successivo",
    "Scegli una data per vedere gli orari.",
    "Nessun orario corrispondente.",
    "Scegli una data e un orario proposti.",
    "Questo calendario deve essere corretto.",
    "Gli orari sono cambiati. Scegli un altro orario.",
    "Nessun orario disponibile",
    "Cancella",
    "min",
    "L’attività confermerà la richiesta.",
    "Richiedi un appuntamento",
    "Data",
    "Ora",
    "Obbligatorio",
  ],
  pt: [
    "Escolhe uma data",
    "Escolhe uma hora",
    "Mês anterior",
    "Mês seguinte",
    "Escolhe uma data para ver os horários.",
    "Não há horários correspondentes.",
    "Escolhe uma data e uma hora propostas.",
    "É necessário corrigir este horário.",
    "O horário mudou. Escolhe outra hora.",
    "Sem horários disponíveis",
    "Limpar",
    "min",
    "O negócio confirmará o pedido.",
    "Pedir uma marcação",
    "Data",
    "Hora",
    "Obrigatório",
  ],
};
export const bookingLanguage = (value) =>
  Object.hasOwn(
    copy,
    String(value || "en")
      .toLowerCase()
      .split(/[-_]/)[0],
  )
    ? String(value || "en")
        .toLowerCase()
        .split(/[-_]/)[0]
    : "en";
export const bookingCopy = (language) => copy[bookingLanguage(language)];
export const emptyBooking = () => ({ date: "", time: "" });
export function monthShift(value, amount) {
  const d = parseDate(value);
  if (!d) return value;
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + amount);
  d.setUTCDate(
    Math.min(
      day,
      civil(d.getUTCFullYear(), d.getUTCMonth() + 2, 0).getUTCDate(),
    ),
  );
  return iso(d);
}
export function bookingFacts(config, now = Date.now()) {
  const language = bookingLanguage(config.lang),
    words = bookingCopy(language);
  const value = config.value || emptyBooking();
  let rules = null,
    engine = null;
  try {
    rules = parseRules(config.rules);
    engine = createEngine(rules, now);
  } catch {}
  const enabled = !config.disabled,
    editable = enabled && !config.readOnly;
  const complete = !!value.date && !!value.time;
  const valid = !!engine && complete && engine.allows(value.date, value.time);
  let dateError = "",
    timeError = "";
  if (enabled) {
    if (!engine) dateError = words[7];
    else {
      if (value.date && !engine.slots(value.date, true).length)
        dateError = words[6];
      if (value.time && (!value.date || !valid)) timeError = words[6];
      if (!!value.date !== !!value.time)
        value.date ? (timeError = words[6]) : (dateError = words[6]);
      if (config.required && !value.date) dateError = words[6];
      if (config.required && !value.time) timeError = words[6];
    }
  }
  return {
    ...config,
    value,
    language,
    words,
    rules,
    engine,
    valid,
    editable,
    dateError,
    timeError,
  };
}
/** Shared state transitions. Adapters own native/React values and render their own markup. */
export function createBookingModel({
  read,
  commit,
  notify,
  now = () => Date.now(),
}) {
  let facts,
    wasValid = false,
    selectionZone = null,
    lastConstraint = null,
    lastConstraintValue = null,
    lastDate = null,
    display = "",
    cursor = "",
    announcement = "",
    validationAttempted = false;
  let disposed = false;
  function clamp(date, engine) {
    return engine && !engine.empty
      ? date < engine.min
        ? engine.min
        : date > engine.max
          ? engine.max
          : date
      : date;
  }
  function snapshot() {
    return {
      ...facts,
      display,
      cursor,
      announcement,
      selectionZone,
      validationAttempted,
    };
  }
  function refresh(reason = "clock") {
    if (disposed) return;
    if (reason === "input" || reason === "reset") validationAttempted = false;
    let next = bookingFacts(read(), now());
    if (
      lastConstraint !== null &&
      JSON.stringify(next.value) !== lastConstraintValue
    )
      lastConstraint = null;
    const zone = next.rules?.timeZone;
    if (selectionZone === null && zone) selectionZone = zone;
    const zoneChanged = !!zone && zone !== selectionZone;
    if (
      next.editable &&
      ((zoneChanged && (next.value.date || next.value.time)) ||
        ((wasValid || lastConstraint !== null) &&
          next.engine &&
          !next.valid &&
          reason !== "input" &&
          reason !== "reset"))
    ) {
      const key = JSON.stringify([next.rules, next.value]);
      if (key !== lastConstraint) {
        lastConstraint = key;
        lastConstraintValue = JSON.stringify(next.value);
        const value = zoneChanged
          ? emptyBooking()
          : {
              date: next.engine.slots(next.value.date, true).length
                ? next.value.date
                : "",
              time: "",
            };
        commit(value, "constraint");
        announcement = next.words[8];
        next = bookingFacts(read(), now());
        if (JSON.stringify(next.value) !== lastConstraintValue)
          lastConstraint = null;
      }
    } else if (
      next.valid ||
      JSON.stringify([next.rules, next.value]) !== lastConstraint
    )
      lastConstraint = null;
    if (zoneChanged) {
      if (!next.value.date && !next.value.time) selectionZone = zone;
      else if (!next.disabled) next.dateError = next.words[6];
    }
    if (next.valid || next.editable) wasValid = next.valid;
    facts = next;
    const engine = next.engine;
    if (
      engine &&
      !engine.empty &&
      next.value.date !== lastDate &&
      parseDate(next.value.date)
    ) {
      cursor = clamp(next.value.date, engine);
      display = cursor.slice(0, 7) + "-01";
    }
    lastDate = next.value.date;
    if (engine && !engine.empty) {
      if (!display) {
        cursor = clamp(
          parseDate(next.value.date) ? next.value.date : engine.min,
          engine,
        );
        display = cursor.slice(0, 7) + "-01";
      }
      cursor = clamp(cursor, engine);
      if (
        display.slice(0, 7) < engine.min.slice(0, 7) ||
        display.slice(0, 7) > engine.max.slice(0, 7)
      )
        display = cursor.slice(0, 7) + "-01";
    }
    notify(snapshot());
  }
  function choose(value, reason) {
    if (disposed || !facts?.editable) return;
    lastConstraint = null;
    validationAttempted = false;
    commit(value, reason);
    const actual = read().value || emptyBooking();
    announcement =
      actual.date && actual.time
        ? actual.date + " · " + actual.time
        : actual.date
          ? facts.words[1]
          : facts.words[10];
    refresh("input");
  }
  const api = {
    refresh,
    snapshot,
    reportInvalid() {
      if (disposed || validationAttempted) return false;
      validationAttempted = true;
      announcement = facts.dateError || facts.timeError || facts.words[6];
      notify(snapshot());
      return true;
    },
    selectDate(date) {
      if (
        date !== facts?.value.date &&
        facts?.engine?.slots(date, true).length
      ) {
        cursor = date;
        choose({ date, time: "" }, "selection");
      }
    },
    selectTime(time) {
      if (facts?.engine?.allows(facts.value.date, time))
        choose({ ...facts.value, time }, "selection");
    },
    clear() {
      choose(emptyBooking(), "clear");
    },
    move(key, shift = false) {
      if (!facts?.engine || facts.engine.empty || !facts.editable) return null;
      const offsets = {
        ArrowLeft: -1,
        ArrowRight: 1,
        ArrowUp: -7,
        ArrowDown: 7,
        Home: 1 - weekday(cursor),
        End: 7 - weekday(cursor),
      };
      let next = Object.hasOwn(offsets, key)
        ? addDays(cursor, offsets[key])
        : key === "PageUp"
          ? monthShift(cursor, shift ? -12 : -1)
          : key === "PageDown"
            ? monthShift(cursor, shift ? 12 : 1)
            : null;
      if (!next) return null;
      next = clamp(next, facts.engine);
      cursor = next;
      display = next.slice(0, 7) + "-01";
      notify(snapshot());
      return next;
    },
    navigate(amount) {
      if (!facts?.editable) return;
      const next = clamp(monthShift(cursor, amount), facts.engine);
      cursor = next;
      display = next.slice(0, 7) + "-01";
      notify(snapshot());
    },
    focus(date) {
      cursor = date;
    },
    dispose() {
      disposed = true;
    },
  };
  return api;
}
export function bookingView(state, h, model, focus) {
  if (!state) return null;
  const { words, engine, editable, value, language, rules, display, cursor } =
    state;
  const errorText = !engine
    ? words[7]
    : state.announcement === words[8]
      ? words[8]
      : state.dateError || state.timeError;
  const showError =
    !!errorText &&
    (!engine ||
      state.validationAttempted ||
      state.announcement === words[8] ||
      (value.date && !engine.slots(value.date, true).length) ||
      !!value.time);
  const errorId = state.errorId;
  const dateFormat = new Intl.DateTimeFormat(language, {
    timeZone: "UTC",
    dateStyle: "full",
  });
  const monthFormat = new Intl.DateTimeFormat(language, {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
  const icon = (direction) =>
    h(
      "svg",
      {
        viewBox: "0 0 24 24",
        width: 18,
        height: 18,
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true",
      },
      h("path", { d: direction < 0 ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6" }),
    );
  let calendar = null;
  if (engine && !engine.empty && display) {
    const first = parseDate(display),
      days = civil(
        first.getUTCFullYear(),
        first.getUTCMonth() + 2,
        0,
      ).getUTCDate(),
      start = weekday(display) - 1;
    const cells = [];
    for (let i = 0; i < Math.ceil((start + days) / 7) * 7; i++) {
      const day = i - start + 1;
      if (day < 1 || day > days) {
        cells.push(h("div", { role: "gridcell", key: "empty" + i }));
        continue;
      }
      const date = display.slice(0, 8) + String(day).padStart(2, "0"),
        available = !!engine.slots(date, true).length;
      cells.push(
        h(
          "div",
          { role: "gridcell", key: date },
          h(
            "button",
            {
              type: "button",
              "data-gf-booking-day": date,
              tabIndex: date === cursor ? 0 : -1,
              disabled: !editable,
              "aria-disabled": !available || !editable,
              "aria-label":
                dateFormat.format(parseDate(date)) +
                (!available ? " · " + words[9] : ""),
              "aria-pressed": value.date === date,
              onFocus: () => model.focus(date),
              onClick: () => model.selectDate(date),
              onKeyDown: (event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  return;
                }
                const target = model.move(event.key, event.shiftKey);
                if (target) {
                  event.preventDefault();
                  focus("day", target);
                }
              },
            },
            day,
          ),
        ),
      );
    }
    const rows = [];
    for (let i = 0; i < cells.length; i += 7)
      rows.push(
        h("div", { role: "row", key: "row" + i }, ...cells.slice(i, i + 7)),
      );
    const week = Array.from({ length: 7 }, (_, i) =>
      h(
        "span",
        { key: i, role: "columnheader" },
        new Intl.DateTimeFormat(language, {
          timeZone: "UTC",
          weekday: "short",
        }).format(civil(2024, 1, 1 + i)),
      ),
    );
    calendar = h(
      "section",
      {
        className: "gf-booking-calendar",
        "aria-label": words[0] + (state.required ? " · " + words[16] : ""),
      },
      h(
        "div",
        { className: "gf-booking-nav" },
        h(
          "button",
          {
            type: "button",
            "aria-label": words[2],
            "data-gf-booking-action": "previous",
            disabled:
              !editable || display.slice(0, 7) <= engine.min.slice(0, 7),
            onClick: () => model.navigate(-1),
          },
          icon(-1),
        ),
        h("strong", {}, monthFormat.format(first)),
        h(
          "button",
          {
            type: "button",
            "aria-label": words[3],
            "data-gf-booking-action": "next",
            disabled:
              !editable || display.slice(0, 7) >= engine.max.slice(0, 7),
            onClick: () => model.navigate(1),
          },
          icon(1),
        ),
      ),
      h(
        "div",
        {
          role: "grid",
          "aria-label": words[0],
          "aria-describedby": showError ? errorId : undefined,
          "aria-invalid": showError && !!state.dateError,
        },
        h("div", { role: "row" }, ...week),
        ...rows,
      ),
    );
  }
  const slots = engine?.slots(value.date) || [];
  const current = Math.max(
    0,
    slots.findIndex((slot) => slot.time === value.time),
  );
  const timeView = h(
    "section",
    { className: "gf-booking-times", "aria-label": words[1] },
    h("strong", {}, words[1]),
    slots.length
      ? h(
          "div",
          {
            role: "radiogroup",
            "aria-required": !!state.required,
            "aria-label": words[1],
            "aria-describedby": showError ? errorId : undefined,
            "aria-invalid": showError && !!state.timeError,
          },
          ...slots.map((slot, i) =>
            h(
              "button",
              {
                type: "button",
                key: slot.time,
                role: "radio",
                "data-gf-booking-slot": slot.time,
                "aria-checked": slot.time === value.time,
                tabIndex: i === current ? 0 : -1,
                disabled: !editable,
                onClick: () => model.selectTime(slot.time),
                onKeyDown: (event) => {
                  let next = ["ArrowRight", "ArrowDown"].includes(event.key)
                    ? (i + 1) % slots.length
                    : ["ArrowLeft", "ArrowUp"].includes(event.key)
                      ? (i + slots.length - 1) % slots.length
                      : event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? slots.length - 1
                          : null;
                  if (next !== null) {
                    event.preventDefault();
                    model.selectTime(slots[next].time);
                    focus("slot", slots[next].time);
                  }
                },
              },
              slot.time,
            ),
          ),
        )
      : h("p", {}, value.date ? words[5] : words[4]),
  );
  return h(
    "div",
    { className: "gf-booking-ui" },
    !engine
      ? null
      : engine.empty
        ? h("p", {}, words[5])
        : h("div", { className: "gf-booking-picker" }, calendar, timeView),
    h(
      "div",
      { className: "gf-booking-summary" },
      h(
        "span",
        {},
        value.date
          ? value.date + (value.time ? " · " + value.time : "") + " · "
          : "",
      ),
      rules
        ? h(
            "span",
            {},
            rules.timeZone + " · " + rules.durationMinutes + " " + words[11],
          )
        : null,
      h(
        "button",
        {
          type: "button",
          disabled: !editable || (!value.date && !value.time),
          onClick: () => model.clear(),
          "data-gf-booking-action": "clear",
        },
        words[10],
      ),
    ),
    showError
      ? h(
          "p",
          {
            className: "gf-booking-error",
            id: errorId,
            tabIndex: -1,
            "data-gf-booking-error": "true",
          },
          errorText,
        )
      : null,
    h(
      "span",
      {
        className: "gf-booking-sr-only",
        role: "status",
        "aria-live": "polite",
      },
      state.announcement,
    ),
  );
}
