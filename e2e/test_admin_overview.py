"""Overview: the patch bay, launch commands and routing presets."""

import json
import re
import tomllib
from pathlib import Path

import pytest
from playwright.sync_api import Locator, Page, expect

from e2e.layout import visible_bounds
from e2e.navigation import assert_page_loaded

ROUTES = ["Default", "Fable", "Opus", "Sonnet", "Haiku"]
EMPTY = {"OPENROUTER_API_KEY": "", "GROQ_API_KEY": "", "CLOUDFLARE_API_TOKEN": ""}


def open_overview(page: Page, base_url: str) -> Locator:
    page.emulate_media(reduced_motion="reduce")
    assert_page_loaded(page.goto(f"{base_url}/admin/overview"))
    bay = page.get_by_role("region", name="Model routes", exact=True)
    expect(route(page, "Default")).to_contain_text("OpenRouter")
    page.wait_for_function("state.modelOptions.length > 0").dispose()
    return bay


def route(page: Page, name: str) -> Locator:
    return page.locator("#patchBay .route-button").filter(
        has=page.locator(".route-name", has_text=re.compile(f"^{name}$"))
    )


def choose_model(page: Page, name: str, query: str) -> None:
    route(page, name).click()
    picker = page.get_by_role("dialog")
    picker.get_by_role("combobox", name="Search models").fill(query)
    page.keyboard.press("Enter")
    expect(picker).to_be_hidden()


def test_overview_is_the_first_view_and_admin_still_opens_providers(
    page: Page, admin_base_url: str
) -> None:
    assert_page_loaded(page.goto(f"{admin_base_url}/admin"))
    expect(page.locator("#pageTitle")).to_have_text("Providers")
    expect(page.locator(".nav-link").first).to_have_text("Overview")
    page.get_by_role("button", name="Overview", exact=True).click()
    expect(page).to_have_url(f"{admin_base_url}/admin/overview")
    expect(page.locator("#pageTitle")).to_have_text("Overview")
    _ = page.go_back()
    expect(page.locator("#pageTitle")).to_have_text("Providers")


@pytest.mark.parametrize(
    "admin_base_url",
    [
        {
            "MODEL_OPUS": "groq/vendor/big",
            "MODEL_FALLBACKS": json.dumps(
                [
                    {"model": "open_router/vendor/model-a", "reasoning": "inherit"},
                ]
            ),
        }
    ],
    indirect=True,
)
def test_patch_bay_draws_the_configured_routes(page: Page, admin_base_url: str) -> None:
    bay = open_overview(page, admin_base_url)
    choose_model(page, "Sonnet", "nowhere/lost-model")
    expect(bay.locator(".route-name")).to_have_text([*ROUTES, "Fallback 1"])
    expect(route(page, "Opus")).to_contain_text("vendor/big")
    expect(route(page, "Opus")).to_contain_text("Locked by environment")
    expect(route(page, "Fable")).to_contain_text("Uses default")
    expect(route(page, "Sonnet")).to_contain_text("Unknown provider")
    # One cable per route and fallback. Routes without a model plug into Default.
    expect(bay.locator(".cable-route")).to_have_count(3)
    expect(bay.locator(".cable-inherit")).to_have_count(2)
    expect(bay.locator(".cable-fallback")).to_have_count(1)
    lost = bay.locator(".out-provider", has_text="nowhere")
    expect(lost).to_contain_text("Unknown provider")
    # Every free end lands on its own jack.
    misses: int = page.evaluate("""() => {
      const box = document.querySelector('.bay-field').getBoundingClientRect();
      return [...document.querySelectorAll('.cable-route')].filter((cable) => {
        const jack = document.querySelector(`[data-jack="to-${cable.dataset.route}"]`).getBoundingClientRect();
        const wire = cable.querySelector('.cable-wire');
        const end = wire.getPointAtLength(wire.getTotalLength());
        return Math.hypot(end.x + 20 + box.left - jack.left - jack.width / 2,
          end.y + box.top - jack.top - jack.height / 2) > 1.5;
      }).length;
    }""")
    assert misses == 0


def test_locked_route_explains_why_it_cannot_change(
    page: Page, admin_base_url: str
) -> None:
    _ = open_overview(page, admin_base_url)
    route(page, "Default").press("Enter")
    expect(page.get_by_role("dialog")).to_have_count(0)
    expect(page.locator("#messageArea")).to_contain_text("process environment variable")


def test_repatching_uses_the_form_and_apply_saves_it(
    page: Page, admin_base_url: str
) -> None:
    _ = open_overview(page, admin_base_url)
    expect(page.locator("#applyButton")).to_be_disabled()
    choose_model(page, "Sonnet", "model-b")
    expect(route(page, "Sonnet")).to_contain_text("vendor/model-b")
    expect(route(page, "Sonnet")).to_contain_text("Not applied yet")
    expect(route(page, "Sonnet")).to_be_focused()
    expect(page.locator("#field-MODEL_SONNET")).to_have_value(
        "open_router/vendor/model-b"
    )
    page.get_by_role("button", name="Apply", exact=True).click()
    expect(page.locator("#messageArea")).to_have_text("Applied")
    expect(route(page, "Sonnet")).not_to_contain_text("Not applied yet")
    assert_page_loaded(page.reload())
    expect(route(page, "Sonnet")).to_contain_text("vendor/model-b")

    route(page, "Sonnet").click()
    page.get_by_role("option", name="Use the default model").click()
    expect(route(page, "Sonnet")).to_contain_text("Uses default")
    expect(page.locator("#field-MODEL_SONNET")).to_have_value("None")
    page.get_by_role("button", name="Discard", exact=True).click()
    expect(route(page, "Sonnet")).to_contain_text("vendor/model-b")
    expect(page.locator("#applyButton")).to_be_disabled()
    expect(page.locator("#discardButton")).to_be_hidden()


def test_patch_bay_works_with_only_a_keyboard(page: Page, admin_base_url: str) -> None:
    bay = open_overview(page, admin_base_url)
    route(page, "Haiku").focus()
    expect(bay.locator(".bay-route.lit .route-name")).to_have_text(["Default", "Haiku"])
    page.keyboard.press("Enter")
    picker = page.get_by_role("dialog", name="Model for Haiku", exact=True)
    search = picker.get_by_role("combobox", name="Search models")
    expect(search).to_be_focused()
    page.keyboard.type("vendor model")
    first = search.get_attribute("aria-activedescendant")
    page.keyboard.press("ArrowDown")
    second = search.get_attribute("aria-activedescendant")
    assert first != second
    expect(page.locator(f"#{second}")).to_have_attribute("aria-selected", "true")
    page.keyboard.press("Enter")
    expect(route(page, "Haiku")).to_be_focused()
    expect(route(page, "Haiku")).to_contain_text("vendor/model-b")
    page.keyboard.press("Enter")
    page.keyboard.press("Escape")
    expect(picker).to_be_hidden()
    expect(route(page, "Haiku")).to_be_focused()


def test_picker_accepts_a_model_that_is_not_listed(
    page: Page, admin_base_url: str
) -> None:
    _ = open_overview(page, admin_base_url)
    choose_model(page, "Opus", "open_router/vendor/unlisted")
    expect(route(page, "Opus")).to_contain_text("Not in the provider's list")
    route(page, "Opus").click()
    page.get_by_role("dialog").get_by_role("combobox").fill("nothing-like-this")
    expect(page.get_by_role("dialog")).to_contain_text("No matching model")


def test_picker_assigns_exactly_what_was_typed(page: Page, admin_base_url: str) -> None:
    _ = open_overview(page, admin_base_url)
    opus = page.locator("#field-MODEL_OPUS")
    # Starts like two listed models, and must not become one of them.
    choose_model(page, "Opus", "open_router/vendor/model")
    expect(opus).to_have_value("open_router/vendor/model")
    choose_model(page, "Opus", "open_router/vendor/model-b")
    expect(opus).to_have_value("open_router/vendor/model-b")
    # "Use the default model" names this model too, and comes first in the list.
    page.evaluate("FccRouting.setModel('opus', 'open_router/other')")
    choose_model(page, "Opus", "open_router/e2e-default")
    expect(opus).to_have_value("open_router/e2e-default")
    # Without a provider in front it is a search.
    choose_model(page, "Opus", "vendor/model-a")
    expect(opus).to_have_value("open_router/vendor/model-a")


def test_dragging_a_plug_moves_the_route(page: Page, admin_base_url: str) -> None:
    bay = open_overview(page, admin_base_url)
    choose_model(page, "Opus", "model-a")

    def drag(name: str, target: Locator) -> None:
        start = visible_bounds(bay.locator(f'[data-jack="from-{name}"]'))
        end = visible_bounds(target)
        page.mouse.move(
            start["x"] + start["width"] / 2, start["y"] + start["height"] / 2
        )
        page.mouse.down()
        page.mouse.move(start["x"] + 80, start["y"], steps=3)
        page.mouse.move(
            end["x"] + end["width"] / 2, end["y"] + end["height"] / 2, steps=5
        )
        page.mouse.up()

    drag("haiku", bay.locator('[data-model="open_router/vendor/model-a"]'))
    expect(page.locator("#field-MODEL_HAIKU")).to_have_value(
        "open_router/vendor/model-a"
    )
    expect(page.get_by_role("dialog")).to_have_count(0)
    drag("haiku", bay.locator(".bay-thru"))
    expect(page.locator("#field-MODEL_HAIKU")).to_have_value("None")


def test_fallbacks_can_be_added_reordered_and_removed(
    page: Page, admin_base_url: str
) -> None:
    _ = open_overview(page, admin_base_url)
    choose_model(page, "Add fallback", "model-a")
    choose_model(page, "Add fallback", "model-b")
    route(page, "Fallback 2").click()
    page.get_by_role("button", name="Try earlier", exact=True).click()
    expect(route(page, "Fallback 1")).to_contain_text("vendor/model-b")
    route(page, "Fallback 1").click()
    page.get_by_role("button", name="Remove fallback", exact=True).click()
    expect(route(page, "Fallback 2")).to_have_count(0)
    saved: list[dict[str, str | int]] = json.loads(
        page.locator("#field-MODEL_FALLBACKS").input_value()
    )
    assert [entry["model"] for entry in saved] == ["open_router/vendor/model-a"]


def test_fallback_changes_are_announced_and_keep_focus(
    page: Page, admin_base_url: str
) -> None:
    _ = open_overview(page, admin_base_url)
    choose_model(page, "Add fallback", "model-a")
    choose_model(page, "Add fallback", "model-b")
    said = page.locator("#liveRegion")
    route(page, "Fallback 1").press("Enter")
    page.get_by_role("button", name="Try later", exact=True).press("Enter")
    expect(said).to_have_text("Fallback 1 moved to position 2. Apply to save.")
    expect(route(page, "Fallback 2")).to_be_focused()
    expect(route(page, "Fallback 2")).to_contain_text("vendor/model-a")
    for number, focused in ((2, "Fallback 1"), (1, "Add fallback")):
        route(page, f"Fallback {number}").press("Enter")
        page.get_by_role("button", name="Remove fallback", exact=True).press("Enter")
        expect(said).to_have_text(f"Fallback {number} removed. Apply to save.")
        expect(route(page, focused)).to_be_focused()


def test_fallback_cannot_become_a_copy_of_another(
    page: Page, admin_base_url: str
) -> None:
    _ = open_overview(page, admin_base_url)
    choose_model(page, "Add fallback", "model-a")
    choose_model(page, "Add fallback", "model-b")
    choose_model(page, "Fallback 2", "model-a")
    expect(page.locator("#messageArea")).to_contain_text("already in the fallback list")
    expect(route(page, "Fallback 2")).to_contain_text("vendor/model-b")
    # The same model with another key is a different fallback.
    page.evaluate("""() => FccRouting.setFallbacks([
      { model: 'open_router/vendor/model-a', reasoning: 'inherit', api_key_number: 1 },
      { model: 'open_router/vendor/model-b', reasoning: 'inherit', api_key_number: 2 },
    ])""")
    choose_model(page, "Fallback 2", "model-a")
    expect(route(page, "Fallback 2")).to_contain_text("vendor/model-a")


def test_discard_keeps_keyboard_focus_on_the_page(
    page: Page, admin_base_url: str
) -> None:
    _ = open_overview(page, admin_base_url)
    choose_model(page, "Opus", "model-a")
    page.get_by_role("button", name="Discard", exact=True).press("Enter")
    expect(page.locator("#messageArea")).to_have_text("Changes discarded.")
    expect(page.locator("#pageTitle")).to_be_focused()


@pytest.mark.parametrize("theme", ["light", "dark"])
def test_following_a_cable_keeps_the_other_routes_readable(
    page: Page, admin_base_url: str, theme: str
) -> None:
    bay = open_overview(page, admin_base_url)
    page.evaluate("theme => FccTheme.set(theme)", theme)
    choose_model(page, "Opus", "nowhere/lost-model")
    choose_model(page, "Sonnet", "model-b")
    route(page, "Sonnet").hover()
    expect(bay.locator(".isolating")).to_have_count(1)
    low: list[str] = page.evaluate("""() => {
      const channels = (color) => color.match(/[\\d.]+/g).slice(0, 3).map(Number);
      const light = (rgb) => {
        const [r, g, b] = rgb.map((value) => {
          const part = value / 255;
          return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const ground = channels(getComputedStyle(document.getElementById('patchBay')).backgroundColor);
      return [...document.querySelectorAll('.route-name, .route-note:not(:empty), .out-head strong, .out-model code, #patchBay .bay-status')]
        .filter((node) => node.checkVisibility())
        .flatMap((node) => {
          let opacity = 1;
          for (let at = node; at; at = at.parentElement) opacity *= Number(getComputedStyle(at).opacity);
          const seen = channels(getComputedStyle(node).color).map((value, index) => value * opacity + ground[index] * (1 - opacity));
          const [high, low] = [light(seen), light(ground)].sort((a, b) => b - a);
          const ratio = (high + 0.05) / (low + 0.05);
          return ratio < 4.5 ? [`${node.textContent} ${ratio.toFixed(2)}`] : [];
        });
    }""")
    assert low == []
    faded: str = page.evaluate(
        "getComputedStyle(document.querySelector('.cable[data-route=opus]')).opacity"
    )
    assert float(faded) < 0.3


def test_board_returns_to_normal_after_a_choice(
    page: Page, admin_base_url: str
) -> None:
    bay = open_overview(page, admin_base_url)
    route(page, "Opus").click()
    page.mouse.move(1, 1)
    page.get_by_role("option", name="vendor/model-a").click()
    page.mouse.move(1, 1)
    expect(route(page, "Opus")).to_contain_text("vendor/model-a")
    expect(route(page, "Opus")).to_be_focused()
    expect(bay.locator(".isolating")).to_have_count(0)
    route(page, "Opus").click()
    page.get_by_role("button", name="Close", exact=True).click()
    page.mouse.move(1, 1)
    expect(route(page, "Opus")).to_be_focused()
    expect(bay.locator(".isolating")).to_have_count(0)
    page.keyboard.press("Tab")
    expect(bay.locator(".isolating")).to_have_count(1)


@pytest.mark.parametrize("admin_base_url", [EMPTY], indirect=True)
def test_first_run_guides_to_a_provider(page: Page, admin_base_url: str) -> None:
    assert_page_loaded(page.goto(f"{admin_base_url}/admin/overview"))
    guide = page.locator("#setupGuide")
    expect(guide).to_contain_text("Add your first provider", timeout=20_000)
    expect(route(page, "Default")).to_contain_text("Needs setup")
    guide.get_by_role("button", name="Set up OpenRouter", exact=True).click()
    expect(page.get_by_role("dialog", name="OpenRouter", exact=True)).to_be_visible()
    page.keyboard.press("Escape")
    guide.get_by_role("button", name="See all providers", exact=True).click()
    expect(page.locator("#pageTitle")).to_have_text("Providers")


def test_phone_stacks_each_route_above_its_model(
    page: Page, admin_base_url: str
) -> None:
    page.set_viewport_size({"width": 390, "height": 844})
    bay = open_overview(page, admin_base_url)
    expect(bay.locator(".bay-cables")).to_be_hidden()
    expect(bay.locator(".bay-outs")).to_be_hidden()
    default = route(page, "Default")
    expect(default.locator(".route-target")).to_be_visible()
    name = visible_bounds(default.locator(".route-name"))
    model = visible_bounds(default.locator("code"))
    assert model["y"] > name["y"] + name["height"]
    choose_model(page, "Opus", "model-a")
    expect(route(page, "Opus").locator("code")).to_have_text("vendor/model-a")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    # A route without its own model says which one it reaches.
    expect(route(page, "Fable").locator("code")).to_have_text("e2e-default")
    expect(route(page, "Fable").locator("code")).to_be_visible()


@pytest.mark.parametrize("width", [768, 820, 960])
def test_tablet_keeps_the_cables(page: Page, admin_base_url: str, width: int) -> None:
    page.set_viewport_size({"width": width, "height": 1100})
    bay = open_overview(page, admin_base_url)
    choose_model(page, "Opus", "model-a")
    expect(bay.locator(".bay-cables")).to_be_visible()
    expect(bay.locator(".cable-route")).to_have_count(2)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    ports = visible_bounds(bay.locator(".bay-thru"))
    outs = visible_bounds(bay.locator(".bay-outs"))
    panel = visible_bounds(bay)
    assert ports["x"] + ports["width"] + 20 <= outs["x"]
    assert outs["x"] + outs["width"] <= panel["x"] + panel["width"]


@pytest.mark.parametrize("height", [560, 640, 700])
def test_short_window_shows_the_whole_rail(
    page: Page, admin_base_url: str, height: int
) -> None:
    page.set_viewport_size({"width": 1024, "height": height})
    _ = open_overview(page, admin_base_url)
    assert page.locator(".sidebar").evaluate(
        "rail => rail.scrollHeight <= rail.clientHeight"
    )


def test_start_coding_lists_every_installed_launcher(
    page: Page, admin_base_url: str
) -> None:
    project: dict[str, dict[str, dict[str, str]]] = tomllib.loads(
        (Path(__file__).parents[1] / "pyproject.toml").read_text(encoding="utf-8")
    )
    launchers = {
        name
        for name, target in project["project"]["scripts"].items()
        if ".launchers." in target
    }
    page.context.grant_permissions(["clipboard-read", "clipboard-write"])
    _ = open_overview(page, admin_base_url)
    panel = page.get_by_role("region", name="Start coding", exact=True)
    assert set(panel.locator("code").all_text_contents()) == launchers
    panel.get_by_role("button", name="Copy fcc-codex", exact=True).click()
    assert page.evaluate("navigator.clipboard.readText()") == "fcc-codex"


def presets(page: Page) -> Locator:
    return page.get_by_role("region", name="Routing presets", exact=True)


def save_preset(page: Page, name: str) -> None:
    panel = presets(page)
    panel.get_by_role("textbox", name="Preset name").fill(name)
    panel.get_by_role("button", name="Save current routes", exact=True).click()


def test_preset_saves_loads_renames_and_deletes_routing(
    page: Page, admin_base_url: str
) -> None:
    _ = open_overview(page, admin_base_url)
    panel = presets(page)
    choose_model(page, "Opus", "model-a")
    choose_model(page, "Add fallback", "model-b")
    save_preset(page, "Two models")
    expect(page.locator("#presetStatus")).to_have_text("Saved “Two models”.")
    save_preset(page, "two models")
    expect(page.locator("#presetStatus")).to_contain_text("already exists")

    assert_page_loaded(page.reload())
    expect(route(page, "Opus")).to_contain_text("Uses default")
    panel.get_by_role("button", name="Load Two models", exact=True).click()
    expect(route(page, "Opus")).to_contain_text("vendor/model-a")
    expect(route(page, "Fallback 1")).to_contain_text("vendor/model-b")
    expect(page.locator("#applyButton")).to_be_enabled()

    panel.get_by_role("button", name="Rename Two models", exact=True).click()
    name = panel.get_by_role("textbox", name="New name for Two models")
    expect(name).to_be_focused()
    name.fill("Pair")
    name.press("Enter")
    expect(panel.locator(".preset-name strong")).to_have_text("Pair")
    panel.get_by_role("button", name="Delete Pair", exact=True).click()
    expect(panel).to_contain_text("No presets yet")
    panel.get_by_role("button", name="Undo", exact=True).click()
    expect(panel.locator(".preset-name strong")).to_have_text("Pair")


def test_loading_a_preset_keeps_focus_and_says_when_nothing_changes(
    page: Page, admin_base_url: str
) -> None:
    _ = open_overview(page, admin_base_url)
    panel = presets(page)
    save_preset(page, "Saved routes")
    choose_model(page, "Opus", "model-a")
    save_preset(page, "Opus on A")
    status = page.locator("#presetStatus")
    panel.get_by_role("button", name="Load Saved routes", exact=True).press("Enter")
    expect(status).to_have_text(
        "Loaded “Saved routes”. These routes are already in use."
    )
    expect(page.locator("#applyButton")).to_be_disabled()
    expect(panel.get_by_role("button", name="Rename Saved routes")).to_be_focused()
    panel.get_by_role("button", name="Load Opus on A", exact=True).press("Enter")
    expect(status).to_have_text("Loaded “Opus on A”. Apply to start using it.")
    expect(panel.get_by_role("button", name="Rename Opus on A")).to_be_focused()


def test_presets_hold_routing_fields_only_and_survive_a_round_trip(
    page: Page, admin_base_url: str, tmp_path: Path
) -> None:
    _ = open_overview(page, admin_base_url)
    choose_model(page, "Haiku", "model-a")
    save_preset(page, "Small")
    stored: str = page.evaluate("localStorage.getItem('fcc.routingPresets')")
    saved: list[dict[str, dict[str, object]]] = json.loads(stored)
    routing = saved[0]["routing"]
    assert set(routing) == {
        "MODEL",
        "MODEL_FABLE",
        "MODEL_OPUS",
        "MODEL_SONNET",
        "MODEL_HAIKU",
        "MODEL_FALLBACKS",
        "REASONING_POLICY",
        "REASONING_FABLE",
        "REASONING_OPUS",
        "REASONING_SONNET",
        "REASONING_HAIKU",
    }
    assert re.search("(?i)key(?!_number)|token|secret", stored) is None

    with page.expect_download() as download:
        presets(page).get_by_role("button", name="Export", exact=True).click()
    exported = tmp_path / "presets.json"
    download.value.save_as(exported)
    page.locator("#presetFile").set_input_files(exported)
    expect(presets(page).locator(".preset-name strong")).to_have_text(
        ["Small", "Small (2)"]
    )


def preset_file(routing: object, **changes: object) -> str:
    return json.dumps(
        {
            "kind": "fcc-routing-presets",
            "version": 1,
            "presets": [
                {"name": "Good", "routing": {"MODEL": "open_router/a"}},
                {"name": "Imported", "routing": routing},
            ],
        }
        | changes
    )


@pytest.mark.parametrize(
    ("content", "reason"),
    [
        ("{", "not valid JSON"),
        ('{"presets": []}', "not a routing preset export"),
        (preset_file({"MODEL": "open_router/a"}, version=2), "different version"),
        (preset_file({"MODEL": "no-provider"}), "must be a provider/model name"),
        (preset_file({"MODEL_OPUS": "open_router/a"}), "no default model"),
        (
            preset_file({"MODEL": "open_router/a", "OPENROUTER_API_KEY": "x"}),
            "not a model routing field",
        ),
        (
            preset_file({"MODEL": "open_router/a", "REASONING_OPUS": "extreme"}),
            "not a known effort level",
        ),
        (
            preset_file(
                {
                    "MODEL": "open_router/a",
                    "MODEL_FALLBACKS": [{"model": "open_router/b", "token": "x"}],
                }
            ),
            "unknown fields",
        ),
        (
            preset_file(
                {
                    "MODEL": "open_router/a",
                    "MODEL_FALLBACKS": [
                        {"model": "open_router/b"},
                        {"model": "open_router/b", "api_key_number": 1},
                    ],
                }
            ),
            "lists open_router/b twice",
        ),
        (
            preset_file(
                {
                    "MODEL": "open_router/a",
                    "MODEL_FALLBACKS": [
                        {"model": "open_router/b", "reasoning": "extreme"}
                    ],
                }
            ),
            "not a known effort level",
        ),
    ],
)
def test_invalid_preset_file_imports_nothing(
    page: Page, admin_base_url: str, content: str, reason: str
) -> None:
    _ = open_overview(page, admin_base_url)
    page.locator("#presetFile").set_input_files(
        {
            "name": "presets.json",
            "mimeType": "application/json",
            "buffer": content.encode(),
        }
    )
    expect(page.locator("#presetStatus")).to_contain_text("Nothing was imported")
    expect(page.locator("#presetStatus")).to_contain_text(reason)
    expect(presets(page)).to_contain_text("No presets yet")
