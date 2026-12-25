/* Runs in <head> before first paint, so the page never flashes the other theme. */
(() => {
  "use strict";
  const STORAGE_KEY = "fcc.theme";
  const CHOICES = ["system", "light", "dark"];
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
  let choice = "system";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (CHOICES.includes(saved)) choice = saved;
  } catch {
    // Without storage the theme still follows the system.
  }

  function paint() {
    const resolved = choice === "system" ? (systemDark.matches ? "dark" : "light") : choice;
    document.documentElement.dataset.theme = resolved;
    document.dispatchEvent(new CustomEvent("fcc:theme", { detail: { choice, resolved } }));
  }

  window.FccTheme = {
    choices: CHOICES,
    get choice() {
      return choice;
    },
    set(next) {
      if (!CHOICES.includes(next)) return;
      choice = next;
      try {
        if (next === "system") localStorage.removeItem(STORAGE_KEY);
        else localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // The choice still applies until the page is closed.
      }
      paint();
    },
  };
  systemDark.addEventListener("change", paint);
  paint();
})();
