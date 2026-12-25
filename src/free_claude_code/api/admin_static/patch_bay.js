/*
 * The patch bay: every model route on the left, the model it reaches on the right,
 * and a cable between them. It draws the live routing form, never its own copy.
 */
(() => {
  "use strict";
  const { el, button, icon, logo } = window.FccUi;
  const Routing = window.FccRouting;
  const SVG = "http://www.w3.org/2000/svg";
  const PLUG_LENGTH = 20;
  const bay = document.getElementById("patchBay");
  const guide = document.getElementById("setupGuide");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const caption = el("div", "bay-caption", el("span", "", "Model asked for"), el("span", "", "Where it goes"));
  const routeList = el("ul", "bay-routes");
  routeList.setAttribute("aria-label", "Routes");
  const outs = el("div", "bay-outs");
  outs.setAttribute("aria-label", "Destinations");
  outs.setAttribute("role", "group");
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "bay-cables");
  svg.setAttribute("aria-hidden", "true");
  const field = el("div", "bay-field", routeList, outs, svg);
  bay.append(caption, field);

  const cables = new Map();
  let model = null;
  let signature = "";
  let opened = false;
  let drag = null;
  let nextFocus = null;
  let pointerLast = false;
  let restoringFocus = false;

  /* ---------- What to draw ---------- */

  function destination(value) {
    const { providerId, modelId } = Routing.splitModel(value);
    const provider = connectedAccountDescriptor(providerId);
    const health = window.FccProviderTools.health(providerId);
    const discovered = state.startup?.startup?.providers?.[providerId] === "ready"
      ? state.startup.cached_models?.[providerId]
      : null;
    return {
      value,
      providerId,
      modelId,
      name: provider ? connectedAccountName(provider) : providerId || "No provider",
      logo: provider?.logo_filename ?? "",
      health,
      unlisted: Array.isArray(discovered) && discovered.length > 0 && !discovered.includes(modelId),
    };
  }

  function buildModel() {
    const routes = Routing.routes().map((route) => ({ ...route, target: route.model && destination(route.model) }));
    const fallbacks = Routing.fallbacks().map((entry, index) => ({
      id: `fallback-${index}`,
      index,
      entry,
      target: destination(entry.model),
    }));
    const providers = new Map();
    for (const { target } of [...routes, ...fallbacks]) {
      if (!target) continue;
      if (!providers.has(target.providerId)) providers.set(target.providerId, { ...target, models: new Map() });
      providers.get(target.providerId).models.set(target.value, target);
    }
    const spare = state.config.provider_status
      .filter((provider) => !providers.has(provider.provider_id) && window.FccProviderTools.isUsable(provider))
      .map((provider) => ({ id: provider.provider_id, name: connectedAccountName(provider), logo: provider.logo_filename ?? "" }));
    return {
      routes,
      fallbacks,
      providers: [...providers.values()].map((provider) => ({ ...provider, models: [...provider.models.values()] })),
      spare,
      fallbacksLocked: Routing.fallbacksLocked(),
      fallbacksChanged: Routing.fallbacksChanged(),
    };
  }

  /* ---------- Choosing a model ---------- */

  /* Putting focus back is not a request to follow that cable. */
  function focusRoute(key) {
    restoringFocus = true;
    routeList.querySelector(`[data-focus-key="${key}"]`)?.focus({ preventScroll: true });
    restoringFocus = false;
  }

  const focusSource = (key) => () => focusRoute(key);

  function changed(name, value) {
    window.FccUi.announce(`${name} now goes to ${value}. Apply to save.`);
  }

  function explainLock(name) {
    showMessage(`${name} is set by a process environment variable, so it cannot be changed here.`, "warn");
  }

  function explainDuplicate() {
    showMessage("That model is already in the fallback list.", "warn");
    window.FccUi.announce("That model is already in the fallback list.");
  }

  function assignRoute(route, value) {
    if (route.locked) return explainLock(route.name);
    if (Routing.setModel(route.id, value)) changed(route.name, value ?? "the default model");
  }

  function chooseRoute(route, query = "") {
    if (route.locked) return explainLock(route.name);
    const fallbackModel = model.routes.find((candidate) => candidate.id === "default")?.model;
    window.FccModelPicker.open({
      title: route.id === "default" ? "Default model" : `Model for ${route.name}`,
      hint: route.id === "default"
        ? "Used by every route without its own model."
        : `Used when your coding agent asks for ${route.name}.`,
      model: route.model,
      inherit: route.id === "default" ? null : fallbackModel || "Default",
      query,
      restoreFocus: focusSource(route.id),
      onChoose: (value) => assignRoute(route, value),
    });
  }

  function chooseFallback(fallback, query = "") {
    if (model.fallbacksLocked) return explainLock("The fallback list");
    const values = Routing.fallbacks();
    const { index } = fallback;
    // The list is redrawn, so say which fallback should have the focus afterwards.
    const reorder = (focusKey, message) => {
      nextFocus = focusKey;
      Routing.setFallbacks(values);
      window.FccUi.announce(`Fallback ${index + 1} ${message}. Apply to save.`);
    };
    const move = (offset) => {
      const [entry] = values.splice(index, 1);
      values.splice(index + offset, 0, entry);
      reorder(`fallback-${index + offset}`, `moved to position ${index + offset + 1}`);
    };
    const actions = [];
    if (index > 0) actions.push({ label: "Try earlier", className: "secondary-button", run: () => move(-1) });
    if (index < values.length - 1) actions.push({ label: "Try later", className: "secondary-button", run: () => move(1) });
    actions.push({ label: "Remove fallback", className: "danger-button", run: () => {
      values.splice(index, 1);
      reorder(values.length ? `fallback-${Math.max(0, index - 1)}` : "add-fallback", "removed");
    } });
    window.FccModelPicker.open({
      title: `Fallback ${index + 1}`,
      hint: "Tried in order when the chosen model fails before it starts answering.",
      model: fallback.entry.model,
      query,
      actions,
      restoreFocus: focusSource(fallback.id),
      onChoose: (value) => assignFallback(fallback, value),
    });
  }

  function assignFallback(fallback, value) {
    if (model.fallbacksLocked) return explainLock("The fallback list");
    const values = Routing.fallbacks();
    const entry = values[fallback.index];
    if (entry.model === value) return;
    const sameProvider = Routing.splitModel(entry.model).providerId === Routing.splitModel(value).providerId;
    values[fallback.index] = { ...entry, model: value, api_key_number: sameProvider ? entry.api_key_number ?? 1 : 1 };
    if (Routing.duplicateFallback(values)) return explainDuplicate();
    Routing.setFallbacks(values);
    changed(`Fallback ${fallback.index + 1}`, value);
  }

  function addFallback() {
    window.FccModelPicker.open({
      title: "Add a fallback",
      hint: "Tried in order when the chosen model fails before it starts answering.",
      restoreFocus: focusSource("add-fallback"),
      onChoose: (value) => {
        if (Routing.addFallback(value)) changed(`Fallback ${Routing.fallbacks().length}`, value);
        else explainDuplicate();
      },
    });
  }

  function fixProvider(target) {
    if (target.health.setup && connectedAccountDescriptor(target.providerId).kind !== "connected_account") {
      void openProviderDialog(target.providerId);
      return;
    }
    navigateToView("providers");
    window.FccProviderTools.show("all", target.health.setup ? target.name : "");
  }

  /* ---------- Markup ---------- */

  function jack(id) {
    const node = el("span", "jack");
    node.dataset.jack = id;
    return node;
  }

  function statusLine(health) {
    const name = { ok: "check", warn: "alert", error: "blocked" }[health.tone];
    const node = el("span", `bay-status ${health.tone}`, name ? icon(name) : null, health.text);
    if (health.detail) node.title = health.detail;
    return node;
  }

  function targetText(target) {
    return el("span", "route-target",
      el("span", "sr-only", "Goes to "),
      el("span", "route-provider", logo(target.logo), target.name),
      " ",
      el("code", "", target.modelId),
      " ",
      statusLine(target.unlisted ? { tone: "warn", text: "Not in the provider's list" } : target.health));
  }

  /* On a phone there is no cable to follow, so a route without a model names the one it inherits. */
  function inheritedText() {
    const target = model.routes.find((route) => route.id === "default")?.target;
    return target ? el("span", "route-inherits", el("span", "sr-only", "Goes to "), el("code", "", target.modelId)) : null;
  }

  function routeItem(route) {
    const notes = [];
    if (route.locked) notes.push("Locked by environment");
    else if (route.changed) notes.push("Not applied yet");
    if (!route.model) notes.push("Uses default");
    else if (route.effort !== "inherit" && route.effortLabel) notes.push(`Effort: ${route.effortLabel.toLowerCase()}`);
    const trigger = el("button", "route-button",
      el("span", "route-label", el("span", "route-name", route.name), " ", el("span", "route-note", notes.join(". "))),
      route.target ? targetText(route.target) : inheritedText(),
      jack(`from-${route.id}`));
    trigger.type = "button";
    trigger.dataset.focusKey = route.id;
    trigger.setAttribute("aria-haspopup", "dialog");
    if (route.locked) trigger.setAttribute("aria-disabled", "true");
    trigger.addEventListener("click", () => chooseRoute(route));
    const item = el("li", "bay-route", trigger);
    item.dataset.route = route.id;
    item.classList.toggle("is-changed", route.changed);
    item.classList.toggle("is-inherited", !route.model);
    if (route.id === "default") {
      const thru = el("span", "bay-thru");
      thru.setAttribute("aria-hidden", "true");
      thru.title = "Routes plugged in here use the default model";
      thru.dataset.drop = "inherit";
      model.routes.filter((other) => other.id !== "default").forEach((other) => {
        const port = el("span", `jack jack-small${other.model ? " jack-spare" : ""}`);
        port.dataset.jack = `thru-${other.id}`;
        thru.append(port);
      });
      item.append(thru);
    }
    watch(item, route.id);
    enableDrag(trigger.querySelector(".jack"), {
      route: route.id,
      locked: route.locked,
      inherit: route.id !== "default",
      assign: (value) => assignRoute(route, value),
      choose: (query) => chooseRoute(route, query),
    });
    return item;
  }

  function fallbackItem(fallback) {
    const trigger = el("button", "route-button",
      el("span", "route-label", el("span", "route-name", `Fallback ${fallback.index + 1}`)),
      targetText(fallback.target),
      jack(`from-${fallback.id}`));
    trigger.type = "button";
    trigger.dataset.focusKey = fallback.id;
    trigger.setAttribute("aria-haspopup", "dialog");
    if (model.fallbacksLocked) trigger.setAttribute("aria-disabled", "true");
    trigger.addEventListener("click", () => chooseFallback(fallback));
    const item = el("li", "bay-route bay-fallback", trigger);
    item.dataset.route = fallback.id;
    watch(item, fallback.id);
    enableDrag(trigger.querySelector(".jack"), {
      route: fallback.id,
      locked: model.fallbacksLocked,
      inherit: false,
      assign: (value) => assignFallback(fallback, value),
      choose: (query) => chooseFallback(fallback, query),
    });
    return item;
  }

  function providerItem(provider) {
    const head = el("div", "out-head", logo(provider.logo), el("strong", "", provider.name), statusLine(provider.health));
    if (provider.health.setup) head.append(button("Set up", "text-button", () => fixProvider(provider)));
    const list = el("ul", "out-models");
    provider.models.forEach((target) => {
      const users = [...model.routes, ...model.fallbacks].filter((source) => source.target?.value === target.value);
      const row = el("li", "out-model",
        el("span", "out-jacks", ...users.map((source) => jack(`to-${source.id}`))),
        el("code", "", target.modelId),
        target.unlisted ? el("span", "bay-status warn", icon("alert"), "Not in the provider's list") : null);
      row.dataset.drop = "model";
      row.dataset.model = target.value;
      watch(row, ...users.map((source) => source.id));
      list.append(row);
    });
    const node = el("section", "out-provider", head, list);
    node.dataset.drop = "provider";
    node.dataset.providerId = provider.providerId;
    return node;
  }

  function spareProviders() {
    if (!model.spare.length) return null;
    const list = el("div", "out-spare", el("span", "", "Ready, not in use"));
    model.spare.forEach((provider) => {
      const chip = el("span", "out-chip", logo(provider.logo), provider.name);
      chip.dataset.drop = "provider";
      chip.dataset.providerId = provider.id;
      list.append(chip);
    });
    return list;
  }

  /* ---------- Cables ---------- */

  function svgNode(tag, className) {
    const node = document.createElementNS(SVG, tag);
    node.setAttribute("class", className);
    return node;
  }

  function wantedCables() {
    const wanted = model.fallbacks.map((fallback) => ({ id: fallback.id, kind: "fallback", from: `from-${fallback.id}`, to: `to-${fallback.id}` }));
    model.routes.forEach((route) => wanted.push(route.model
      ? { id: route.id, kind: "route", from: `from-${route.id}`, to: `to-${route.id}` }
      : { id: route.id, kind: route.id === "default" ? "none" : "inherit", from: `from-${route.id}`, to: `thru-${route.id}` }));
    return wanted.filter((cable) => cable.kind !== "none");
  }

  function center(jackId, origin) {
    const box = field.querySelector(`[data-jack="${jackId}"]`).getBoundingClientRect();
    return { x: box.left + box.width / 2 - origin.left, y: box.top + box.height / 2 - origin.top };
  }

  function shape(kind, { x1, y1, x2, y2, slack }) {
    if (kind === "inherit") {
      const start = x1 + PLUG_LENGTH;
      const reach = 34 + Math.abs(y1 - y2) * 0.3;
      return `M${start} ${y1}C${start + reach * slack} ${y1} ${x2} ${y2 + (y1 - y2) * 0.75 * slack} ${x2} ${y2}`;
    }
    const start = x1 + PLUG_LENGTH;
    const end = x2 - PLUG_LENGTH;
    const span = end - start;
    const drop = y2 - y1;
    // The cable leaves both plugs level and hangs lowest nearer the lower end.
    const lean = Math.max(-0.16, Math.min(0.16, drop / 900));
    const low = { x: start + span * (0.5 + lean), y: Math.max(y1, y2) + (26 + Math.abs(span) * 0.05) * slack };
    const left = (low.x - start) * 0.5;
    const right = (end - low.x) * 0.5;
    return `M${start} ${y1}C${start + left * 0.8} ${y1} ${low.x - left} ${low.y} ${low.x} ${low.y}S${end - right * 0.8} ${y2} ${end} ${y2}`;
  }

  function plugShape(x, y, direction, thickness) {
    const length = PLUG_LENGTH * direction;
    const half = thickness / 2;
    return `M${x} ${y - half}H${x + length * 0.72}L${x + length} ${y - half * 0.62}V${y + half * 0.62}L${x + length * 0.72} ${y + half}H${x}A${half} ${half} 0 0 ${direction > 0 ? 1 : 0} ${x} ${y - half}Z`;
  }

  function createCable({ id, kind }) {
    const group = svgNode("g", `cable cable-${kind}`);
    group.dataset.route = id;
    const parts = {
      halo: svgNode("path", "cable-halo"),
      wire: svgNode("path", "cable-wire"),
      grip: svgNode("path", "cable-grip"),
      start: svgNode("path", "cable-plug"),
      end: kind === "inherit" ? svgNode("circle", "cable-plug") : svgNode("path", "cable-plug"),
    };
    group.append(parts.halo, parts.grip, parts.wire, parts.start, parts.end);
    parts.grip.addEventListener("mouseenter", () => isolate([id]));
    parts.grip.addEventListener("mouseleave", () => isolate(null));
    parts.grip.addEventListener("click", () => field.querySelector(`.bay-route[data-route="${id}"] .route-button`).click());
    return { id, kind, group, parts, now: null, goal: null, frame: 0 };
  }

  function draw(cable, position) {
    cable.now = position;
    const path = shape(cable.kind, position);
    for (const part of [cable.parts.halo, cable.parts.wire, cable.parts.grip]) part.setAttribute("d", path);
    const thickness = cable.kind === "fallback" ? 9 : 14;
    cable.parts.start.setAttribute("d", plugShape(position.x1, position.y1, 1, thickness));
    if (cable.kind === "inherit") {
      cable.parts.end.setAttribute("cx", position.x2);
      cable.parts.end.setAttribute("cy", position.y2);
      cable.parts.end.setAttribute("r", 6);
    } else {
      cable.parts.end.setAttribute("d", plugShape(position.x2, position.y2, -1, thickness));
    }
  }

  /* The free end travels to its jack, then the slack swings and settles. */
  function plugIn(cable, from, delay) {
    cancelAnimationFrame(cable.frame);
    const started = performance.now() + delay;
    draw(cable, from);
    const step = (time) => {
      const elapsed = Math.max(0, time - started) / 1000;
      const travel = 1 - (1 - Math.min(1, elapsed / 0.42)) ** 3;
      const settle = Math.max(0, elapsed - 0.3);
      const swing = elapsed < 0.3 ? 1 + elapsed : 1 + 0.3 * Math.exp(-6 * settle) * Math.cos(15 * settle);
      const { goal } = cable;
      if (elapsed > 1.2) {
        cable.frame = 0;
        draw(cable, goal);
        return;
      }
      draw(cable, {
        x1: goal.x1,
        y1: goal.y1,
        x2: from.x2 + (goal.x2 - from.x2) * travel,
        y2: from.y2 + (goal.y2 - from.y2) * travel,
        slack: swing,
      });
      cable.frame = requestAnimationFrame(step);
    };
    cable.frame = requestAnimationFrame(step);
  }

  function layout({ animate = false } = {}) {
    if (!model || state.activeView !== "overview" || !svg.checkVisibility()) return;
    const origin = field.getBoundingClientRect();
    svg.setAttribute("viewBox", `0 0 ${origin.width} ${origin.height}`);
    const wanted = wantedCables();
    const ids = new Set(wanted.map((cable) => `${cable.id}:${cable.kind}`));
    for (const [key, cable] of cables) {
      if (ids.has(key)) continue;
      cancelAnimationFrame(cable.frame);
      cable.group.remove();
      cables.delete(key);
    }
    const moving = animate && !reducedMotion.matches;
    wanted.forEach((spec, index) => {
      const key = `${spec.id}:${spec.kind}`;
      const from = center(spec.from, origin);
      const to = center(spec.to, origin);
      const goal = { x1: from.x, y1: from.y, x2: to.x, y2: to.y, slack: 1 };
      let cable = cables.get(key);
      const isNew = !cable;
      if (isNew) {
        cable = createCable(spec);
        cables.set(key, cable);
      }
      cable.goal = goal;
      svg.append(cable.group);
      const loose = { ...goal, x2: from.x + PLUG_LENGTH * 3, y2: from.y + 34 };
      if (moving && (isNew || Math.hypot(cable.now.x2 - goal.x2, cable.now.y2 - goal.y2) > 2)) {
        plugIn(cable, isNew ? loose : { ...cable.now, x1: goal.x1, y1: goal.y1 }, opened ? 0 : 120 + index * 90);
      } else if (!cable.frame) {
        draw(cable, goal);
      }
    });
    opened = true;
  }

  /* ---------- Following one cable ---------- */

  function watch(node, ...ids) {
    node.addEventListener("mouseenter", () => isolate(ids));
    node.addEventListener("mouseleave", () => isolate(null));
    // After a click the pointer already says what to follow.
    node.addEventListener("focusin", () => {
      if (!pointerLast && !restoringFocus) isolate(ids);
    });
    node.addEventListener("focusout", () => isolate(null));
  }

  function isolate(ids) {
    if (drag) return;
    const lit = new Set(ids || []);
    // A route plugged into Default continues along the default cable.
    if (ids && model.routes.some((route) => lit.has(route.id) && !route.model)) lit.add("default");
    field.classList.toggle("isolating", !!ids);
    field.querySelectorAll(".bay-route, .cable").forEach((node) => node.classList.toggle("lit", lit.has(node.dataset.route)));
    field.querySelectorAll(".out-model").forEach((row) => {
      const reached = [...model.routes, ...model.fallbacks].some((source) => lit.has(source.id) && source.target?.value === row.dataset.model);
      row.classList.toggle("lit", reached);
    });
    field.querySelectorAll(".out-provider").forEach((node) => node.classList.toggle("lit", node.querySelector(".lit") !== null));
  }

  /* ---------- Dragging a plug (mouse and pen; the picker does the same job by keyboard and touch) ---------- */

  function enableDrag(handle, options) {
    if (options.locked) return;
    handle.classList.add("can-drag");
    handle.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || event.pointerType === "touch" || !svg.checkVisibility()) return;
      const start = { x: event.clientX, y: event.clientY };
      let target = null;
      const move = (moveEvent) => {
        if (!drag && Math.hypot(moveEvent.clientX - start.x, moveEvent.clientY - start.y) < 6) return;
        const origin = field.getBoundingClientRect();
        const from = center(handle.dataset.jack, origin);
        if (!drag) {
          isolate(null);
          for (const cable of cables.values()) cable.group.classList.toggle("unplugged", cable.id === options.route);
          drag = createCable({ id: options.route, kind: options.route.startsWith("fallback") ? "fallback" : "route" });
          drag.group.classList.add("dragging");
          svg.append(drag.group);
          field.classList.add("is-dragging");
        }
        draw(drag, { x1: from.x, y1: from.y, x2: moveEvent.clientX - origin.left, y2: moveEvent.clientY - origin.top, slack: 1.2 });
        const under = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY)?.closest("[data-drop]");
        const next = under && field.contains(under) && (under.dataset.drop !== "inherit" || options.inherit) ? under : null;
        if (next !== target) {
          target?.classList.remove("drop-target");
          next?.classList.add("drop-target");
          target = next;
        }
      };
      const finish = (endEvent) => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", finish);
        window.removeEventListener("pointercancel", finish);
        if (!drag) return;
        // The button under the plug would otherwise treat the drop as a click.
        const swallow = (click) => {
          click.preventDefault();
          click.stopPropagation();
        };
        window.addEventListener("click", swallow, true);
        setTimeout(() => window.removeEventListener("click", swallow, true));
        const dropped = drag;
        dropped.group.remove();
        drag = null;
        field.classList.remove("is-dragging");
        target?.classList.remove("drop-target");
        for (const cable of cables.values()) cable.group.classList.remove("unplugged");
        if (!target || endEvent.type === "pointercancel") return;
        const cable = [...cables.values()].find((candidate) => candidate.id === options.route);
        if (cable) cable.now = dropped.now;
        if (target.dataset.drop === "model") options.assign(target.dataset.model);
        else if (target.dataset.drop === "inherit") options.assign(null);
        else options.choose(`${target.dataset.providerId}/`);
        layout({ animate: true });
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", finish);
      window.addEventListener("pointercancel", finish);
    });
  }

  /* ---------- First run ---------- */

  function renderGuide() {
    const providers = state.config.provider_status;
    const starting = !state.startup || Object.values(state.startup.startup.providers || {}).includes("starting") ||
      providers.some((provider) => provider.kind === "connected_account" && !state.authStatuses.get(provider.provider_id));
    const needed = !starting && !providers.some(window.FccProviderTools.isUsable);
    if (guide.hidden === !needed && (!needed || guide.childElementCount)) return;
    guide.hidden = !needed;
    if (!needed) {
      guide.replaceChildren();
      return;
    }
    const target = model.routes[0]?.target;
    const actions = el("div", "guide-actions");
    if (target?.health.setup) actions.append(button(`Set up ${target.name}`, "primary-button", () => fixProvider(target)));
    actions.append(button("See all providers", target?.health.setup ? "secondary-button" : "primary-button", () => {
      navigateToView("providers");
      window.FccProviderTools.show("all");
    }));
    guide.replaceChildren(
      el("div", "", el("h3", "", "Add your first provider"),
        el("p", "", "Requests have nowhere to go yet. Add an API key, sign in with an account, or start a local server such as Ollama.")),
      actions,
    );
  }

  /* ---------- Rendering ---------- */

  function render() {
    if (!state.config || !document.getElementById("field-MODEL")) return;
    const next = buildModel();
    const nextSignature = JSON.stringify(next);
    const first = !model;
    model = next;
    renderGuide();
    if (nextSignature === signature) {
      if (!opened) layout({ animate: true });
      return;
    }
    signature = nextSignature;
    const focusKey = nextFocus ?? (document.activeElement?.closest?.("#patchBay")
      ? document.activeElement.dataset.focusKey
      : null);
    nextFocus = null;
    isolate(null);
    routeList.replaceChildren(...model.routes.map(routeItem), ...model.fallbacks.map(fallbackItem));
    if (!model.fallbacksLocked) {
      const add = el("button", "route-button", el("span", "route-label", el("span", "route-name", "Add fallback")), el("span", "jack jack-empty", icon("plus")));
      add.type = "button";
      add.dataset.focusKey = "add-fallback";
      add.setAttribute("aria-haspopup", "dialog");
      add.addEventListener("click", addFallback);
      routeList.append(el("li", "bay-route bay-fallback bay-add", add));
    }
    routeList.querySelector(".bay-fallback")?.classList.add("bay-fallback-first");
    const spare = spareProviders();
    outs.replaceChildren(...model.providers.map(providerItem), ...(spare ? [spare] : []));
    if (focusKey) focusRoute(focusKey);
    layout({ animate: !first || !opened });
  }

  window.addEventListener("pointerdown", () => { pointerLast = true; }, true);
  window.addEventListener("keydown", () => { pointerLast = false; }, true);
  document.addEventListener("fcc:change", render);
  document.fonts?.ready.then(() => layout());
  new ResizeObserver(() => layout()).observe(field);
  render();

  window.FccPatchBay = {
    chooseRoute: (id) => {
      const route = model?.routes.find((candidate) => candidate.id === id);
      if (route) chooseRoute(route);
    },
  };
})();
