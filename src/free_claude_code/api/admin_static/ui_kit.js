/* Small DOM helpers shared by the Admin views. */
(() => {
  "use strict";
  const SVG = "http://www.w3.org/2000/svg";
  const ICONS = {
    overview: '<circle cx="5.5" cy="7" r="2.5"/><circle cx="18.5" cy="15" r="2.5"/><path d="M8 7c4 0 3 13 6 13 2 0 2-5 2-5"/>',
    providers: '<rect x="3.5" y="4.5" width="17" height="6" rx="1.5"/><rect x="3.5" y="13.5" width="17" height="6" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6"/>',
    model_config: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    messaging: '<path d="M4 5.5h16v11H10l-4.5 3.5v-3.5H4z"/>',
    integrations: '<path d="M9 3.5v5M15 3.5v5M6.5 8.5h11v3.5a5.5 5.5 0 0 1-11 0zM12 17.5v3"/>',
    code: '<path d="m5 7 5 5-5 5M12.5 17H19"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="m15.5 15.5 4.5 4.5"/>',
    system: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="1.5"/><path d="M9 20h6M12 16v4"/>',
    light: '<circle cx="12" cy="12" r="3.8"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
    dark: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="1.5"/><path d="M15.5 8.5v-4h-11v11h4"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    alert: '<path d="M12 4 2.8 19.5h18.4zM12 10v4M12 16.8h.01"/>',
    blocked: '<circle cx="12" cy="12" r="8"/><path d="m6.5 6.5 11 11"/>',
    model: '<path d="M12 3.5 19.5 8v8L12 20.5 4.5 16V8zM4.5 8l7.5 4.5L19.5 8M12 12.5v8"/>',
    rename: '<path d="M4.5 19.5h4L19 9l-4-4L4.5 15.5zM12.5 7.5l4 4"/>',
    trash: '<path d="M4 6.5h16M9.5 6.5v-2h5v2M6 6.5l1 13h10l1-13"/>',
    plus: '<path d="M12 6v12M6 12h12"/>',
  };

  function icon(name) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = ICONS[name];
    return svg;
  }

  function el(tag, className = "", ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children.filter((child) => child !== null && child !== undefined));
    return node.matches("input, textarea, form") ? window.FccFormControls.configure(node) : node;
  }

  function button(label, className, action) {
    const node = el("button", className, label);
    node.type = "button";
    if (action) node.addEventListener("click", () => action(node));
    return node;
  }

  function iconButton(name, label, action) {
    const node = el("button", "icon-button", icon(name));
    node.type = "button";
    node.setAttribute("aria-label", label);
    node.title = label;
    node.addEventListener("click", () => action(node));
    return node;
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  /* A copy button confirms in place, so the message is where the person is looking. */
  function copyButton(text, label) {
    const face = el("span", "", "Copy");
    const node = el("button", "secondary-button copy-button", icon("copy"), face);
    node.type = "button";
    node.setAttribute("aria-label", `Copy ${label}`);
    let timer;
    node.addEventListener("click", async () => {
      const copied = await copyText(text);
      face.textContent = copied ? "Copied" : "Not copied";
      node.querySelector(".icon").replaceWith(icon(copied ? "check" : "alert"));
      announce(copied ? `Copied ${text}` : `Could not copy. Select and copy ${text}`);
      clearTimeout(timer);
      timer = setTimeout(() => {
        face.textContent = "Copy";
        node.querySelector(".icon").replaceWith(icon("copy"));
      }, 1600);
    });
    return node;
  }

  function announce(message) {
    document.getElementById("liveRegion").textContent = message;
  }

  const LIGHT_LOGOS = new Set([
    "agnesai.svg", "anthropic.svg", "cline.svg", "githubcopilot.svg", "groq.svg", "kilocode.svg", "lmstudio.svg",
    "nebius.svg", "ollama.svg", "openai.svg", "opencode.svg", "openrouter.svg", "vercel.svg", "xai.svg", "zai.svg",
    "zenmux.svg",
  ]);
  const DARK_LOGOS = new Set(["atlascloud.svg", "opper.svg"]);
  const NEEDS_DARK_PLATE = new Set(["kimi-color.svg", "cerebras-color.svg", "featherless-color.svg"]);
  const NEEDS_LIGHT_PLATE = new Set(["deepinfra-color.svg", "llm7.png", "nararoute.png"]);

  /* Many logos are drawn in one flat colour for one background. Name the kind so CSS keeps them visible in both themes. */
  function logoTone(filename) {
    if (LIGHT_LOGOS.has(filename)) return "white";
    if (DARK_LOGOS.has(filename)) return "black";
    if (NEEDS_DARK_PLATE.has(filename)) return "dark-plate";
    if (NEEDS_LIGHT_PLATE.has(filename)) return "light-plate";
    return "colour";
  }

  function logo(filename) {
    if (!filename) return el("span", "provider-logo provider-logo-blank", icon("providers"));
    const image = el("img", "provider-logo");
    image.src = new URL(`providers/${filename}`, adminAssetBase);
    image.alt = "";
    image.width = 20;
    image.height = 20;
    image.dataset.tone = logoTone(filename);
    return image;
  }

  /*
   * A filterable list: the text field keeps focus and points at the active option.
   * Items: { label, detail, group, logo, icon, keywords, run, always, exact }.
   * An exact item is what the person typed in full, so Enter chooses it.
   */
  class SearchList {
    constructor({ input, id, label, getItems, onChoose, emptyMessage, limit = 200 }) {
      Object.assign(this, { input, getItems, onChoose, emptyMessage, limit });
      this.active = -1;
      this.shown = [];
      this.list = el("div", "search-list");
      this.list.id = id;
      this.list.setAttribute("role", "listbox");
      this.list.setAttribute("aria-label", label);
      this.note = el("p", "search-list-note");
      this.note.setAttribute("role", "status");
      this.element = el("div", "search-list-frame", this.list, this.note);
      input.setAttribute("role", "combobox");
      input.setAttribute("aria-autocomplete", "list");
      input.setAttribute("aria-expanded", "true");
      input.setAttribute("aria-controls", id);
      input.addEventListener("input", () => this.render());
      input.addEventListener("keydown", (event) => this.keydown(event));
      this.list.addEventListener("mousedown", (event) => event.preventDefault());
      this.list.addEventListener("mousemove", (event) => {
        const option = event.target.closest('[role="option"]');
        if (option) this.setActive(this.options.indexOf(option), false);
      });
      this.list.addEventListener("click", (event) => {
        const option = event.target.closest('[role="option"]');
        if (option) this.choose(this.options.indexOf(option));
      });
    }

    get options() {
      return [...this.list.querySelectorAll('[role="option"]')];
    }

    render(selected = (item) => item.exact) {
      const words = this.input.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
      const matches = this.getItems(this.input.value.trim()).filter((item) => {
        if (item.always) return true;
        const text = `${item.label} ${item.detail || ""} ${item.group || ""} ${item.keywords || ""}`.toLocaleLowerCase();
        return words.every((word) => text.includes(word));
      });
      this.shown = matches.slice(0, this.limit);
      this.list.replaceChildren();
      let group = null;
      let groupName = null;
      this.shown.forEach((item, index) => {
        if (item.group !== groupName || !group) {
          groupName = item.group;
          group = el("div", "search-list-group");
          group.setAttribute("role", "group");
          if (groupName) {
            const heading = el("div", "search-list-heading", groupName);
            heading.id = `${this.list.id}-group-${index}`;
            group.setAttribute("aria-labelledby", heading.id);
            group.append(heading);
          }
          this.list.append(group);
        }
        const option = el("div", "search-list-option", item.logo !== undefined ? logo(item.logo) : item.icon ? icon(item.icon) : null,
          el("span", "search-list-label", item.label), item.detail ? el("span", "search-list-detail", item.detail) : null);
        option.classList.toggle("is-code", !!item.code);
        option.id = `${this.list.id}-option-${index}`;
        option.setAttribute("role", "option");
        group.append(option);
      });
      const hidden = matches.length - this.shown.length;
      this.note.textContent = !matches.length ? this.emptyMessage() : hidden ? `${hidden} more. Keep typing to narrow the list.` : "";
      this.note.hidden = !this.note.textContent;
      this.setActive(Math.max(0, this.shown.findIndex(selected)));
    }

    setActive(index, scroll = true) {
      const options = this.options;
      if (!options.length) {
        this.active = -1;
        this.input.removeAttribute("aria-activedescendant");
        return;
      }
      this.active = Math.max(0, Math.min(index, options.length - 1));
      options.forEach((option, position) => option.setAttribute("aria-selected", String(position === this.active)));
      this.input.setAttribute("aria-activedescendant", options[this.active].id);
      if (scroll) {
        if (this.active === 0) this.list.scrollTop = 0;
        else options[this.active].scrollIntoView({ block: "nearest" });
      }
    }

    choose(index) {
      const item = this.shown[index];
      if (item) this.onChoose(item);
    }

    keydown(event) {
      const count = this.shown.length;
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[event.key];
      if (step && count) {
        event.preventDefault();
        const next = this.active + step;
        this.setActive(Math.abs(step) === 1 ? (next + count) % count : next);
      } else if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        this.choose(this.active);
      }
    }
  }

  /* Close a modal when the person clicks its backdrop. */
  function closeOnBackdrop(dialog) {
    dialog.addEventListener("mousedown", (event) => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
  }

  window.FccUi = { el, button, icon, iconButton, copyButton, copyText, announce, logo, logoTone, SearchList, closeOnBackdrop };
})();
