// Shared by core and React. No browser globals are touched during module import.
export const CAPTCHA_ASSET = Object.freeze({
  url: "https://cdn.jsdelivr.net/npm/@glueforms/core@0.4.0/dist/altcha.js",
  integrity:
    "sha384-OjKnr/EM8oRWkLv7lfB+mNo8cONBYk6v7enXBeuY2hEBbjykYgRZmf7+S8Jrgv11",
});
const key = Symbol.for("glueforms.public.captcha.loader");
const timeout = 10000;
const words = {
  en: [
    "Loading verification…",
    "Verification could not load.",
    "Retry",
    "Set a valid form action or challenge URL.",
    "Complete verification before sending.",
  ],
  es: [
    "Cargando verificación…",
    "No se pudo cargar la verificación.",
    "Reintentar",
    "Configura una URL válida para el formulario o la verificación.",
    "Completa la verificación antes de enviar.",
  ],
  de: [
    "Verifizierung wird geladen…",
    "Verifizierung konnte nicht geladen werden.",
    "Erneut versuchen",
    "Lege eine gültige Formular- oder Challenge-URL fest.",
    "Schließe die Verifizierung vor dem Senden ab.",
  ],
  fr: [
    "Chargement de la vérification…",
    "La vérification n’a pas pu être chargée.",
    "Réessayer",
    "Définissez une URL de formulaire ou de vérification valide.",
    "Terminez la vérification avant l’envoi.",
  ],
  it: [
    "Caricamento della verifica…",
    "Impossibile caricare la verifica.",
    "Riprova",
    "Imposta un URL valido per il modulo o la verifica.",
    "Completa la verifica prima di inviare.",
  ],
  pt: [
    "A carregar a verificação…",
    "Não foi possível carregar a verificação.",
    "Tentar novamente",
    "Define um URL válido para o formulário ou a verificação.",
    "Conclui a verificação antes de enviar.",
  ],
};
function attribute(node, name) {
  return node.ownerDocument.defaultView.Element.prototype.getAttribute.call(
    node,
    name,
  );
}
function endpoint(raw, base, derive) {
  const value = (raw || "").trim();
  if (!value || /YOUR_FORM_URL/i.test(value) || (derive && /^[?#]/.test(value)))
    return null;
  try {
    const url = new URL(value, base);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      return null;
    if (derive) {
      url.search = "";
      url.hash = "";
      url.pathname = url.pathname.replace(/\/+$/, "") + "/challenge";
    }
    return url.href;
  } catch {
    return null;
  }
}
function registry(document) {
  let record = document[key];
  if (record && record.protocol !== "0.3.0")
    throw new Error(
      "An incompatible GlueForms CAPTCHA loader owns this document.",
    );
  if (!record) {
    record = {
      protocol: "0.3.0",
      widgets: new Map(),
      status: "idle",
      script: null,
      cancel: null,
      promise: null,
    };
    Object.defineProperty(document, key, { value: record, configurable: true });
  }
  return record;
}
function load(document, record, retry) {
  const window = document.defaultView;
  if (window.customElements?.get("altcha-widget")) return Promise.resolve();
  if (record.status === "loading") return record.promise;
  if (record.status === "error" && !retry)
    return Promise.reject(new Error("Verification unavailable."));
  if (!window.customElements)
    return Promise.reject(new Error("Custom elements unavailable."));
  record.status = "loading";
  record.script?.remove();
  const script = document.createElement("script");
  record.script = script;
  script.src = CAPTCHA_ASSET.url;
  script.integrity = CAPTCHA_ASSET.integrity;
  script.crossOrigin = "anonymous";
  script.type = "module";
  const nonce =
    document.currentScript?.nonce ||
    document.querySelector("script[nonce]")?.nonce;
  if (nonce) script.nonce = nonce;
  record.promise = new Promise((resolve, reject) => {
    let complete = false;
    const finish = (error) => {
      if (complete) return;
      complete = true;
      window.clearTimeout(timer);
      script.removeEventListener("load", loaded);
      script.removeEventListener("error", failed);
      record.cancel = null;
      record.status = error ? "error" : "loaded";
      if (error) {
        script.remove();
        reject(error);
      } else resolve();
    };
    const loaded = () => {
      if (window.customElements.get("altcha-widget")) finish();
      else
        window.customElements.whenDefined("altcha-widget").then(() => finish());
    };
    const failed = () => finish(new Error("Verification script failed."));
    const timer = window.setTimeout(
      () => finish(new Error("Verification script timed out.")),
      timeout,
    );
    record.cancel = () =>
      finish(new Error("Verification initialization disposed."));
    script.addEventListener("load", loaded);
    script.addEventListener("error", failed);
    (document.head || document.documentElement).append(script);
  });
  return record.promise;
}

/** Internal per-widget lifecycle; used independently of date-root ownership. */
export function mountCaptcha(widget) {
  const document = widget.ownerDocument,
    window = document.defaultView;
  const record = registry(document);
  if (record.widgets.has(widget))
    throw new Error("This CAPTCHA widget already has an owner.");
  const life = new window.AbortController();
  let form = null,
    formLife = null,
    disposed = false,
    generation = 0;
  let authoredChallenge = attribute(widget, "challenge"),
    derived = null;
  const originalInert = attribute(widget, "inert");
  let ownedInert = false;
  let ownedLanguage = false,
    previousLanguage = null,
    currentEndpoint = null,
    currentLanguage = null;
  let status = "pending",
    waiting = null,
    pendingReset = null;
  const feedback = document.createElement("div");
  feedback.className = "gf-captcha-status";
  feedback.setAttribute("role", "status");
  feedback.setAttribute("aria-live", "polite");
  const message = document.createElement("span"),
    retry = document.createElement("button");
  retry.type = "button";
  feedback.append(message, retry);
  widget.after(feedback);
  const listen = (
    target,
    name,
    handler,
    signal = life.signal,
    capture = false,
  ) =>
    window.EventTarget.prototype.addEventListener.call(target, name, handler, {
      signal,
      capture,
    });
  const copy = () =>
    words[
      (attribute(widget, "language") || "en").toLowerCase().split(/[-_]/)[0]
    ] || words.en;
  function show(next, announce = false) {
    status = next;
    if (
      next !== "ready" &&
      originalInert === null &&
      attribute(widget, "inert") === null
    ) {
      widget.setAttribute("inert", "");
      ownedInert = true;
    } else if (
      next === "ready" &&
      ownedInert &&
      attribute(widget, "inert") === ""
    ) {
      widget.removeAttribute("inert");
      ownedInert = false;
    }
    const text = copy();
    message.textContent =
      next === "pending"
        ? text[0]
        : next === "config"
          ? text[3]
          : next === "error"
            ? text[1]
            : announce
              ? text[4]
              : "";
    retry.textContent = text[2];
    retry.hidden = !["error", "config"].includes(next);
    feedback.hidden = !message.textContent;
  }
  function clearWaiting() {
    if (waiting !== null) window.clearTimeout(waiting);
    waiting = null;
  }
  function reset() {
    if (typeof widget.reset === "function") widget.reset();
  }
  function ready(token) {
    if (
      disposed ||
      token !== generation ||
      !currentEndpoint ||
      status !== "pending"
    )
      return;
    if (
      !["reset", "getState", "configure"].every(
        (method) => typeof widget[method] === "function",
      )
    )
      return;
    clearWaiting();
    try {
      widget.configure({
        challenge: currentEndpoint,
        language: currentLanguage,
      });
      show("ready");
    } catch {
      show("error");
    }
  }
  function syncForm() {
    const next = window.Element.prototype.closest.call(widget, "form");
    if (form === next) return;
    formLife?.abort();
    form = next;
    if (!form) return;
    formLife = new window.AbortController();
    listen(
      form,
      "submit",
      (event) => {
        refresh(false);
        let verified = false;
        try {
          verified = status === "ready" && widget.getState?.() === "verified";
        } catch {
          show("error");
        }
        if (!verified) {
          event.preventDefault();
          event.stopImmediatePropagation();
          show(status, true);
        }
      },
      formLife.signal,
      true,
    );
    listen(
      form,
      "reset",
      (event) => {
        if (pendingReset !== null) window.clearTimeout(pendingReset);
        pendingReset = window.setTimeout(() => {
          pendingReset = null;
          if (!disposed && !event.defaultPrevented) {
            reset();
            show(status);
          }
        }, 0);
      },
      formLife.signal,
    );
  }
  function refresh(allowRetry = false) {
    if (disposed) return;
    syncForm();
    const actual = attribute(widget, "challenge");
    if (derived === null || actual !== derived) {
      authoredChallenge = actual;
      derived = null;
    }
    const explicit = !!authoredChallenge?.trim();
    const next = endpoint(
      explicit ? authoredChallenge : form && attribute(form, "action"),
      document.baseURI,
      !explicit,
    );
    const changed = currentEndpoint !== next;
    if (changed) {
      generation++;
      clearWaiting();
      reset();
      currentEndpoint = next;
    }
    if (next && !explicit) {
      derived = next;
      if (attribute(widget, "challenge") !== next)
        widget.setAttribute("challenge", next);
    } else if (
      !next &&
      derived !== null &&
      attribute(widget, "challenge") === derived
    ) {
      if (authoredChallenge === null) widget.removeAttribute("challenge");
      else widget.setAttribute("challenge", authoredChallenge);
      derived = null;
    }
    const lang = attribute(widget, "language");
    if (!lang) {
      previousLanguage = lang;
      widget.setAttribute("language", "en");
      ownedLanguage = true;
    }
    const nextLanguage = attribute(widget, "language");
    if (nextLanguage !== currentLanguage) {
      currentLanguage = nextLanguage;
      if (status === "ready" && typeof widget.configure === "function")
        widget.configure({ language: currentLanguage });
      show(status);
    }
    if (!next) {
      if (typeof widget.configure === "function")
        widget.configure({ challenge: null });
      show("config");
      return;
    }
    if (!changed && status === "ready") return;
    if (!changed && status === "pending" && waiting !== null) return;
    if (!changed && status === "error" && !allowRetry) return;
    const token = ++generation;
    clearWaiting();
    show("pending");
    waiting = window.setTimeout(() => {
      waiting = null;
      if (!disposed && token === generation) show("error");
    }, timeout);
    load(document, record, allowRetry).then(
      () => ready(token),
      () => {
        if (disposed || token !== generation) return;
        clearWaiting();
        show("error");
      },
    );
  }
  const retryAll = () => {
    for (const owner of record.widgets.values()) owner.retryLocal();
  };
  listen(retry, "click", retryAll);
  listen(widget, "load", () => {
    if (!currentEndpoint && typeof widget.configure === "function")
      widget.configure({ challenge: null });
    else ready(generation);
  });
  listen(widget, "statechange", () => {
    if (status === "ready") show("ready");
  });
  const observer = new window.MutationObserver((records) => {
    if (records.some((item) => item.target === widget || item.target === form))
      refresh(false);
  });
  observer.observe(document.documentElement, {
    subtree: true,
    attributes: true,
    attributeFilter: ["action", "challenge", "language"],
  });
  const controller = {
    refresh: (retry = false) => (retry ? retryAll() : refresh(false)),
    retryLocal: () => refresh(true),
    dispose() {
      if (disposed) return;
      disposed = true;
      generation++;
      clearWaiting();
      if (pendingReset !== null) window.clearTimeout(pendingReset);
      observer.disconnect();
      life.abort();
      formLife?.abort();
      feedback.remove();
      if (derived !== null && attribute(widget, "challenge") === derived) {
        if (authoredChallenge === null) widget.removeAttribute("challenge");
        else widget.setAttribute("challenge", authoredChallenge);
      }
      if (ownedLanguage && attribute(widget, "language") === "en") {
        if (previousLanguage === null) widget.removeAttribute("language");
        else widget.setAttribute("language", previousLanguage);
      }
      if (ownedInert && attribute(widget, "inert") === "")
        widget.removeAttribute("inert");
      reset();
      if (typeof widget.configure === "function")
        widget.configure({
          challenge: endpoint(
            attribute(widget, "challenge"),
            document.baseURI,
            false,
          ),
        });
      record.widgets.delete(widget);
      window.queueMicrotask(() => {
        if (record.widgets.size) return;
        record.cancel?.();
        record.script?.remove();
        if (
          record.status === "error" &&
          !window.customElements?.get("altcha-widget")
        )
          record.status = "idle";
      });
    },
  };
  record.widgets.set(widget, controller);
  refresh();
  return controller;
}
