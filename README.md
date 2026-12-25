<p><picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="branding/hero.png">
  <img src="branding/hero.webp" alt="Free Claude Code. One terminal, any model." width="100%">
</picture></p>

### Keep the coding agent you like. Choose the model that answers.

A small server runs on your computer. Claude Code, Codex and ten other coding tools talk to it, and it passes each request to the provider you picked.

<picture><source media="(prefers-color-scheme: dark)" srcset="branding/overview-dark.webp"><img src="branding/overview-light.webp" alt="The Overview page: colored cables connect Default, Fable, Opus, Sonnet and Haiku to the provider and model that answers each one" width="100%"></picture>

Every cable is a real route. Drag a plug to another model, or use the keyboard, then apply. The page only opens from your own computer.

<br>

## What the panel does

- **Overview** shows which provider and model each route reaches, with its fallbacks and the command that starts each agent.
- **Routing presets** keep a set of routes under a name. You can export and import them, and they never contain keys.
- **Check all configured** tests your providers together and shows how long each one took.
- **Model catalogue** searches everything your providers offer and assigns a model to a route.
- <kbd>Ctrl</kbd> <kbd>K</kbd> finds any page, provider, preset or model.

It has a light and a dark theme and works on a phone screen. The design notes are in [DESIGN.md](DESIGN.md).

<br>

## One request, step by step

<picture><source media="(prefers-reduced-motion: reduce)" srcset="branding/flow-still.svg"><img src="branding/flow.svg" alt="Claude Code, Codex and ten more tools connect to one local server, which connects to cloud providers, your subscriptions and local models." width="100%"></picture>

<details>
<summary><b>See all 61 providers</b></summary>
<br>

NVIDIA NIM, OpenRouter, Groq, ClinePass, OpenAI / ChatGPT, OpenAI API, Anthropic, GitHub Copilot, xAI (Grok), Alibaba Cloud, QwenCloud Token Plan, QwenCloud Coding Plan, Together AI, DeepInfra, SiliconFlow, Nebius Token Factory, Chutes, Featherless AI, Agnes AI, ZenMux, W&B Inference, Azure OpenAI, Gemini, Google Vertex AI, DeepSeek, Mistral, Mistral Codestral, OpenCode Zen, OpenCode Go, Vercel AI Gateway, Amazon Bedrock, Hugging Face, Cohere, Wafer, Kimi, Kimi Code, Kilo.ai, MiniMax, Cerebras, SambaNova, Fireworks, Novita AI, Cloudflare, Z.ai Coding Plan, Z.ai API, TokenRouter, NaraRoute, Poolside AI, LLM7.io, Scaleway, Lightning AI, Experiential Labs, Cheaper Inference, OrcaRouter, Atlas Cloud, xKiro, Opper, Ollama Cloud, LM Studio, LLaMA.cpp, Ollama.

</details>

<br>

## Install

You need [uv](https://docs.astral.sh/uv/) 0.13.7 or later. It brings the right Python version.

```sh
uv tool install git+https://github.com/loganknox/free-claude-code
fcc-server
```

The panel opens at `http://127.0.0.1:8082/admin/overview`. Add a provider, choose a default model, then start your agent in your project folder:

```sh
fcc-claude
```

Claude Code, or the agent you prefer, must already be installed. `fcc-codex` starts Codex, and Overview lists the rest.

<br>

## Before you start

- "Free" depends on the provider. You need a key with a free tier, a paid account or a model on your own machine.
- Check your provider's terms, above all before you connect a ChatGPT or Copilot subscription.
- The optional Telegram and Discord control runs Claude Code without permission prompts. Anyone who controls that chat can run commands on your computer.
- `fcc-update` installs the original version. To update this edition, run the install command again with `--force`.

This project is not affiliated with or endorsed by Anthropic. Claude and Claude Code are trademarks of Anthropic.

<br>

## Licence and credits

[AGPL-3.0-only](LICENSE), copyright 2026 Ali Khokhar. The bundled fonts use the [SIL Open Font License](src/free_claude_code/api/admin_static/fonts).

Logan Knox edition, 25 December 2026: a redesigned admin interface with new functions, plus new covers, graphics and README, without the original automation files. Based on [Alishahryar1/free-claude-code](https://github.com/Alishahryar1/free-claude-code) by Ali Khokhar, who wrote the software.

<br>

<a href="https://github.com/loganknox"><picture><source media="(prefers-reduced-motion: reduce)" srcset="branding/sign-still.svg"><img src="branding/sign.svg" alt="Logan Knox" width="100%"></picture></a>
