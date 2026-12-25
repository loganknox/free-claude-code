/* Provider health, plus the search, filters and "check all" above the provider list. */
(() => {
  "use strict";
  const { el, button, icon } = window.FccUi;
  const FILTERS = [
    ["all", "All"],
    ["configured", "Configured"],
    ["setup", "Needs setup"],
    ["local", "Local"],
    ["cloud", "Cloud"],
  ];
  const CONCURRENT_CHECKS = 3;
  let filter = "all";
  let running = false;

  /* Setup is complete: credentials and URLs are present, or the account is signed in. */
  function isConfigured(provider) {
    return provider.kind === "connected_account"
      ? state.authStatuses.get(provider.provider_id)?.connected === true
      : provider.status === "configured";
  }

  /* One short, truthful statement about a provider, for places that have room for a line. */
  function health(providerId) {
    const provider = connectedAccountDescriptor(providerId);
    if (!provider) return { tone: "error", text: providerId ? "Unknown provider" : "No provider in this model name" };
    if (provider.kind === "connected_account" && !state.authStatuses.get(providerId)) {
      return { tone: "checking", text: "Checking account status" };
    }
    if (!isConfigured(provider)) {
      return { tone: "warn", text: provider.kind === "connected_account" ? "Not signed in" : "Needs setup", setup: true };
    }
    const check = providerCheckResult(providerId);
    if (!check) return { tone: "idle", text: "Configured" };
    if (check.status === "checking") return { tone: "checking", text: "Checking models" };
    if (check.status === "ok") return { tone: "ok", text: check.message };
    if (check.status === "error") return { tone: "error", text: "Not answering", detail: check.message };
    return { tone: "warn", text: check.message };
  }

  /* Local providers always have a default URL, so only count one that answers. */
  function isUsable(provider) {
    if (!isConfigured(provider)) return false;
    return provider.kind !== "local" || providerCheckResult(provider.provider_id)?.status === "ok";
  }

  /* A local server that nobody asked for: its URL is the default, and no route uses it. */
  function isOptional(provider) {
    if (provider.kind !== "local") return false;
    if (provider.configuration_keys.some((key) => state.fields.get(key).source !== "default")) return false;
    const { routes, fallbacks, splitModel } = window.FccRouting;
    return ![...routes(), ...fallbacks()].some(({ model }) => model && splitModel(model).providerId === provider.provider_id);
  }

  function isSetUp(provider) {
    return isUsable(provider) || (isConfigured(provider) && !isOptional(provider));
  }

  function matchesFilter(provider) {
    if (filter === "configured") return isSetUp(provider);
    if (filter === "setup") return !isSetUp(provider);
    if (filter === "local") return provider.kind === "local";
    if (filter === "cloud") return provider.kind !== "local";
    return true;
  }

  const search = el("input", "search-field");
  search.type = "search";
  search.id = "providerSearch";
  search.placeholder = "Search providers";
  search.setAttribute("aria-label", "Search providers");
  search.addEventListener("input", () => applyFilter());

  const filters = el("div", "segmented");
  filters.setAttribute("role", "radiogroup");
  filters.setAttribute("aria-label", "Show providers");
  FILTERS.forEach(([value, label]) => {
    const input = el("input");
    input.type = "radio";
    input.name = "providerFilter";
    input.value = value;
    input.checked = value === filter;
    input.addEventListener("change", () => {
      filter = value;
      applyFilter();
    });
    filters.append(el("label", "", input, el("span", "", label)));
  });

  const checkAll = button("Check all configured", "secondary-button", () => checkAllConfigured());
  checkAll.id = "checkAllProviders";
  const summary = el("p", "provider-summary");
  summary.id = "providerSummary";
  summary.setAttribute("role", "status");
  const empty = el("p", "provider-empty", "No providers match. ");
  empty.append(button("Clear search and filter", "text-button", () => {
    show("all");
    search.focus();
  }));
  empty.hidden = true;

  document.getElementById("providerTools").append(search, filters, checkAll, summary);
  document.getElementById("providerGroups").after(empty);

  function show(value, query = "") {
    filter = value;
    search.value = query;
    filters.querySelector(`[value="${value}"]`).checked = true;
    applyFilter();
  }

  function applyFilter() {
    const words = search.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const filtering = filter !== "all" || words.length > 0;
    let visible = 0;
    document.querySelectorAll("#providerGroups .provider-card").forEach((card) => {
      const provider = connectedAccountDescriptor(card.dataset.provider);
      const text = `${connectedAccountName(provider)} ${provider.provider_id}`.toLocaleLowerCase();
      card.hidden = !matchesFilter(provider) || !words.every((word) => text.includes(word));
      if (!card.hidden) visible++;
    });
    const shown = (root) => root.querySelector(".provider-card:not([hidden])") !== null;
    document.querySelectorAll("[data-provider-subgroup]").forEach((group) => {
      group.hidden = !shown(group);
      // An unused local server is listed under "Configured", which would contradict this filter.
      if (group.dataset.providerSubgroup === "configured") group.querySelector("h4").hidden = filter === "setup";
    });
    document.querySelectorAll("[data-provider-group]").forEach((group) => {
      group.hidden = filtering && !shown(group);
    });
    empty.hidden = !filtering || visible > 0;
  }

  async function checkAllConfigured() {
    if (running || !state.config) return;
    const configured = state.config.provider_status.filter(isConfigured);
    // A hand-written model list is not fetched, so there is nothing to time.
    const queue = configured.filter((provider) => !provider.model_ids?.length);
    const manual = configured.length - queue.length;
    if (!queue.length) {
      summary.textContent = "No configured provider to check yet.";
      return;
    }
    running = true;
    checkAll.disabled = true;
    checkAll.classList.add("startup-busy");
    checkAll.setAttribute("aria-busy", "true");
    const total = queue.length;
    const results = [];
    let stopped = false;
    const progress = () => {
      summary.textContent = `Checked ${results.length} of ${total}`;
    };
    progress();
    const worker = async () => {
      while (queue.length && !stopped) {
        const provider = queue.shift();
        const result = await checkProvider(provider.provider_id);
        if (!result) stopped = true;
        else {
          results.push({ ...result, provider, name: connectedAccountName(provider) });
          progress();
        }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENT_CHECKS }, worker));
    running = false;
    checkAll.disabled = false;
    checkAll.classList.remove("startup-busy");
    checkAll.setAttribute("aria-busy", "false");
    applyFilter();
    void refreshStartup();
    if (stopped) {
      summary.textContent = "Settings changed during the check. Run it again.";
      return;
    }
    const working = results.filter((result) => result.ok).sort((a, b) => a.ms - b.ms);
    const names = (group) => group.map((result) => result.name).sort((a, b) => a.localeCompare(b, "en")).join(", ");
    const silent = results.filter((result) => !result.ok);
    const idle = silent.filter((result) => isOptional(result.provider));
    const failed = silent.filter((result) => !idle.includes(result));
    const expected = total - idle.length;
    const parts = [expected ? `${working.length} of ${expected} answered.` : "No provider is set up yet."];
    if (working.length > 1) parts.push(`Fastest: ${working[0].name}, ${working[0].ms.toLocaleString("en")} ms.`);
    if (failed.length) parts.push(`Not answering: ${names(failed)}.`);
    if (idle.length) parts.push(`Local servers not running: ${names(idle)}.`);
    if (manual) parts.push(`${manual} with a hand-written model list ${manual === 1 ? "was" : "were"} skipped.`);
    summary.textContent = parts.join(" ");
  }

  // Whether a local server counts as set up depends on its last check and on the routes.
  document.addEventListener("fcc:change", () => {
    if (!running && (filter === "configured" || filter === "setup")) applyFilter();
  });

  window.FccProviderTools = { applyFilter, checkAllConfigured, health, isConfigured, isUsable, show };
})();
