# Design: the patch bay

The product is a switchboard. Coding agents ask for a model by name (Opus, Sonnet, Haiku...) and the proxy
patches that request to whichever provider the user chose. The UI should show that wiring, and let people change it
by hand.

## Signature element
An interactive patch bay on a new **Overview** view. Jacks on the left are the model routes that exist in the config;
jacks on the right are the provider/model each one currently reaches; sagging SVG cables join them. Fallbacks are drawn
as thinner cables in order. Everything on it is real config and real provider status, never sample data. Repatching
(pick a route, choose a model; drag as an enhancement) writes to the same form field as Model Config, so the existing
dirty state and Apply bar stay the only way to save. Everything else in the UI stays quiet.

## Colour
Cable colours are the only saturated colours and always mean "this route". Buttons are ink, not accent.

| Token | Light "Panel" | Dark "Rack" |
|---|---|---|
| bg | `#E3E8EA` | `#1A2125` |
| surface | `#F4F6F7` | `#232C31` |
| ink | `#12181B` | `#EAF0F2` |
| muted | `#52606A` | `#9FB0B8` |
| line | `#C2CCD1` | `#364249` |

Cables: Opus `#D9481C`, Sonnet `#1F63C6`, Haiku `#0B7F66`, Fable `#7D47B5`, default route = ink. Lift lightness in dark
so each keeps 3:1 against surface. Status (ok, warning, error) always pairs colour with text. Text contrast is 4.5:1 or more.

## Type
Archivo variable (weight and width axes) for everything: wide cut for view titles and jack labels, normal width for UI.
Martian Mono only for things people copy: model ids, paths, commands. Both self-hosted woff2 (OFL), no CDN.

## Layout
Left aligned. A slim rail with icon and label on desktop, a bottom tab bar on phones. Providers are a dense, scannable
list with logo, status and model count, not a wall of identical cards. Radius follows role: jacks round, controls 6px,
panels 10px. No shadows except on things that float.

## Motion
One moment: cables plug in when Overview first opens. After that motion only answers an action (repatch, open,
confirm). `prefers-reduced-motion` gets the final state immediately.

## Avoid
All-caps labels, eyebrows, middle-dot meta strings, arrows appended to buttons, gradient washes, glass, glow.
