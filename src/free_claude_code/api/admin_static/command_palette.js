/* Search everything from the keyboard: Ctrl+K or Cmd+K. Also draws the search and theme buttons in the rail. */
(() => {
  "use strict";
  const { el, icon, copyText, announce, SearchList, closeOnBackdrop } = window.FccUi;
  const THEMES = { system: "Match system", light: "Panel (light)", dark: "Rack (dark)" };
  const isMac = /mac/i.test(navigator.platform);

  const input = el("input", "palette-input");
  input.type = "text";
  input.id = "commandPaletteInput";
  input.placeholder = "Search views, providers, models";
  input.setAttribute("aria-label", "Search views, providers, models");
  const dialog = el("dialog", "command-palette");
  dialog.id = "commandPalette";
  dialog.setAttribute("aria-label", "Command palette");

  const list = new SearchList({
    input,
    id: "commandPaletteOptions",
    label: "Results",
    getItems: () => items,
    limit: 80,
    emptyMessage: () => "Nothing matches.",
    onChoose: (item) => {
      dialog.close();
      item.run();
    },
  });
  const hint = el("p", "palette-hint", el("kbd", "", "Enter"), "to choose ", el("kbd", "", "Esc"), "to close");
  dialog.append(el("div", "palette-field", icon("search"), input), list.element, hint);
  closeOnBackdrop(dialog);
  document.body.append(dialog);

  let items = [];

  async function copyModel(model) {
    const copied = await copyText(model);
    const text = copied ? `Copied ${model}` : `Could not copy. The model is ${model}`;
    announce(text);
    showToast(text);
  }

  function integrationItems() {
    return [...document.querySelectorAll("#view-integrations > article")].map((article) => ({
      group: "Integrations",
      label: article.querySelector("h3").textContent,
      icon: "integrations",
      run: () => {
        navigateToView("integrations");
        const action = article.querySelector("button");
        article.scrollIntoView({ block: "center" });
        // The status check disables the button for a moment, so point at the card itself.
        article.tabIndex = -1;
        (action.disabled ? article : action).focus();
      },
    }));
  }

  function buildItems() {
    return [
      ...VIEW_GROUPS.map((view) => ({ group: "Views", label: view.label, icon: view.id, run: () => navigateToView(view.id) })),
      { group: "Views", label: "Available models", icon: "model", keywords: "catalogue catalog list", run: () => window.FccCatalogue.open() },
      { group: "Actions", label: "Check all configured providers", icon: "check", keywords: "test health", run: () => {
        navigateToView("providers");
        void window.FccProviderTools.checkAllConfigured();
      } },
      ...window.FccTheme.choices.map((choice) => ({
        group: "Theme",
        label: THEMES[choice],
        detail: window.FccTheme.choice === choice ? "Current" : "",
        icon: choice,
        keywords: "theme colour color mode",
        run: () => window.FccTheme.set(choice),
      })),
      ...window.FccPresets.all().map((preset) => ({
        group: "Routing presets",
        label: preset.name,
        detail: "Load into the form",
        icon: "overview",
        run: () => {
          navigateToView("overview");
          window.FccPresets.load(preset);
        },
      })),
      ...integrationItems(),
      ...state.config.provider_status
        .map((provider) => ({
          group: "Providers",
          label: connectedAccountName(provider),
          detail: window.FccProviderTools.health(provider.provider_id).text,
          logo: provider.logo_filename ?? "",
          keywords: provider.provider_id,
          rank: window.FccProviderTools.isConfigured(provider) ? 0 : 1,
          run: () => {
            navigateToView("providers");
            window.FccProviderTools.show("all");
            document.querySelector(`[data-provider="${provider.provider_id}"]`)?.scrollIntoView({ block: "center" });
            if (provider.kind === "custom" || provider.settings_keys?.length) void openProviderDialog(provider.provider_id);
          },
        }))
        .sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label)),
      ...state.modelOptions.map((model) => {
        const { providerId, modelId } = window.FccRouting.splitModel(model);
        const provider = connectedAccountDescriptor(providerId);
        return {
          group: "Models, choose one to copy its ID",
          label: modelId,
          code: true,
          detail: provider ? connectedAccountName(provider) : providerId,
          logo: provider?.logo_filename ?? "",
          keywords: `${model} ${state.modelLabels.get(model) || ""} copy`,
          run: () => void copyModel(model),
        };
      }),
    ];
  }

  function open() {
    if (dialog.open || !state.config) return;
    // Another modal owns the page until it is closed.
    if (document.querySelector("dialog[open]")) return;
    items = buildItems();
    input.value = "";
    dialog.showModal();
    list.render();
    input.focus();
  }

  document.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    event.preventDefault();
    if (dialog.open) dialog.close();
    else open();
  });

  /* ---------- A short confirmation for actions that have no place of their own on the page ---------- */

  const toast = el("div", "toast");
  toast.hidden = true;
  toast.setAttribute("aria-hidden", "true");
  document.body.append(toast);
  let toastTimer;
  function showToast(text) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 2600);
  }

  /* ---------- Rail buttons ---------- */

  const searchButton = el("button", "rail-button", icon("search"), el("span", "", "Search"), el("kbd", "", isMac ? "⌘K" : "Ctrl K"));
  searchButton.type = "button";
  searchButton.id = "openCommandPalette";
  searchButton.setAttribute("aria-haspopup", "dialog");
  searchButton.setAttribute("aria-keyshortcuts", isMac ? "Meta+K" : "Control+K");
  searchButton.addEventListener("click", open);
  const themeButton = el("button", "rail-button");
  themeButton.type = "button";
  themeButton.id = "themeToggle";
  themeButton.addEventListener("click", () => {
    const { choices, choice } = window.FccTheme;
    window.FccTheme.set(choices[(choices.indexOf(choice) + 1) % choices.length]);
  });
  function renderTheme() {
    const { choice } = window.FccTheme;
    const name = { system: "System", light: "Light", dark: "Dark" }[choice];
    themeButton.replaceChildren(icon(choice), el("span", "", el("span", "sr-only", "Theme: "), name));
    themeButton.title = `Theme: ${THEMES[choice]}. Click to change.`;
  }
  document.addEventListener("fcc:theme", renderTheme);
  renderTheme();
  document.getElementById("railTools").append(searchButton, themeButton);

  window.FccPalette = { open };
})();
