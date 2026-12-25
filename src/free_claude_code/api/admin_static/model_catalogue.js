/* Every model the configured providers offer, with "use for" shortcuts into the routing form. */
(() => {
  "use strict";
  const { el, button, copyButton, icon, logo, announce } = window.FccUi;
  const Routing = window.FccRouting;
  const root = document.getElementById("modelCatalogue");
  const tabs = [document.getElementById("routingTab"), document.getElementById("catalogueTab")];
  const panels = [document.getElementById("modelConfigSections"), root];
  let signature = "";

  /* ---------- Tabs ---------- */

  panels[0].setAttribute("role", "tabpanel");
  function showTab(index, focus = false) {
    tabs.forEach((tab, position) => {
      const selected = position === index;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panels[position].hidden = !selected;
    });
    if (focus) tabs[index].focus();
    if (index === 1) refresh();
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => showTab(index));
    tab.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      showTab(1 - index, true);
    });
  });

  /* ---------- "Use for" menu ---------- */

  const menu = el("div", "use-menu");
  menu.id = "useForMenu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", "Use this model for");
  menu.popover = "auto";
  document.body.append(menu);
  let opener = null;

  menu.addEventListener("keydown", (event) => {
    const items = [...menu.querySelectorAll('[role="menuitem"]:not(:disabled)')];
    const index = items.indexOf(document.activeElement);
    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[event.key];
    if (event.key === "Tab") menu.hidePopover();
    if (next === undefined) return;
    event.preventDefault();
    items[(next + items.length) % items.length].focus();
  });
  menu.addEventListener("toggle", (event) => {
    opener?.setAttribute("aria-expanded", String(event.newState === "open"));
  });

  function openMenu(trigger, model) {
    opener = trigger;
    const choose = (label, run) => {
      menu.hidePopover();
      const done = run();
      const text = done ? `${label} now uses ${model}. Apply to save.` : `${label} was not changed.`;
      announce(text);
      showMessage(done ? text : `${text} It is locked or already uses this model.`, done ? "" : "warn");
      trigger.focus();
    };
    const item = (label, routeId, current, locked, run) => {
      const node = el("button", "", el("span", "route-dot"), el("span", "", label), current ? icon("check") : null);
      node.type = "button";
      node.dataset.route = routeId;
      node.setAttribute("role", "menuitem");
      node.disabled = locked;
      node.addEventListener("click", () => choose(label, run));
      return node;
    };
    menu.replaceChildren(
      ...Routing.routes().map((route) => item(route.name, route.id, route.model === model, route.locked, () => Routing.setModel(route.id, model))),
      item("Fallback", "fallback", Routing.fallbacks().some((entry) => entry.model === model), Routing.fallbacksLocked(), () => Routing.addFallback(model)),
    );
    menu.showPopover();
    const anchor = trigger.getBoundingClientRect();
    const box = menu.getBoundingClientRect();
    const below = anchor.bottom + 6 + box.height < window.innerHeight;
    menu.style.top = `${Math.max(8, below ? anchor.bottom + 6 : anchor.top - box.height - 6)}px`;
    menu.style.left = `${Math.max(8, Math.min(anchor.right - box.width, window.innerWidth - box.width - 8))}px`;
    menu.querySelector("button:not(:disabled)")?.focus();
  }
  window.addEventListener("scroll", () => menu.matches(":popover-open") && menu.hidePopover(), { passive: true });

  /* ---------- List ---------- */

  const search = el("input", "search-field");
  search.type = "search";
  search.id = "catalogueSearch";
  search.placeholder = "Search models";
  search.setAttribute("aria-label", "Search available models");
  search.addEventListener("input", () => refresh(true));
  const count = el("p", "catalogue-count");
  count.setAttribute("role", "status");
  const groups = el("div", "catalogue-groups");
  root.append(el("div", "catalogue-tools", search, count), groups);

  function usage() {
    const used = new Map();
    const add = (model, id, name) => used.set(model, [...(used.get(model) || []), { id, name }]);
    Routing.routes().forEach((route) => route.model && add(route.model, route.id, route.name));
    Routing.fallbacks().forEach((entry, index) => add(entry.model, "fallback", `Fallback ${index + 1}`));
    return used;
  }

  function modelRow(model, modelId, used) {
    const label = state.modelLabels.get(model);
    const useFor = button("Use for", "secondary-button use-for", (trigger) => openMenu(trigger, model));
    useFor.setAttribute("aria-haspopup", "menu");
    useFor.setAttribute("aria-expanded", "false");
    useFor.setAttribute("aria-label", `Use ${model} for a route`);
    const row = el("li", "",
      el("span", "catalogue-model", el("code", "", modelId), label && label !== model && label !== modelId ? el("span", "", label) : null),
      el("span", "catalogue-uses", ...(used.get(model) || []).map(({ id, name }) => {
        const tag = el("span", "", el("span", "route-dot"), name);
        tag.dataset.route = id;
        return tag;
      })),
      copyButton(model, model),
      useFor);
    row.dataset.model = model;
    return row;
  }

  function refresh(force = false) {
    if (root.hidden || !state.config) return;
    const used = usage();
    const next = JSON.stringify([state.modelOptions, [...state.modelLabels], [...used], state.config.provider_status.length]);
    if (!force && next === signature) return;
    signature = next;
    const focused = document.activeElement?.closest?.("#modelCatalogue li");
    const focusedClass = focused && (document.activeElement.classList.contains("use-for") ? ".use-for" : ".copy-button");
    const words = search.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const byProvider = new Map();
    let shown = 0;
    for (const model of state.modelOptions) {
      const { providerId, modelId } = Routing.splitModel(model);
      const provider = connectedAccountDescriptor(providerId);
      const text = `${model} ${state.modelLabels.get(model) || ""} ${provider ? connectedAccountName(provider) : ""}`.toLocaleLowerCase();
      if (!words.every((word) => text.includes(word))) continue;
      if (!byProvider.has(providerId)) byProvider.set(providerId, { provider, rows: [] });
      byProvider.get(providerId).rows.push(modelRow(model, modelId, used));
      shown++;
    }
    groups.replaceChildren(...[...byProvider].map(([providerId, { provider, rows }]) => {
      const heading = el("h3", "", logo(provider?.logo_filename ?? ""), provider ? connectedAccountName(provider) : providerId,
        el("span", "", String(rows.length)));
      const section = el("section", "catalogue-provider", heading, el("ul", "", ...rows));
      section.dataset.provider = providerId;
      return section;
    }));
    const total = state.modelOptions.length;
    count.textContent = !total ? "" : words.length ? `${shown} of ${total} models` : `${total} models`;
    if (!total) {
      groups.append(el("div", "empty-state", el("h3", "", "No models yet"),
        el("p", "", "Models appear here when a configured provider answers."),
        button("Open Providers", "secondary-button", () => navigateToView("providers"))));
    } else if (!shown) {
      groups.append(el("div", "empty-state", el("h3", "", "No matching models"),
        button("Clear search", "secondary-button", () => {
          search.value = "";
          refresh(true);
          search.focus();
        })));
    }
    if (focused) groups.querySelector(`li[data-model="${CSS.escape(focused.dataset.model)}"] ${focusedClass}`)?.focus({ preventScroll: true });
  }

  document.addEventListener("fcc:change", () => refresh());
  window.FccCatalogue = {
    open(query = "") {
      navigateToView("model_config");
      search.value = query;
      showTab(1);
      refresh(true);
      search.focus();
    },
    showRouting: () => showTab(0),
  };
})();
