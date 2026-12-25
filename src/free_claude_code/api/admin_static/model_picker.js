/* The dialog that chooses a model for one route or fallback. */
(() => {
  "use strict";
  const { el, button, SearchList, closeOnBackdrop } = window.FccUi;
  const { splitModel } = window.FccRouting;
  let current = null;

  const title = el("h3");
  title.id = "modelPickerTitle";
  const hint = el("p", "picker-hint");
  hint.id = "modelPickerHint";
  const input = el("input", "search-field");
  input.type = "text";
  input.id = "modelPickerSearch";
  input.placeholder = "Search models or type provider/model";
  input.setAttribute("aria-label", "Search models");
  const extra = el("div", "picker-extra");
  const dialog = el("dialog", "integration-dialog picker-dialog");
  dialog.id = "modelPicker";
  dialog.setAttribute("aria-labelledby", title.id);
  dialog.setAttribute("aria-describedby", hint.id);
  const close = button("×", "ghost-button", () => dialog.close());
  close.setAttribute("aria-label", "Close");

  const list = new SearchList({
    input,
    id: "modelPickerOptions",
    label: "Models",
    getItems: (query) => items(query),
    emptyMessage: () =>
      state.modelOptions.length
        ? "No matching model. Type the full provider/model to use one that is not listed."
        : "No models found yet. Configure a provider, or type the full provider/model.",
    onChoose: (item) => {
      const choose = current.onChoose;
      dialog.close();
      choose(item.model);
    },
  });

  function items(query) {
    const entries = [];
    if (current.inherit) {
      entries.push({ label: "Use the default model", detail: current.inherit, icon: "overview", model: null });
    }
    for (const model of state.modelOptions) {
      const { providerId, modelId } = splitModel(model);
      const provider = connectedAccountDescriptor(providerId);
      entries.push({
        label: modelId,
        code: true,
        group: provider ? connectedAccountName(provider) : providerId,
        logo: provider?.logo_filename ?? "",
        keywords: `${model} ${state.modelLabels.get(model) || ""}`,
        model,
        exact: model === query,
      });
    }
    const typed = splitModel(query);
    if (typed.providerId && typed.modelId && !/\s/.test(query) && !state.modelOptions.includes(query)) {
      const known = connectedAccountDescriptor(typed.providerId);
      const entry = {
        label: query,
        code: true,
        detail: known ? "Not in the provider's list" : "Unknown provider",
        group: "Use what you typed",
        icon: "rename",
        model: query,
        always: true,
        exact: !!known,
      };
      // A full name is a choice, so it comes before the models it only resembles.
      if (known) entries.unshift(entry);
      else entries.push(entry);
    }
    return entries;
  }

  dialog.append(el("div", "section-heading", title, close), hint, input, list.element, extra);
  dialog.addEventListener("close", () => {
    const restoreFocus = current?.restoreFocus;
    current = null;
    input.value = "";
    // The control that opened the picker may have been redrawn while it was open.
    if (document.activeElement === document.body) restoreFocus?.();
  });
  closeOnBackdrop(dialog);
  document.body.append(dialog);

  /* options: { title, hint, model, inherit, query, onChoose, actions } */
  function open(options) {
    current = options;
    title.textContent = options.title;
    hint.textContent = options.hint || "";
    hint.hidden = !options.hint;
    input.value = options.query || "";
    extra.replaceChildren(...(options.actions || []).map(({ label, className, run }) => button(label, className, () => {
      dialog.close();
      run();
    })));
    extra.hidden = !extra.childElementCount;
    dialog.showModal();
    list.render((item) => item.model === options.model);
    input.focus();
  }

  window.FccModelPicker = { open };
})();
