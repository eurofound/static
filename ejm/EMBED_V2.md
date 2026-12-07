# EJM embed v2

Updated 7 December 2026. Use the website's **Embed** component with
`https://static.eurofound.europa.eu/ejm/ejm_dashboard.html` as the source URL.

The website supplies the card title/subtitle, source, dataset notes and export
branding. EJM supplies its changing chart title, axes, legend and the existing
core/non-core definition when that filter is selected. EJM has no logo or watermark
and no hardcoded source in the screen, PNG, PDF or CSV.

## Saved chart views

The iframe restores unprefixed query parameters. After initialization and every
selection change, it sends `{source:'ef-embed', type:'state', params}` to the host.
It also resends its state on `hello`. The v2 website manages its own `ef_*`
parameters and share links. Standalone EJM URLs update with `replaceState`.

| Parameter | Values |
| --- | --- |
| `country` | ISO code, e.g. `BE`, `IE`, or `EU` |
| `metric` | `employment-change`, `employment-level` |
| `criterion` | `job-wage`, `education`, `broad-job-quality` |
| `filter` | `all`, `age`, `sector`, `gender`, `contractual-status`, `employment-status`, `working-hours`, `core-non-core` |
| `period` | Available single year (`2024`, `2019`, `2011`) or change period (`2019-2024`, `2011-2024`, `2011-2019`) |
| `view` | `bar`; legacy `radar` is accepted only if the dataset supplies Total employment |

Defaults are omitted. Invalid values fall back independently to available choices;
the period is validated against country, metric and criterion. `lang` and `theme`
remain host parameters and are never included in the chart state message.

Example: [Dutch employment levels for Belgium, education criterion, gender filter, 2019](https://static.eurofound.europa.eu/ejm/ejm_dashboard.html?lang=nl&country=BE&metric=employment-level&criterion=education&filter=gender&period=2019).

## Theme, exports and language

- Uses the public v2 theme and `dashboard` palette, including dark mode and reduced motion.
- Advertises PNG, PDF and CSV through `ready.exports`. EJM displays one chart at a
  time, so the website's card download controls serve that selected view.
- PNG is 1800 × 900 pixels, rendered at 900 × 450 logical pixels in the light theme.
- PDF is one vector page of the same view, with selectable text and embedded
  Source Sans 3 / Roboto fonts. Fonts and PDF libraries load only when needed.
- Pinned tooltips and series visibility are retained in exports; exporting does
  not change the live theme, data or controls.
- CSV contains the selected view and its raw values. It includes no hardcoded source.
- Language selection still loads at most one hashed pack. See [TRANSLATIONS.md](TRANSLATIONS.md).

## Verification

`node --test ejm/tests/ejm-state.test.cjs` checks state validation and round trips.
Browser verification covers the v2 handshake, deep links, selection changes,
reloads, light/dark mode, translated views, a 320px layout and all three exports.
The PDF was rendered and checked for embedded fonts, selectable text and vector
content. The published CSV observations and translation packs are unchanged.
