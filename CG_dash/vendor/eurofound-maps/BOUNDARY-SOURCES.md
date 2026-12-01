# Offline regional chart boundaries

The five base files below are unchanged downloads from Eurostat/GISCO, retrieved 27 November
2026. They use NUTS editions 2021 and 2024, 1:20 million resolution, and
EPSG:4326 longitude/latitude coordinates. They are not preprojected map paths.
The existing `web/erm/public/maps/nuts2-2021.geojson` supplies NUTS2 2021 and is
reused rather than duplicated here.

| File | Official source | Features | Source SHA-256 |
| --- | --- | ---: | --- |
| `nuts1-2021.geojson` | [GISCO NUTS1 2021](https://gisco-services.ec.europa.eu/distribution/v2/nuts/geojson/NUTS_RG_20M_2021_4326_LEVL_1.geojson) | 125 | `125e3635ed424359902f10a630e98b4b36633aa7f5fdb486df2e7392ec9acf79` |
| `nuts3-2021.geojson` | [GISCO NUTS3 2021](https://gisco-services.ec.europa.eu/distribution/v2/nuts/geojson/NUTS_RG_20M_2021_4326_LEVL_3.geojson) | 1514 | `30a0229256a52c41f9bac2c2665950f51ef6986ab65d32f0193e27b9c7893027` |
| `nuts1-2024.geojson` | [GISCO NUTS1 2024](https://gisco-services.ec.europa.eu/distribution/v2/nuts/geojson/NUTS_RG_20M_2024_4326_LEVL_1.geojson) | 115 | `4cebe14bd733669dc99d7e5e1d9b54ae3b3bb0b2cb395b51385c877b8a4d3c0f` |
| `nuts2-2024.geojson` | [GISCO NUTS2 2024](https://gisco-services.ec.europa.eu/distribution/v2/nuts/geojson/NUTS_RG_20M_2024_4326_LEVL_2.geojson) | 299 | `0b5373f31b1ab9f7c2f93d156021ff7e489ed2d2348db43c55846290e182211a` |
| `nuts3-2024.geojson` | [GISCO NUTS3 2024](https://gisco-services.ec.europa.eu/distribution/v2/nuts/geojson/NUTS_RG_20M_2024_4326_LEVL_3.geojson) | 1345 | `2ce745f8ace09acabacb6944482ba8a57d7df9ba99827a7e78e6ba73094127c4` |

`web/scripts/chart-map-assets.mjs` validates the source level, preserves exact
NUTS and country IDs plus the name, strips unrelated source properties and
rounds coordinates to five decimal places. Each bundled asset carries its
source URL, original-file SHA-256, edition, level and resolution.

## Detailed overseas insets

The `nuts<level>-<edition>-overseas-01m.geojson` supplements contain official
GISCO boundaries at 1:1 million for the Canary Islands, Azores, Madeira and
French overseas regions. NUTS3 supplements also include Svalbard at 1:3 million.
These replace only the corresponding base-feature geometries; the base IDs,
names, country codes, feature order and all other geometries are preserved.
The normal European map therefore stays at 1:20 million. Detailed geometries
are not traced from images, drawn by a model or artificially simplified.

| Supplement | Features | Edition | Detail |
| --- | ---: | --- | --- |
| `nuts1-2021-overseas-01m.geojson` | 4 | 2021 | 01M |
| `nuts2-2021-overseas-01m.geojson` | 8 | 2021 | 01M |
| `nuts3-2021-overseas-01m.geojson` | 15 | 2021 | 01M; Svalbard 03M |
| `nuts1-2024-overseas-01m.geojson` | 4 | 2024 | 01M |
| `nuts2-2024-overseas-01m.geojson` | 8 | 2024 | 01M |
| `nuts3-2024-overseas-01m.geojson` | 15 | 2024 | 01M; Svalbard 03M |

Official unit indexes: [NUTS 2021](https://gisco-services.ec.europa.eu/distribution/v2/nuts/nuts-2021-units.html)
and [NUTS 2024](https://gisco-services.ec.europa.eu/distribution/v2/nuts/nuts-2024-units.html).
For example, the detailed Martinique boundary comes from
[FRY2, NUTS 2024, 01M, EPSG:4326](https://gisco-services.ec.europa.eu/distribution/v2/nuts/distribution/FRY2-region-01m-4326-2024.geojson).
The supplement records each exact download URL, original response SHA-256,
geometry SHA-256, coordinate system, level, edition and retrieval date. The
generated asset carries this record as `insetGeometry`, plus the supplement
SHA-256. Builds validate these values before replacing any geometry.

To refresh these checked-in subsets explicitly, run
`node scripts/update-overseas-map-sources.mjs` from `web/`. The maintenance
script downloads only the required official units, validates their identifiers
and CRS, and assembles the supplements without changing coordinates. Ordinary
builds and charts do not make these network requests. Production rounding to
five decimal places remains the same as for mainland boundaries.

Source attribution: Eurostat/GISCO, NUTS 2021 and NUTS 2024, accessed 27 November
2026. The subsets and mixed-resolution packaging are Eurofound adaptations;
Eurostat is not responsible for those adaptations. GISCO's distribution page
links to the [Eurostat copyright and reuse notice](https://ec.europa.eu/eurostat/web/main/help/copyright-notice).
Keep this attribution and provenance when redistributing the adapted boundaries;
the applicable source conditions and third-party exceptions remain in effect.

The renderer uses Lambert azimuthal equal-area centred at 9°E, 53.018°N,
matching the orientation of the Datawrapper European country basemap. These
parameters are separate from the source CRS. The source geometry is never sent
to an AI model or fetched by the chart browser: the worker inserts the chosen
trusted geometry and projection into the saved HTML.

Each `europe` or `nuts<level>-<edition>` asset excludes Turkey by default. Its
explicit `-with-turkey` variant includes Turkey and records `includesTurkey`.
The default viewport clips to Europe, but fitting uses the retained visible
polygons, so removing Turkey also removes the unused space. Overseas polygons
remain available for explicit extents; supplied data outside the visible map
must be reported rather than silently omitted.

Regional data coverage is edition-specific. The 2021 sources include the UK.
The 2024 sources do not; they include Kosovo, and levels 1 and 2 additionally
contain Bosnia and Herzegovina. Do not mix regional editions or substitute
approximate country/region names to fill missing regional geometry. Source
feature counts above include Turkey and overseas regions.

## Permanent country context

Every catalogue map retains the United Kingdom, Slovenia, Croatia, Bosnia and
Herzegovina, Serbia, Montenegro, North Macedonia, Kosovo and Ukraine. The
country map adds the three outlines absent from the existing Explorer source
(Bosnia and Herzegovina, Kosovo and Ukraine). Regional maps keep their exact
NUTS data coverage and add missing countries in a separate `contextGeojson`
layer marked `contextOnly: true`. These outlines are always No data; they are
not regional observations and must not enter the legend domain or dataset.
Countries already represented by regional boundaries are not duplicated.

`countries-context-2024.geojson` contains unmodified official GISCO geometry at
1:20 million, EPSG:4326, for [Bosnia and Herzegovina](https://gisco-services.ec.europa.eu/distribution/v2/countries/distribution/BA-region-20m-4326-2024.geojson)
and [Ukraine](https://gisco-services.ec.europa.eu/distribution/v2/countries/distribution/UA-region-20m-4326-2024.geojson),
plus [Kosovo at NUTS level 0](https://gisco-services.ec.europa.eu/distribution/v2/nuts/distribution/XK-region-20m-4326-2024.geojson).
The existing UK and other country outlines remain unchanged. Ukraine includes
its complete official boundary, including Crimea. All source URLs, response
hashes and geometry hashes are recorded and validated during builds; the
five-decimal rounding is the same as for the other base files.

Refresh the checked-in supplement explicitly with
`node scripts/update-context-map-sources.mjs` from `web/`. Ordinary builds use
the saved subset and make no network requests. Source: Eurostat/GISCO,
Countries 2024 and NUTS 2024, accessed 27 November 2026; the assembled subset
is a Eurofound adaptation subject to the same attribution and reuse notice
above. The map extent includes these context outlines while the default
Turkey exclusion remains in place.
