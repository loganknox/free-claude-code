/*
 * Reads and writes the model routing fields that Model Config renders.
 * Every feature that changes a route goes through here, so there is one form,
 * one dirty state, and one Apply.
 */
(() => {
  "use strict";
  const ROUTES = [
    { id: "default", name: "Default", modelKey: "MODEL", effortKey: "REASONING_POLICY" },
    { id: "fable", name: "Fable", modelKey: "MODEL_FABLE", effortKey: "REASONING_FABLE" },
    { id: "opus", name: "Opus", modelKey: "MODEL_OPUS", effortKey: "REASONING_OPUS" },
    { id: "sonnet", name: "Sonnet", modelKey: "MODEL_SONNET", effortKey: "REASONING_SONNET" },
    { id: "haiku", name: "Haiku", modelKey: "MODEL_HAIKU", effortKey: "REASONING_HAIKU" },
  ];
  const FALLBACKS_KEY = "MODEL_FALLBACKS";

  const control = (key) => document.getElementById(`field-${key}`);
  const fallbackEditor = () =>
    document.querySelector(`.field[data-key="${FALLBACKS_KEY}"] .model-list-editor`)?.modelListEditor ?? null;

  function splitModel(value) {
    const slash = value.indexOf("/");
    return slash > 0
      ? { providerId: value.slice(0, slash), modelId: value.slice(slash + 1) }
      : { providerId: "", modelId: value };
  }

  function readModel(key) {
    const input = control(key);
    if (!input) return null;
    const value = input.value.trim();
    return value === "" || value.toLowerCase() === "none" ? null : value;
  }

  function isChanged(key) {
    const input = control(key);
    return !!input && !input.disabled && comparableValue(readFieldValue(input)) !== input.dataset.original;
  }

  function routes() {
    return ROUTES.filter((route) => control(route.modelKey)).map((route) => {
      const effort = control(route.effortKey);
      return {
        ...route,
        model: readModel(route.modelKey),
        effort: effort?.value ?? null,
        effortLabel: effort?.selectedOptions[0]?.textContent ?? "",
        locked: control(route.modelKey).disabled,
        changed: isChanged(route.modelKey) || isChanged(route.effortKey),
      };
    });
  }

  function fallbacks() {
    return (fallbackEditor()?.values ?? []).map((entry) => ({ ...entry }));
  }

  function write(input, value) {
    if (input.value === value) return;
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    state.modelComboboxes.forEach((combobox) => combobox.close());
  }

  /* null means "use the default", which only the named routes can do. */
  function setModel(routeId, model) {
    const route = ROUTES.find((candidate) => candidate.id === routeId);
    const input = route && control(route.modelKey);
    if (!input || input.disabled || (model === null && route.id === "default")) return false;
    write(input, model ?? "None");
    return true;
  }

  function setFallbacks(values) {
    const editor = fallbackEditor();
    if (!editor || editor.field.locked) return false;
    editor.setValues(values);
    return true;
  }

  function addFallback(model) {
    const values = fallbacks();
    values.push({ model, reasoning: "inherit", api_key_number: 1 });
    return !duplicateFallback(values) && setFallbacks(values);
  }

  function snapshot() {
    const routing = {};
    for (const route of ROUTES) {
      if (control(route.modelKey)) routing[route.modelKey] = readModel(route.modelKey);
      if (control(route.effortKey)) routing[route.effortKey] = control(route.effortKey).value;
    }
    routing[FALLBACKS_KEY] = fallbacks().map(({ model, reasoning, api_key_number }) => ({
      model,
      reasoning,
      api_key_number: api_key_number ?? 1,
    }));
    return routing;
  }

  const isSaved = () => !routes().some((route) => route.changed) && !isChanged(FALLBACKS_KEY);

  /* Two fallbacks with the same model and key are one fallback, and the server refuses them. */
  function duplicateFallback(entries) {
    const seen = new Set();
    return entries.find(({ model, api_key_number }) => {
      const id = `${api_key_number ?? 1} ${model}`;
      return seen.has(id) || !seen.add(id);
    }) ?? null;
  }

  /* Returns the labels of fields that a process variable keeps fixed. */
  function restore(routing) {
    const skipped = [];
    for (const route of ROUTES) {
      for (const key of [route.modelKey, route.effortKey]) {
        const input = control(key);
        if (!input || !(key in routing)) continue;
        const value = key === route.modelKey ? routing[key] ?? "None" : routing[key];
        if (input.value === value) continue;
        if (input.disabled) skipped.push(state.fields.get(key).label);
        else write(input, value);
      }
    }
    if (FALLBACKS_KEY in routing && JSON.stringify(routing[FALLBACKS_KEY]) !== JSON.stringify(snapshot()[FALLBACKS_KEY])) {
      if (!setFallbacks(routing[FALLBACKS_KEY].map((entry) => ({ ...entry })))) skipped.push(state.fields.get(FALLBACKS_KEY).label);
    }
    return skipped;
  }

  function effortValues(key) {
    return (state.fields.get(key)?.options ?? []).map((item) => item.value);
  }

  window.FccRouting = {
    ROUTES,
    FALLBACKS_KEY,
    splitModel,
    routes,
    fallbacks,
    fallbacksLocked: () => fallbackEditor()?.field.locked ?? true,
    fallbacksChanged: () => isChanged(FALLBACKS_KEY),
    setModel,
    setFallbacks,
    addFallback,
    duplicateFallback,
    isSaved,
    snapshot,
    restore,
    effortValues,
  };
})();
