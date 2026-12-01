# Child Guarantee: 2025 and map-standard release

Released 1 December 2026.

## Data visibility

The existing `CG_data_updated.csv` is unchanged. The display cutoff moves from 2024 to 2025, exposing the previously stored 718 observations across 16 indicators: Housing (224), Child Poverty (221), Early childhood education and care (189), and Education and school-based activities (84). Healthcare and Nutrition retain their latest available years. No 2026 data is exposed. Source definitions, flags, full-precision downloads and existing duplicate-resolution rules are retained.

## Map provenance and reproduction

The [Eurofound map style guide](https://raw.githubusercontent.com/eurofound/eurofound-dashboards/main/docs/EUROFOUND_MAP_STYLE_GUIDE.md) is the default for future dashboard maps. This release pins eurofound/eurofound-dashboards revision `82aee94f2bfcfcb51276b0da6892758cfe429b5c`.

`vendor/eurofound-maps/europe.json` is the complete `europe` asset returned by `chartMapAssets()` from `web/scripts/chart-map-assets.mjs` at that revision, serialized with `JSON.stringify`. The projection and renderer are unchanged copies of `catalogue/src/eurofound_charts/chart_map_projection.js` and `chart_map_runtime.js`. Boundary provenance and source licensing are recorded in [BOUNDARY-SOURCES.md](vendor/eurofound-maps/BOUNDARY-SOURCES.md).

Use the national Europe asset: all published observations are EU27 members or the published EU27 aggregate. No regional approximation is used; aggregates remain in comparison tooltips, never on the map. Context geography remains visible. The country joins reject unmatched, duplicate or invalid input.

The shared native renderer controls geography, projection, nine colour bands, left legend, context countries, Malta target and full-height layout. The adapter retains the requested EU27 comparisons, one pinned tooltip, pinned-tooltip PNG export, year playback and stable colour classes across all published years of an indicator/breakdown. Line and bar charts remain Highcharts.

## Validation

All six dashboard pages and every indicator were exercised in the browser. Checks passed for 2025 availability, country joins, context geometry, PNG and CSV exports, stable year geometry/legend, EU27 comparisons, pin/unpin, Malta, keyboard legend highlighting, playback, light/dark missing colours, narrow viewport overflow, and line/bar PNG regression. The map PNG was visually reviewed including its complete map, source/flag footer and lower-right Eurofound logo. JavaScript syntax checks passed.

Upstream reference tests: 41 of 42 passed. The remaining projection-comparison test uses an incomplete fixture without the `ramp` property required by the upstream renderer. Complete production assets passed the browser checks above.

## SHA-256

| File | SHA-256 |
| --- | --- |
| `vendor/eurofound-maps/europe.json` | `08029e45ea8391a02528f5ee8f2c964d19db15631f9cb4bf46d3481d832c6602` |
| `vendor/eurofound-maps/chart_map_projection.js` | `24f11c400f6d95faed3cdb0b84b6a176c6b85b9c258d91ab3e821dcee94741eb` |
| `vendor/eurofound-maps/chart_map_runtime.js` | `372606b72185fe3523292dfc0d3819bd4742f8fbc63d4c5231796b46b8a3fb94` |
| `CG_data_updated.csv` | `76c4241209fe57c34238379f17fe2a956d9bbd45b0d9e72d9470a01b5af85cb2` |

## Map controls follow-up, 1 December 2026

Country geography is 14% smaller than the initial standard-map release (subject to SVG pixel rounding). Legend typography stays the same size. A top-right toggle, labelled “Display numerical labels”, shows numbers only in dark text with a white halo. Labels are placed inside the projected country shapes only when the text and padding fit, and collision checks omit crowded labels. The toggle persists through year/indicator changes and its state is reflected in PNG exports. Malta pointer-move events use the dashboard comparison tooltip, preventing the native renderer from displaying a second card. Browser title balloons are suppressed on country shapes; accessible country captions remain.

Follow-up browser checks cover reduction ratio, accessible toggle/title, numerical-only text, interior fit and collisions, small countries, narrow layouts, dark theme, label persistence, PNG output, and Malta pointer-enter/move/click pinning.
