"""Theme, command palette, provider tools and the model catalogue."""

import json
import re

import pytest
from playwright.sync_api import Locator, Page, Route, expect

from e2e.navigation import assert_page_loaded


def open_view(page: Page, base_url: str, path: str = "") -> None:
    page.emulate_media(reduced_motion="reduce")
    assert_page_loaded(page.goto(f"{base_url}/admin{path}"))
    page.wait_for_function("state.modelOptions.length > 0").dispose()


def open_palette(page: Page, query: str = "") -> Locator:
    page.keyboard.press("Control+k")
    palette = page.get_by_role("dialog", name="Command palette", exact=True)
    expect(palette.get_by_role("combobox")).to_be_focused()
    palette.get_by_role("combobox").fill(query)
    return palette


def provider_names(page: Page) -> list[str]:
    return page.locator(
        "#providerGroups .provider-card:visible strong"
    ).all_inner_texts()


# Theme


def test_theme_follows_the_system_until_chosen(page: Page, admin_base_url: str) -> None:
    root = page.locator("html")
    page.emulate_media(color_scheme="dark")
    assert_page_loaded(page.goto(f"{admin_base_url}/admin"))
    expect(root).to_have_attribute("data-theme", "dark")
    page.emulate_media(color_scheme="light")
    expect(root).to_have_attribute("data-theme", "light")

    toggle = page.locator("#themeToggle")
    expect(toggle).to_have_accessible_name("Theme: System")
    toggle.click()
    expect(toggle).to_have_accessible_name("Theme: Light")
    toggle.click()
    expect(toggle).to_have_accessible_name("Theme: Dark")
    expect(root).to_have_attribute("data-theme", "dark")
    toggle.click()
    expect(toggle).to_have_accessible_name("Theme: System")
    expect(root).to_have_attribute("data-theme", "light")


def test_chosen_theme_is_set_before_the_page_is_drawn(
    page: Page, admin_base_url: str
) -> None:
    assert_page_loaded(page.goto(f"{admin_base_url}/admin"))
    page.evaluate("FccTheme.set('dark')")
    _ = page.add_init_script("""
      new MutationObserver((_, observer) => {
        if (!document.body) return;
        window.themeAtFirstBody = document.documentElement.dataset.theme;
        observer.disconnect();
      }).observe(document, { childList: true, subtree: true });
    """)
    assert_page_loaded(page.reload())
    assert page.evaluate("window.themeAtFirstBody") == "dark"


@pytest.mark.parametrize("theme", ["light", "dark"])
def test_text_colours_have_enough_contrast(
    page: Page, admin_base_url: str, theme: str
) -> None:
    assert_page_loaded(page.goto(f"{admin_base_url}/admin"))
    page.evaluate("theme => FccTheme.set(theme)", theme)
    low: list[object] = page.evaluate("""() => {
      const probe = document.body.appendChild(document.createElement('i'));
      const light = (token) => {
        probe.style.color = `var(${token})`;
        const parts = getComputedStyle(probe).color.match(/[\\d.]+/g).slice(0, 3).map((value) => {
          const part = value / 255;
          return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2];
      };
      const ratio = (a, b) => {
        const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
        return (high + 0.05) / (low + 0.05);
      };
      const checks = [['--on-ink', '--ink', 4.5]];
      for (const ground of ['--bg', '--surface']) {
        for (const text of ['--ink', '--muted', '--ok', '--warn', '--error']) checks.push([text, ground, 4.5]);
        for (const line of ['--line-strong']) checks.push([line, ground, 3]);
      }
      for (const cable of ['default', 'opus', 'sonnet', 'haiku', 'fable', 'fallback']) {
        checks.push([`--cable-${cable}`, '--surface', 3]);
      }
      return checks.map(([a, b, least]) => [a, b, ratio(a, b), least]).filter(([, , value, least]) => value < least);
    }""")
    assert low == []


# Command palette


def test_palette_opens_views_and_restores_focus(
    page: Page, admin_base_url: str
) -> None:
    open_view(page, admin_base_url)
    opener = page.get_by_role("button", name=re.compile("^Search"))
    opener.click()
    palette = page.get_by_role("dialog", name="Command palette", exact=True)
    search = palette.get_by_role("combobox")
    options = palette.get_by_role("option")
    expect(options.first).to_have_attribute("aria-selected", "true")
    page.keyboard.press("ArrowDown")
    expect(options.nth(1)).to_have_attribute("aria-selected", "true")
    assert search.get_attribute("aria-activedescendant") == options.nth(
        1
    ).get_attribute("id")
    page.keyboard.press("Escape")
    expect(palette).to_be_hidden()
    expect(opener).to_be_focused()

    _ = open_palette(page, "messag")
    page.keyboard.press("Enter")
    expect(palette).to_be_hidden()
    expect(page.locator("#pageTitle")).to_have_text("Messaging")


def test_palette_copies_models_and_reaches_providers_integrations_and_theme(
    page: Page, admin_base_url: str
) -> None:
    page.context.grant_permissions(["clipboard-read", "clipboard-write"])
    open_view(page, admin_base_url)
    _ = open_palette(page, "vendor model-b")
    page.keyboard.press("Enter")
    expect(page.locator("#liveRegion")).to_have_text(
        "Copied open_router/vendor/model-b"
    )
    assert (
        page.evaluate("navigator.clipboard.readText()") == "open_router/vendor/model-b"
    )
    _ = open_palette(page, "rack")
    page.keyboard.press("Enter")
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    _ = open_palette(page, "jetbrains")
    page.keyboard.press("Enter")
    expect(page.locator("#pageTitle")).to_have_text("Integrations")
    _ = open_palette(page, "groq")
    page.keyboard.press("Enter")
    expect(page.get_by_role("dialog", name="Groq", exact=True)).to_be_visible()
    # The palette does not open on top of another dialog.
    page.keyboard.press("Control+k")
    expect(page.locator("#commandPalette")).to_be_hidden()


def test_palette_reports_when_nothing_matches(page: Page, admin_base_url: str) -> None:
    open_view(page, admin_base_url)
    palette = open_palette(page, "zzzz")
    expect(palette).to_contain_text("Nothing matches.")
    page.keyboard.press("Enter")
    expect(palette).to_be_visible()


# Provider tools


def test_provider_search_and_filters(page: Page, admin_base_url: str) -> None:
    open_view(page, admin_base_url)
    everything = provider_names(page)
    show = page.get_by_role("radiogroup", name="Show providers")
    show.get_by_role("radio", name="Configured", exact=True).check()
    configured = provider_names(page)
    assert {"OpenRouter", "Groq"} <= set(configured)
    show.get_by_role("radio", name="Needs setup", exact=True).check()
    needs_setup = provider_names(page)
    assert "Cohere" in needs_setup and "Groq" not in needs_setup
    assert sorted(configured + needs_setup) == sorted(everything)
    show.get_by_role("radio", name="Local", exact=True).check()
    local = provider_names(page)
    assert "Ollama" in local and "Groq" not in local
    expect(page.get_by_role("heading", name="Cloud providers")).to_be_hidden()
    show.get_by_role("radio", name="Cloud", exact=True).check()
    assert sorted(local + provider_names(page)) == sorted(everything)

    show.get_by_role("radio", name="All", exact=True).check()
    page.get_by_role("searchbox", name="Search providers").fill("open rou")
    assert provider_names(page) == ["OpenRouter"]
    page.get_by_role("searchbox", name="Search providers").fill("no such provider")
    page.get_by_role("button", name="Clear search and filter", exact=True).click()
    assert provider_names(page) == everything


def test_check_all_reports_each_provider_and_its_time(
    page: Page, admin_base_url: str
) -> None:
    open_view(page, admin_base_url)
    tested: list[str] = []
    running = 0
    most = 0

    def answer(route: Route) -> None:
        nonlocal running, most
        running += 1
        most = max(most, running)
        provider = route.request.url.split("/")[-2]
        tested.append(provider)
        running -= 1
        if provider == "groq":
            route.fulfill(json={"ok": False, "message": "Key rejected."})
        else:
            route.fulfill(json={"ok": True, "models": ["one", "two"]})

    _ = page.route("**/admin/api/providers/*/test", answer)
    button = page.get_by_role("button", name="Check all configured", exact=True)
    button.click()
    summary = page.locator("#providerSummary")
    expect(summary).to_contain_text("answered.")
    expect(summary).to_contain_text("Not answering: Groq.")
    expect(summary).to_contain_text("Fastest:")
    expect(button).to_be_enabled()
    assert len(tested) == len(set(tested))
    assert {"open_router", "groq"} <= set(tested)
    good = page.locator('[data-provider="open_router"]')
    expect(good).to_contain_text("2 models available")
    expect(good.locator(".provider-timing")).to_have_text(
        re.compile(r"^Answered in [\d,]+ ms$")
    )
    bad = page.locator('[data-provider="groq"]')
    expect(bad).to_contain_text("Key rejected.")
    expect(bad.locator(".provider-timing")).to_have_text(
        re.compile(r"^Failed after [\d,]+ ms$")
    )


LOCAL_SERVERS = {"LM Studio", "LLaMA.cpp", "Ollama"}


def check_all(page: Page) -> Locator:
    button = page.get_by_role("button", name="Check all configured", exact=True)
    button.click()
    expect(button).to_be_enabled()
    return page.locator("#providerSummary")


def configured_providers(page: Page) -> set[str]:
    show = page.get_by_role("radiogroup", name="Show providers")
    show.get_by_role("radio", name="Configured", exact=True).check()
    return set(provider_names(page))


@pytest.mark.parametrize(
    "admin_base_url",
    [{"OPENROUTER_API_KEY": "", "GROQ_API_KEY": "", "CLOUDFLARE_API_TOKEN": ""}],
    indirect=True,
)
def test_first_run_does_not_report_local_servers_as_failures(
    page: Page, admin_base_url: str
) -> None:
    assert_page_loaded(page.goto(f"{admin_base_url}/admin"))
    summary = check_all(page)
    expect(summary).to_have_text(
        "No provider is set up yet. "
        "Local servers not running: LLaMA.cpp, LM Studio, Ollama."
    )
    assert configured_providers(page) == set()


@pytest.mark.parametrize(
    "admin_base_url",
    [{"MODEL_HAIKU": "ollama/qwen", "LM_STUDIO_BASE_URL": "http://localhost:4321/v1"}],
    indirect=True,
)
def test_local_servers_in_use_still_count_as_failures(
    page: Page, admin_base_url: str
) -> None:
    open_view(page, admin_base_url)
    summary = check_all(page)
    expect(summary).to_contain_text("Local servers not running: LLaMA.cpp.")
    expect(summary).to_contain_text(re.compile("Not answering: .*LM Studio.*Ollama"))
    assert configured_providers(page) & LOCAL_SERVERS == {"LM Studio", "Ollama"}


# Model catalogue


def open_catalogue(page: Page, base_url: str) -> Locator:
    open_view(page, base_url, "/model_config")
    page.get_by_role("tab", name="Available models", exact=True).click()
    return page.get_by_role("tabpanel", name="Available models")


def test_catalogue_searches_and_copies_models(page: Page, admin_base_url: str) -> None:
    page.context.grant_permissions(["clipboard-read", "clipboard-write"])
    catalogue = open_catalogue(page, admin_base_url)
    group = catalogue.locator('[data-provider="open_router"]')
    expect(group.get_by_role("heading")).to_contain_text("OpenRouter")
    expect(group.locator('li[data-model="open_router/e2e-default"]')).to_contain_text(
        "Default"
    )
    search = catalogue.get_by_role("searchbox", name="Search available models")
    search.fill("model-b")
    expect(catalogue.locator("li")).to_have_count(1)
    catalogue.get_by_role(
        "button", name="Copy open_router/vendor/model-b", exact=True
    ).click()
    assert (
        page.evaluate("navigator.clipboard.readText()") == "open_router/vendor/model-b"
    )
    search.fill("no such model")
    expect(catalogue).to_contain_text("No matching models")
    catalogue.get_by_role("button", name="Clear search", exact=True).click()
    assert catalogue.locator("li").count() > 1


def test_catalogue_assigns_a_model_from_the_keyboard(
    page: Page, admin_base_url: str
) -> None:
    catalogue = open_catalogue(page, admin_base_url)
    row = catalogue.locator('li[data-model="open_router/vendor/model-a"]')
    use_for = row.get_by_role("button", name=re.compile("for a route$"))
    use_for.press("Enter")
    menu = page.get_by_role("menu", name="Use this model for")
    # MODEL is set in the environment, so Default is not offered.
    expect(menu.get_by_role("menuitem", name="Default")).to_be_disabled()
    expect(menu.get_by_role("menuitem", name="Fable")).to_be_focused()
    page.keyboard.press("ArrowDown")
    page.keyboard.press("Enter")
    expect(menu).to_be_hidden()
    expect(use_for).to_be_focused()
    expect(row).to_contain_text("Opus")
    expect(page.locator("#messageArea")).to_contain_text("Apply to save")
    use_for.click()
    menu.get_by_role("menuitem", name="Fallback").click()
    expect(row).to_contain_text("Fallback 1")
    page.get_by_role("tab", name="Routing", exact=True).click()
    expect(page.locator("#field-MODEL_OPUS")).to_have_value(
        "open_router/vendor/model-a"
    )
    saved: list[dict[str, str | int]] = json.loads(
        page.locator("#field-MODEL_FALLBACKS").input_value()
    )
    assert [entry["model"] for entry in saved] == ["open_router/vendor/model-a"]
