export const copy = {
  en: [
    "Previous month",
    "Next month",
    "Previous year",
    "Next year",
    "Clear",
    "Any date",
    "Today and future dates",
    "From tomorrow",
    "No date selected",
    "Selected: ",
    "The previous date is no longer available and has been cleared. Choose another date.",
    "Choose a date",
  ],
  es: [
    "Mes anterior",
    "Mes siguiente",
    "Año anterior",
    "Año siguiente",
    "Borrar",
    "Cualquier fecha",
    "Hoy y fechas futuras",
    "A partir de mañana",
    "Aún no has elegido una fecha",
    "Seleccionado: ",
    "La fecha anterior ya no está permitida y se ha borrado. Elige otra fecha.",
    "Elige una fecha",
  ],
  de: [
    "Vorheriger Monat",
    "Nächster Monat",
    "Vorheriges Jahr",
    "Nächstes Jahr",
    "Löschen",
    "Beliebiges Datum",
    "Heute und zukünftige Daten",
    "Ab morgen",
    "Kein Datum ausgewählt",
    "Ausgewählt: ",
    "Das bisherige Datum ist nicht mehr verfügbar und wurde gelöscht. Wähle ein anderes Datum.",
    "Datum auswählen",
  ],
  pt: [
    "Mês anterior",
    "Mês seguinte",
    "Ano anterior",
    "Ano seguinte",
    "Limpar",
    "Qualquer data",
    "Hoje e datas futuras",
    "A partir de amanhã",
    "Nenhuma data selecionada",
    "Selecionado: ",
    "A data anterior já não está disponível e foi apagada. Escolha outra data.",
    "Escolha uma data",
  ],
  it: [
    "Mese precedente",
    "Mese successivo",
    "Anno precedente",
    "Anno successivo",
    "Cancella",
    "Qualsiasi data",
    "Oggi e date future",
    "Da domani",
    "Nessuna data selezionata",
    "Selezionato: ",
    "La data precedente non è più disponibile ed è stata cancellata. Scegli un’altra data.",
    "Scegli una data",
  ],
  fr: [
    "Mois précédent",
    "Mois suivant",
    "Année précédente",
    "Année suivante",
    "Effacer",
    "Toutes les dates",
    "Aujourd’hui et dates futures",
    "À partir de demain",
    "Aucune date sélectionnée",
    "Sélection : ",
    "La date précédente n’est plus disponible et a été effacée. Choisissez une autre date.",
    "Choisir une date",
  ],
};
export function civil(year, month, day) {
  const date = new Date(2000, 0, 1, 12);
  date.setFullYear(year, month, day);
  return date;
}
export function iso(date) {
  return (
    String(date.getFullYear()).padStart(4, "0") +
    "-" +
    String(date.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(date.getDate()).padStart(2, "0")
  );
}
export function parse(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1 || year > 9999) return null;
  const date = civil(year, month - 1, day);
  return iso(date) === value ? date : null;
}
export function today() {
  const n = new Date();
  return civil(n.getFullYear(), n.getMonth(), n.getDate());
}
export function bounds(min, max, policy, day = today()) {
  let lower = parse(min) ? min : "";
  const upper = parse(max) ? max : "";
  if (policy === "today" || policy === "tomorrow") {
    const relative = iso(
      civil(
        day.getFullYear(),
        day.getMonth(),
        day.getDate() + (policy === "tomorrow" ? 1 : 0),
      ),
    );
    if (relative > lower) lower = relative;
  }
  return {
    min: lower,
    max: upper,
    empty: lower.length > 10 || !!(lower && upper && lower > upper),
  };
}
export function inBounds(value, range) {
  return (
    !range.empty &&
    !!parse(value) &&
    (!range.min || value >= range.min) &&
    (!range.max || value <= range.max)
  );
}
export function bounded(value, range) {
  if (range.min && value < range.min) value = range.min;
  if (range.max && value > range.max) value = range.max;
  return inBounds(value, range) ? value : "";
}
export function monthDate(date, offset) {
  const first = civil(date.getFullYear(), date.getMonth() + offset, 1);
  return civil(
    first.getFullYear(),
    first.getMonth(),
    Math.min(
      date.getDate(),
      civil(first.getFullYear(), first.getMonth() + 1, 0).getDate(),
    ),
  );
}
export function canNavigate(display, offset, range) {
  const next = monthDate(display, offset);
  return (
    next.getFullYear() >= 1 &&
    next.getFullYear() <= 9999 &&
    (!range.min ||
      iso(civil(next.getFullYear(), next.getMonth() + 1, 0)) >= range.min) &&
    (!range.max ||
      iso(civil(next.getFullYear(), next.getMonth(), 1)) <= range.max)
  );
}
export function monthValues(display) {
  const first = civil(display.getFullYear(), display.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const count =
    Math.ceil(
      (offset + civil(first.getFullYear(), first.getMonth() + 1, 0).getDate()) /
        7,
    ) * 7;
  return Array.from({ length: count }, (_, i) =>
    iso(civil(first.getFullYear(), first.getMonth(), 1 - offset + i)),
  );
}
export function keyDate(value, key, shift) {
  const date = parse(value);
  if (!date) return null;
  if (key === "PageUp" || key === "PageDown")
    return monthDate(date, (key === "PageUp" ? -1 : 1) * (shift ? 12 : 1));
  const day = (date.getDay() + 6) % 7;
  const delta = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -7,
    ArrowDown: 7,
    Home: -day,
    End: 6 - day,
  }[key];
  return delta === undefined
    ? null
    : civil(date.getFullYear(), date.getMonth(), date.getDate() + delta);
}
export function language(value) {
  const lang = String(value || "en")
    .toLowerCase()
    .split("-")[0];
  return copy[lang] ? lang : "en";
}
export function formats(locale) {
  return {
    month: new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }),
    full: new Intl.DateTimeFormat(locale, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
    date: new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
    shortWeekday: new Intl.DateTimeFormat(locale, { weekday: "short" }),
    fullWeekday: new Intl.DateTimeFormat(locale, { weekday: "long" }),
  };
}
export const navigation = [
  [-12, 2, "m11 18-6-6 6-6m8 12-6-6 6-6"],
  [-1, 0, "m15 18-6-6 6-6"],
  [1, 1, "m9 18 6-6-6-6"],
  [12, 3, "m5 18 6-6-6-6m8 12 6-6-6-6"],
];
