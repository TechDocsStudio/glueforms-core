import { init } from "./index.js";
const start = () => {
  if (window.GlueForms && typeof window.GlueForms !== "object")
    throw new Error("window.GlueForms is already in use.");
  const controller = init(document);
  window.GlueForms = { ...window.GlueForms, controller };
};
if (document.readyState === "loading")
  document.addEventListener("DOMContentLoaded", start, { once: true });
else start();
