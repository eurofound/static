# Housing map release — 1 December 2026

The quantitative housing dashboard uses the [Eurofound map style guide](https://github.com/eurofound/eurofound-dashboards/blob/82aee94f2bfcfcb51276b0da6892758cfe429b5c/docs/EUROFOUND_MAP_STYLE_GUIDE.md).
Renderer, projection and source asset builder are pinned to eurofound/eurofound-dashboards commit `82aee94f2bfcfcb51276b0da6892758cfe429b5c`.

## Boundary mapping

- `vendor/eurofound-maps/europe.json` is the shared country asset. The shared renderer and projection files are unchanged copies from the pinned revision.
- `housing-nuts-2021.json` combines exact NUTS1 and NUTS2 **2021** identifiers used by the existing housing regional map and dataset. It has 138 regional features and three additional country context features. It does not substitute a parent's value for a child region or aggregate regions.
- The 2021 edition matches all published regional identifiers, including the pre-2024 Portuguese regions. Official geometry URLs, source hashes and detailed overseas supplement provenance are retained under `componentSources`.
- The Canary Islands (`ES70`) already occur in the dataset and now appear in an inset, alongside Azores (`PT20`) and Madeira (`PT30`).
- Geographic framing is fixed across indicator changes; country and regional maps use the same European viewport and projection. Geography is scaled down by 14% relative to the shared default fit. Insets retain the renderer's explicit scales.

To regenerate the mixed asset, run `node housing/vendor/eurofound-maps/build-housing-regions.mjs <path-to-pinned-eurofound-dashboards-checkout>`. The builder contains the explicit region identifier list and fails if any code is absent. It uses only checked-in source boundaries.

## Dashboard integration

The existing comparison tooltips, pin/unpin behavior and export metadata are retained. The renderer's basic tooltip is intercepted for geographic marks, including Malta's enlarged pointer target, so only one tooltip appears.

The `Display numerical labels` toggle applies to all visible maps. Labels contain only numbers, use dark text with a white halo, and are omitted when their text rectangle cannot fit within the projected region or would overlap another label. Visible labels are included in image exports.

The source CSV is unchanged (Git blob `c48ae4063695aae6ea96b5f82ff19cfb1bf33af3`). Existing units, sample-size suppression and source text are retained. The existing identical-row deduplication now covers country rows as well as regional rows; full rows must match, so distinct observations are never combined or discarded.

## Validation

All 29 indicators were checked in country and regional mode, including indicators without regional data, retained breakdowns, fixed map transforms, label formatting, narrow layout, dark theme and single/pinned Malta tooltips. Image exports were checked for regional maps with insets and a pinned tooltip, paired country maps, bars and radar charts. Country and regional data identifiers were checked against the exact boundary identifiers, with no unmatched source region codes.

## Layout update — 4 December 2026

The housing adapter centres the mainland within the space between the left legend and a right-hand inset column. Azores, Madeira and the Canary Islands are stacked vertically, with clearance for the numerical-label toggle. This is a housing layout override of the pinned renderer's original top-left/bottom-row arrangement.

The geographic scale is retained at desktop widths. Narrow regional panels fit the mainland into the space remaining beside the inset column. Numerical labels, Malta's pointer target, clipping and SVG/PNG exports use the updated positions. All 29 indicators, paired maps, mobile layout, dark theme, pinning and image exports passed the existing browser checks. Boundaries, source data and colour scales are unchanged.

## Alignment correction — 4 December 2026

Country and regional views now use the same country reference bounds, scale and translation, with space for the right-hand inset column reserved in both views. The regional breakdown control retains its layout space when hidden so the chart does not jump vertically on narrower screens. Insets begin below the numerical-label toggle with a clear gap. The title, subtitle and SVG use a non-collapsing column layout.

The document scrollbar track is hidden while wheel, touch and keyboard scrolling remain available. The existing embed height messages continue to expose the full content height.

The correction was checked at 1200, 900, 640 and 390 CSS-pixel widths, in light and dark themes and at normal and 125% content zoom. Country and regional map transforms and top positions matched exactly; inset clearance, vertical stacking, horizontal overflow, embed height and PNG export checks passed.
