# Packing list

A small app for building packing lists quickly. You answer a few questions (how long, what time of year, what you're doing, where you're staying) and it builds the list from a set of rules you configure once.

## Running it

```bash
npm install
npm run dev      # local dev server
npm test         # engine + config tests
npm run build    # static build in dist/ (host anywhere, e.g. GitHub Pages)
```

## How the config works

Everything lives in [`config/packing.yaml`](config/packing.yaml):

- **Questions**: each answer switches on a **tag** (`weekend`, `winter`, `surfing`, `campervan`…).
- **Tags** can **imply** other tags, so they form a graph:
  - Duration chains: `month → fortnight → week → long-weekend → weekend → overnight`. An item tagged `overnight` is packed for every trip from one night up to a month.
  - Seasons map to conditions: `winter → cold, cold-water`, `summer → warm, sunny`. Items depend on conditions, not seasons.
  - Groups: `surfing → water-sport`, `open-water-swimming → water-sport`.
  - Accommodation: `campervan → camp-kitchen, own-bedding, sleeping-out`, and `camp-kitchen → self-catering`.
- **Items** each have a `when:` rule:

  | Rule | Meaning |
  | --- | --- |
  | `overnight` | tag is on |
  | `surfing & cold-water` | both are on (e.g. wetsuit hood) |
  | `sunny \| beach` | either is on |
  | `"!hotel & overnight"` | not hotel, and overnight (quote rules that *start* with `!`, since YAML uses `!` for tags) |
  | `beach \| (water-sport & warm)` | brackets group parts of a rule |
  | *(omitted)* | always packed |

- `each: true` marks a personal item, packed once per person coming (toothbrush, socks, wetsuit). Items without it are shared (toothpaste, stove). People are tags too, so `when: overnight & charlotte` packs an item for Charlotte only.
- `qty:` scales with trip length: `{ base: 2, perNight: 1, max: 10 }` or `{ perDay: 1, max: 7 }`.
- `optional: true` items appear under "Maybe bring…" for you to tap to add.
- `presets:` are trips you do often. They're shown on the Trip screen and fill in the answers. You can also save presets from the app; those stay on that phone.
- `tasks:` are jobs before leaving (lock doors, lights off), shown at the end of the list.

### Keeping the questions few

- `askIf:` hides a question until it's relevant (e.g. "Staying where?" only for overnight trips).
- The app also skips any question whose answer couldn't change the list, based on earlier answers.
- Weather, activities and accommodation are all multi-select, so a mixed trip (e.g. summer + winter, or tent then Airbnb) is just several picks.
- Defaults: duration is a weekend, the season comes from today's date, and the destination is the UK.

The config is checked when it loads. Unknown tags (typos), unknown categories, broken rules and implication loops are all reported together.

### Editing

- **Permanent:** edit `config/packing.yaml` and commit.
- **On the go:** the **Config** tab in the app lets you edit the YAML and save it in your browser. Use **Download** to get the file to commit.

## Using a list

- **Everyone / Howard / Charlotte** at the top switches whose list you see. In Everyone view, personal items have a tick for each person.
- Tick items off as you pack. Ticks are saved on the device.
- **Why?** shows the reason each item is on the list, e.g. *Wetsuit hood ← Surfing + Cold sea (from Winter)*.
- × removes an item from this trip only. Removed items can be restored at the bottom.
- Add one-off items for this trip, or add suggestions from "Maybe bring…".
- **New trip** clears everything.

## Hosting (GitHub Pages)

`.github/workflows/deploy.yml` tests, builds and deploys on every push. It needs a one-time setup:

1. Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Pages on a **private** repo needs a paid GitHub plan (Pro). Otherwise make the repo public (the config is just a packing list).
3. Re-run the workflow from the **Actions** tab, or push again.

On your phone, open the Pages URL and choose **Add to Home Screen**. It works offline after the first visit.

## Code layout

```
config/packing.yaml        your items, tags & questions
src/engine/rules.ts        the when-rule language (parse / evaluate / explain)
src/engine/config.ts       YAML → validated config
src/engine/engine.ts       tag closure, question visibility, list building, quantities
src/components/            Trip questions, Packing list, Config editor
```
