import { initBooking } from "../../shared/booking-dom.js";
const start = () => {
  const controller = initBooking(document);
  window.GlueFormsBooking = { init: initBooking, controller };
};
if (document.readyState === "loading")
  document.addEventListener("DOMContentLoaded", start, { once: true });
else start();
