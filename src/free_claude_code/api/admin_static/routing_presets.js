/*
 * Named copies of the model routing fields, kept in this browser.
 * A preset holds model names, effort levels and fallback order. It never holds keys or tokens:
 * only the fields listed by FccRouting are read, and imports may not contain any other field.
 */
(() => {
  "use strict";
  const { el, button, iconButton, icon } = window.FccUi;
  const Routing = window.FccRouting;
  const STORAGE_KEY = "fcc.routingPresets";
  const FILE_KIND = "fcc-routing-presets";
  const FILE_VERSION = 1;
  const MAX_NAME = 60;
  const MAX_PRESETS = 100;
  const MAX_FILE_BYTES = 512 * 1024;
  const MODEL_KEYS = Routing.ROUTES.map((route) => route.modelKey);
  const EFFORT_KEYS = Routing.ROUTES.map((route) => route.effortKey);

  let presets = [];
  let renaming = null;
  let message = { text: "", kind: "", undo: null };
  let signature = "";

  /* ---------- Validation, shared by storage and import ---------- */

  const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

  function checkModel(value, where) {
    if (typeof value !== "string" || !/^[^/\s]+\/\S+$/.test(value) || value.length > 300) {
      throw new Error(`${where} must be a provider/model name`);
    }
    return value;
  }

  function checkEffort(value, key, where) {
    const allowed = Routing.effortValues(key);
    if (typeof value !== "string" || (allowed.length && !allowed.includes(value))) throw new Error(`${where} is not a known effort level`);
    return value;
  }

  function checkRouting(routing, name) {
    if (!isObject(routing)) throw new Error(`“${name}” has no routing`);
    const clean = {};
    for (const [key, value] of Object.entries(routing)) {
      const where = `${key} in “${name}”`;
      if (MODEL_KEYS.includes(key)) {
        if (value === null && key === "MODEL") throw new Error(`${where} must be a provider/model name`);
        clean[key] = value === null ? null : checkModel(value, where);
      } else if (EFFORT_KEYS.includes(key)) {
        clean[key] = checkEffort(value, key, where);
      } else if (key === Routing.FALLBACKS_KEY) {
        if (!Array.isArray(value) || value.length > 50) throw new Error(`${where} must be a list of up to 50 models`);
        clean[key] = value.map((entry) => {
          if (!isObject(entry) || Object.keys(entry).some((field) => !["model", "reasoning", "api_key_number"].includes(field))) {
            throw new Error(`${where} has an entry with unknown fields`);
          }
          const number = entry.api_key_number ?? 1;
          if (!Number.isInteger(number) || number < 1) throw new Error(`${where} has an invalid key position`);
          return {
            model: checkModel(entry.model, where),
            reasoning: checkEffort(entry.reasoning ?? "inherit", key, where),
            api_key_number: number,
          };
        });
      } else {
        throw new Error(`${where} is not a model routing field`);
      }
    }
    if (!("MODEL" in clean)) throw new Error(`“${name}” has no default model`);
    return clean;
  }

  function checkPreset(preset) {
    if (!isObject(preset) || typeof preset.name !== "string" || !preset.name.trim()) throw new Error("a preset has no name");
    const name = preset.name.trim();
    if (name.length > MAX_NAME) throw new Error(`“${name.slice(0, 20)}…” has a name longer than ${MAX_NAME} characters`);
    return { name, routing: checkRouting(preset.routing, name) };
  }

  /* Not part of checkPreset, so a preset stored before this rule is never dropped. */
  function checkNewPreset(preset) {
    const checked = checkPreset(preset);
    const twice = Routing.duplicateFallback(checked.routing[Routing.FALLBACKS_KEY] ?? []);
    if (twice) throw new Error(`${Routing.FALLBACKS_KEY} in “${checked.name}” lists ${twice.model} twice with the same key`);
    return checked;
  }

  /* ---------- Storage ---------- */

  function read() {
    let stored;
    try {
      stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    } catch {
      return [];
    }
    if (!Array.isArray(stored)) return [];
    return stored.flatMap((preset) => {
      try {
        return [checkPreset(preset)];
      } catch {
        return [];
      }
    });
  }

  function store(next) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      say("This browser did not allow saving. Export the preset to keep it.", "error");
      return false;
    }
    presets = next;
    return true;
  }

  function say(text, kind = "", undo = null) {
    message = { text, kind, undo };
  }

  const taken = (name, except = null) =>
    presets.some((preset) => preset !== except && preset.name.toLocaleLowerCase() === name.toLocaleLowerCase());

  function freeName(name) {
    if (!taken(name)) return name;
    for (let number = 2; ; number++) {
      const suffix = ` (${number})`;
      const candidate = `${name.slice(0, MAX_NAME - suffix.length)}${suffix}`;
      if (!taken(candidate)) return candidate;
    }
  }

  /* ---------- Actions ---------- */

  function save(name) {
    if (!name) return say("Give the preset a name.", "error");
    if (taken(name)) return say(`“${name}” already exists. Choose another name.`, "error");
    if (presets.length >= MAX_PRESETS) return say(`You can keep up to ${MAX_PRESETS} presets. Delete one first.`, "error");
    let preset;
    try {
      preset = checkNewPreset({ name, routing: Routing.snapshot() });
    } catch (error) {
      return say(`Not saved: ${error.message}.`, "error");
    }
    if (store([...presets, preset])) {
      say(`Saved “${name}”.`, "ok");
      nameInput.value = "";
    }
  }

  function load(preset) {
    const skipped = Routing.restore(preset.routing);
    say(
      skipped.length
        ? `Loaded “${preset.name}”, except ${skipped.join(", ")}: set by the environment.`
        : `Loaded “${preset.name}”. ${Routing.isSaved() ? "These routes are already in use." : "Apply to start using it."}`,
      skipped.length ? "warn" : "ok",
    );
    render();
  }

  function remove(preset) {
    const before = presets;
    if (store(presets.filter((candidate) => candidate !== preset))) {
      say(`Deleted “${preset.name}”.`, "", () => {
        if (store(before)) say(`Restored “${preset.name}”.`, "ok");
        render();
      });
    }
    render();
    nameInput.focus();
  }

  function rename(preset, value) {
    const name = value.trim();
    if (!name) return say("Give the preset a name.", "error");
    if (taken(name, preset)) return say(`“${name}” already exists. Choose another name.`, "error");
    if (store(presets.map((candidate) => (candidate === preset ? { ...preset, name } : candidate)))) {
      renaming = null;
      say(name === preset.name ? "" : `Renamed to “${name}”.`, "ok");
    }
  }

  function exportFile() {
    const content = JSON.stringify({ kind: FILE_KIND, version: FILE_VERSION, presets }, null, 2);
    const link = el("a");
    link.href = URL.createObjectURL(new Blob([content], { type: "application/json" }));
    link.download = "fcc-routing-presets.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    say(`Exported ${presets.length} preset${presets.length === 1 ? "" : "s"}.`, "ok");
    render();
  }

  async function importFile(file) {
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error("the file is too large");
      let content;
      try {
        content = JSON.parse(await file.text());
      } catch {
        throw new Error("the file is not valid JSON");
      }
      if (!isObject(content) || content.kind !== FILE_KIND) throw new Error("the file is not a routing preset export");
      if (content.version !== FILE_VERSION) throw new Error("the file comes from a different version");
      if (!Array.isArray(content.presets) || !content.presets.length) throw new Error("the file has no presets");
      if (presets.length + content.presets.length > MAX_PRESETS) throw new Error(`that would be more than ${MAX_PRESETS} presets`);
      // Check every preset before keeping any of them.
      const incoming = content.presets.map(checkNewPreset);
      const before = presets;
      for (const preset of incoming) presets = [...presets, { ...preset, name: freeName(preset.name) }];
      const next = presets;
      presets = before;
      if (store(next)) say(`Imported ${incoming.length} preset${incoming.length === 1 ? "" : "s"}.`, "ok");
    } catch (error) {
      say(`Nothing was imported: ${error.message}.`, "error");
    }
    render();
  }

  /* ---------- Markup ---------- */

  const root = document.getElementById("routingPresets");
  const title = el("h3", "", "Routing presets");
  title.id = "routingPresetsTitle";
  const nameInput = el("input", "search-field");
  nameInput.id = "presetName";
  nameInput.type = "text";
  nameInput.maxLength = MAX_NAME;
  nameInput.placeholder = "Name, for example Cheap and fast";
  nameInput.setAttribute("aria-label", "Preset name");
  const saveButton = button("Save current routes", "secondary-button");
  saveButton.type = "submit";
  const form = el("form", "preset-form", nameInput, saveButton);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    save(nameInput.value.trim());
    render();
  });
  const list = el("ul", "preset-list");
  const status = el("p", "preset-status");
  status.id = "presetStatus";
  status.setAttribute("role", "status");
  const fileInput = el("input");
  fileInput.type = "file";
  fileInput.id = "presetFile";
  fileInput.accept = "application/json,.json";
  fileInput.hidden = true;
  fileInput.addEventListener("change", () => {
    const [file] = fileInput.files;
    fileInput.value = "";
    if (file) void importFile(file);
  });
  const exportButton = button("Export", "text-button", exportFile);
  const files = el("div", "preset-files", button("Import", "text-button", () => fileInput.click()), exportButton, fileInput);
  root.append(
    el("div", "panel-head", title, files),
    el("p", "panel-lead", "Keep a set of routes and switch back to it later. Saved in this browser, without keys."),
    form,
    status,
    list,
  );

  function summary(routing) {
    const swatches = el("span", "preset-swatches");
    swatches.setAttribute("aria-hidden", "true");
    const own = Routing.ROUTES.filter((route) => routing[route.modelKey]);
    own.forEach((route) => {
      const swatch = el("span");
      swatch.dataset.route = route.id;
      swatches.append(swatch);
    });
    const overrides = own.length - 1;
    const fallbacks = routing[Routing.FALLBACKS_KEY]?.length ?? 0;
    const parts = [
      overrides ? `Default and ${overrides} other route${overrides === 1 ? "" : "s"}` : "Default only",
      fallbacks ? `${fallbacks} fallback${fallbacks === 1 ? "" : "s"}` : null,
    ].filter(Boolean);
    return el("span", "preset-summary", swatches, parts.join(", "));
  }

  function matchesForm(routing, current) {
    return Object.entries(routing).every(([key, value]) => JSON.stringify(value) === JSON.stringify(current[key]));
  }

  function row(preset, current) {
    if (renaming === preset) {
      const input = el("input", "search-field");
      input.type = "text";
      input.maxLength = MAX_NAME;
      input.value = preset.name;
      input.setAttribute("aria-label", `New name for ${preset.name}`);
      const submit = button("Save name", "secondary-button");
      submit.type = "submit";
      const cancel = () => {
        renaming = null;
        say("");
        render();
        focusRow(preset.name);
      };
      const rowForm = el("form", "preset-form", input, submit, button("Cancel", "ghost-button", cancel));
      rowForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const name = input.value.trim();
        rename(preset, input.value);
        render();
        if (!renaming) focusRow(name);
      });
      rowForm.addEventListener("keydown", (event) => {
        if (event.key === "Escape") cancel();
      });
      return el("li", "is-renaming", rowForm);
    }
    const inForm = matchesForm(preset.routing, current);
    const loadButton = button(inForm ? "Loaded" : "Load", "secondary-button", () => {
      load(preset);
      // The button that was pressed is now disabled.
      focusRow(preset.name);
    });
    loadButton.setAttribute("aria-label", inForm ? `${preset.name} is loaded` : `Load ${preset.name}`);
    loadButton.disabled = inForm;
    const item = el("li", "",
      el("span", "preset-name", el("strong", "", preset.name), summary(preset.routing)),
      loadButton,
      iconButton("rename", `Rename ${preset.name}`, () => {
        renaming = preset;
        say("");
        render();
        list.querySelector(".is-renaming input").select();
      }),
      iconButton("trash", `Delete ${preset.name}`, () => remove(preset)));
    item.dataset.preset = preset.name;
    return item;
  }

  function focusRow(name) {
    list.querySelector(`[data-preset="${CSS.escape(name)}"] .icon-button`)?.focus();
  }

  function render() {
    signature = "";
    refresh();
  }

  /* Redraw only when something visible changed, so background polling never steals focus. */
  function refresh() {
    if (!state.config || !document.getElementById("field-MODEL")) return;
    const current = Routing.snapshot();
    const next = JSON.stringify([presets, current]);
    if (next === signature || (renaming && signature)) return;
    signature = next;
    exportButton.disabled = !presets.length;
    status.className = `preset-status ${message.kind}`;
    status.replaceChildren(message.text);
    if (message.undo) status.append(" ", button("Undo", "text-button", message.undo));
    list.replaceChildren(...(presets.length
      ? presets.map((preset) => row(preset, current))
      : [el("li", "preset-empty", icon("overview"), "No presets yet. Set up the routes above, then save them here.")]));
  }

  let loaded = false;
  document.addEventListener("fcc:change", () => {
    // Effort levels come from the server, so presets are checked once settings are in.
    if (!loaded && state.config) {
      loaded = true;
      presets = read();
    }
    refresh();
  });
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY || renaming) return;
    presets = read();
    render();
  });

  window.FccPresets = { all: () => presets, load };
})();
