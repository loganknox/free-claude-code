/* Start coding: the launchers this package installs (see [project.scripts] in pyproject.toml). */
(() => {
  "use strict";
  const { el, copyButton } = window.FccUi;
  const LAUNCHERS = [
    { command: "fcc-claude", name: "Claude Code" },
    { command: "fcc-codex", name: "Codex CLI" },
    { command: "fcc-opencode", name: "OpenCode CLI" },
    { command: "fcc-pi", name: "Pi" },
    { command: "fcc-cline", name: "Cline CLI" },
    { command: "fcc-hermes", name: "Hermes Agent" },
    { command: "fcc-dsh", name: "DeepSeek Harness" },
    { command: "fcc-grok", name: "Grok Build" },
    { command: "fcc-muse", name: "Muse Code" },
    { command: "fcc-agy", name: "Antigravity CLI" },
    { command: "fcc-aider", name: "Aider" },
  ];

  const title = el("h3", "", "Start coding");
  title.id = "startCodingTitle";
  const list = el("ul", "command-list");
  LAUNCHERS.forEach(({ command, name }) => {
    list.append(el("li", "", el("span", "command-name", name), el("code", "", command), copyButton(command, command)));
  });
  document.getElementById("startCoding").append(
    title,
    el("p", "panel-lead", "Run one of these in your project folder while this server is on. The agent itself must be installed."),
    list,
  );

  window.FccLaunchers = LAUNCHERS;
})();
