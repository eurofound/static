# EJM language packs

Implements [CHART_TRANSLATION.md](https://github.com/eurofound/eurofound-dashboards/blob/main/docs/CHART_TRANSLATION.md), checked 7 December 2026.

English is in the single inert `ef-chart-labels` dictionary in `ejm_dashboard.html`. `ejm-labels.json` is its editable preparation source; keep both identical. Stable keys cover controls, all filter/criterion/category labels, quintiles, panel headings, tooltips, errors and accessibility descriptions. Country display names use `Intl.DisplayNames`; raw country keys and flag codes never change. Numeric observations, source precision, row ordering and downloaded CSV identifiers are unchanged.

`ejm-i18n.js` adapts the catalogue runtime to standalone static hosting. `?lang=nl`, `?lang=ga`, `?lang=de`, `?lang=pt` etc. load exactly one registered `locales/<sha256>.json` pack. English and unsupported languages make no locale request. The runtime verifies the English source hash, pack byte count, SHA-256, language, keys and placeholders. Missing/invalid packs fall back to English; stalled requests time out after six seconds. `<html lang>` reflects the displayed language. Portuguese uses `pt-PT` formatting. The runtime accepts no parent locale messages; host theme and export messages continue to use the existing dashboard bridge.

The host website must explicitly forward its route language as `?lang=xx`. Do not infer it from browser preferences or referrers. Language loading does not edit chart selections. The v2 embed separately restores and reports chart state as described in [EMBED_V2.md](EMBED_V2.md); its theme uses the website's dashboard palette.

The chart's own panel headings, labels and sticky tooltips are translated in image exports. The CMS title and existing source/notes are not sent for translation. Data exports keep their original raw labels and numeric values; no localized value is parsed back into data.

Preparation is private and runs with the existing Vercel Azure key in `eurofound/eurofound-dashboards`, at `/tools/ejm-translations`. This is a build-time action only. Completed translations are reused by source-text hash, interrupted batches can resume, and reviewed terminology overrides are applied after Azure. The static release contains no API keys, private cache URLs or runtime translation calls. Packs are machine translations pending editorial review unless overrides are supplied.

To update: edit the English dictionary, sync `web/src/dashboard-translations/ejm-labels.json` in the preparation project, run or resume preparation, download the protected release JSON, validate all 23 packs, and publish the exact bytes with their matching manifest and HTML in the same commit. Never advertise an incomplete locale. Retain old hashed packs so cached HTML remains usable.
