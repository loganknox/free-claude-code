<p><picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="branding/hero.png">
  <img src="branding/hero.webp" alt="Free Claude Code. One terminal, any model." width="100%">
</picture></p>

### Keep the coding agent you like. Choose the model that answers.

A small server runs on your computer. Claude Code, Codex and ten other coding tools talk to it, and it passes each request to the provider you picked.

<img src="assets/admin-page.png" alt="The local admin page with a card for each model provider" width="100%">

You add your keys and pick models in this page. It only opens from your own computer.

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

macOS and Linux:

```sh
curl -fsSL "https://raw.githubusercontent.com/Alishahryar1/free-claude-code/main/scripts/install.sh" | sh
```

Windows PowerShell:

```powershell
& ([scriptblock]::Create((irm "https://raw.githubusercontent.com/Alishahryar1/free-claude-code/main/scripts/install.ps1")))
```

Start `fcc-server`, add a provider in the admin page, then run `fcc-claude`.

<br>

## Before you start

- "Free" depends on the provider. You need a key with a free tier, a paid account or a model on your own machine.
- Check your provider's terms, above all before you connect a ChatGPT or Copilot subscription.
- The optional Telegram and Discord control runs Claude Code without permission prompts. Anyone who controls that chat can run commands on your computer.
- The installer downloads and runs scripts from several other projects.

This project is not affiliated with or endorsed by Anthropic. Claude and Claude Code are trademarks of Anthropic.

<br>

## Licence and credits

[AGPL-3.0-only](LICENSE), copyright 2026 Ali Khokhar.

Logan Knox edition, 25 December 2026: new covers, graphics and README, without the original automation files. Based on [Alishahryar1/free-claude-code](https://github.com/Alishahryar1/free-claude-code) by Ali Khokhar, who wrote the software.

<br>

<a href="https://github.com/loganknox"><picture><source media="(prefers-reduced-motion: reduce)" srcset="branding/sign-still.svg"><img src="branding/sign.svg" alt="Logan Knox" width="100%"></picture></a>
