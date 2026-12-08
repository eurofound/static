# European Pillar of Social Rights explorer (embed v2)

Use the website's **Embed** component with
`https://static.eurofound.europa.eu/test/epsr/index.html` as the source URL.

An interactive wheel of the 20 principles, grouped into three chapters, with a detail
panel. Content (summaries, practical points, EU measures,
targets) lives in the `P` array in `index.html`. Icons: Lucide (ISC licence).

The website card supplies the title, source and notes, so the page has no title,
footer or share button of its own when framed. Suggested card notes (from the
original standalone footer): *Summaries paraphrase the Pillar for readability; the
authoritative wording is the official text of the 20 principles published by the
European Commission. EU measures listed are examples, not an exhaustive list.*

## Saved views

The view is read from the embed's query parameters on start and reported to the site
(`state` message) on start, on `hello` and on every change. Standalone, the address
is updated with `replaceState`. Legacy `#principle-N` / `#chapter-N` links still open.

| Parameter | Values |
| --- | --- |
| `principle` | `1`–`20` |
| `chapter` | `1`–`3` |

The overview is the default and has no parameters. Invalid values fall back to it.
`theme` and `lang` remain host parameters.

## Theme, exports and language

- Loads the v2 `theme.css` (site fonts, focus ring, `ef-embed` body). The explorer's own
  colours are kept for now; they switch on `data-theme`, so `?theme=` and the site's
  `set-theme` message apply without a reload.
- `ready.exports` is `png`, `pdf`, `csv`:
  - PNG / PDF: the wheel in its current state beside the list of principles, light theme,
    900 × 450 laid out, PNG drawn at 2x, PDF as one vector page with the site's fonts.
  - CSV: the principles in the current view (one principle, one chapter, or all 20).
- English only (`EF_LANGUAGES = ['en']`).

`epsr-embed.js` is the bridge (theme, resize, ready, state, exports), adapted from
`reports/EF26035/EF26035_embed.js`.
