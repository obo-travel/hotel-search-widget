# hotel-search-widget

Two custom elements in one plain JavaScript file: a hotel search box and a trip budget box for your own web pages. The widget makes no network request; when a visitor presses the button it opens the matching page of One Booking Online in a new tab.

Copy `hotel-search-widget.js` to your site, then add the script line and either tag:

```html
<script src="/js/hotel-search-widget.js" defer></script>

<obo-hotel-search destination="Lisbon" currency="EUR"></obo-hotel-search>

<obo-budget-planner budget="1500" nights="4"></obo-budget-planner>
```

You can also load the file from a tagged release of this repository through a CDN of your choice; pin the tag so the file cannot change under you. There is no package to install and no build step.

## What each box shows

`<obo-hotel-search>` is a bordered box with a text field for the destination across the top, then two native date fields (check-in, check-out) and two drop downs (adults per room 1 to 8, rooms 1 to 4), and a full width Search button. No dates are filled in for the visitor.

`<obo-budget-planner>` is a box of the same style with a number field for the total budget, a drop down for nights (2, 3, 4, 5 or 7), a drop down for stars (Any, 3, 4, 5), a row of toggle chips for the vibe (Beach, Ski, Party, Spa, Adults only) and a full width "Show trips" button.

Both boxes lay out in columns when there is room and stack down to 280 px wide. They use the system font, follow the visitor's light or dark setting, show a visible focus ring, and submit on Enter. Styles live in an open shadow root, so your page styles do not leak in and theirs do not leak out.

## Attributes

### `<obo-hotel-search>`

| Attribute | Value | Default |
| --- | --- | --- |
| `destination` | Text put in the destination field | empty |
| `currency` | Three letter ISO 4217 code such as `EUR`; anything that is not three letters is ignored | none, the site chooses |
| `accent` | Button and focus colour, `#rgb` or `#rrggbb`; anything else is ignored | `#0b5cad` |
| `labels` | A small JSON object of visible texts, see below | English |
| `label-<key>` | One visible text, see below | English |

### `<obo-budget-planner>`

| Attribute | Value | Default |
| --- | --- | --- |
| `budget` | Starting total budget, 100 to 100000 | empty |
| `nights` | 2, 3, 4, 5 or 7 | 3 |
| `stars` | 0 (any), 3, 4 or 5 | 0 |
| `accent` | As above | `#0b5cad` |
| `labels`, `label-<key>` | As above | English |

The text colour on the button is picked dark or light to stay readable on your accent. Changing one of the attributes in the tables later redraws the box (a single `label-<key>` attribute is read at the next redraw).

## Privacy

The widget sets no cookie, uses no local or session storage, sends no beacon, runs no analytics and reads nothing to fingerprint a visitor. Nothing at all leaves the page until the visitor presses the button, and then only the values they entered, as the address of the page that opens. The address carries `utm_source=github&utm_medium=widget&utm_campaign=hotel-search-widget` and nothing else: not the address of your page, not an id, not a referrer. The tab opens with `noopener` and `noreferrer`, so the site does not learn which page the visitor came from. A test in `test/source.test.js` reads the source file and fails if any of these ever creep in, or if any host other than onebookingonline.com appears in it. The host is a constant in the file; no attribute can change it.

## What happens when a visitor presses the button

The box checks the input first and shows a short message under the fields instead of opening anything when something is wrong:

- destination of 2 to 80 characters,
- check-in today or later, check-out after check-in, at most 30 nights,
- a budget from 100 to 100000.

When the input is fine it opens a new tab on [One Booking Online](https://onebookingonline.com), where the search runs and where booking happens. The hotel search box opens `/search?destination=...&check_in=...&check_out=...&adults=...&rooms=...` (plus `&cur=...` when you set `currency`). The planner box opens the [travel budget planner](https://onebookingonline.com/travel-budget-planner) as `/travel-budget-planner?budget=...&n=...&vibes=...&stars=...`, with `vibes` left out when no chip is pressed. The budget is read in the currency the site shows that visitor, and the page may adjust a value outside its own range. Your own page does not navigate.

## Good to know

- Check-in "today" is by the visitor's clock; the site may move a stay that has already started in its own day to its default dates.
- Changing an attribute redraws the box and clears what the visitor typed.
- Where a browser blocks new tabs (some in-app browsers) nothing opens, and the widget cannot tell.
- On a page whose content security policy forbids inline styles, the box shows unstyled.

## What this does not do

- No booking, no payment, no account data. Everything after the button happens on the website.
- No prices or availability inside your page: the widget fetches nothing.
- No dates are suggested and nothing is remembered between visits.

## Translating the labels

Every visible text has a key. Set one with a `label-<key>` attribute or several at once with `labels`; a `label-<key>` attribute wins over `labels`, and any key you leave out stays in English. Texts are shown as plain text, never parsed as HTML.

```html
<obo-hotel-search
  labels='{"destination":"Destino","check-in":"Entrada","check-out":"Salida","adults":"Adultos por habitación","rooms":"Habitaciones","search":"Buscar"}'>
</obo-hotel-search>

<obo-budget-planner label-show-trips="Ver viajes"></obo-budget-planner>
```

| Key | English |
| --- | --- |
| `destination` | Destination |
| `check-in` | Check-in |
| `check-out` | Check-out |
| `adults` | Adults per room |
| `rooms` | Rooms |
| `search` | Search |
| `budget` | Total budget |
| `nights` | Nights |
| `stars` | Stars |
| `stars-any` | Any |
| `vibes` | Vibe |
| `beach`, `ski`, `party`, `spa` | Beach, Ski, Party, Spa |
| `adults-only` | Adults only |
| `show-trips` | Show trips |
| `error-destination` | Enter a destination of 2 to 80 characters. |
| `error-check-in` | Choose a check-in date from today on. |
| `error-check-out` | Choose a check-out date after check-in. |
| `error-nights` | A stay can be at most 30 nights. |
| `error-budget` | Enter a budget from 100 to 100000. |

## Browser support

Custom elements v1 and shadow DOM, which every current browser supports. Loading the file twice is safe: each element is defined only if it is not defined yet, and the file adds no global names besides the two elements.

## Development

```bash
npm test        # or: node --test
```

The tests use only `node:test` on Node 18, 20 and 22 and need no install. They cover the address builders (encoding of odd destination text, the exact query), the validation, the elements against a small hand-made DOM stub in `test/dom-stub.js`, the source scan, the file size, and a check that `demo/index.html` loads nothing from another host. Open `demo/index.html` in a browser to see the boxes with a few attribute variants.

The pure functions are exported when the file is loaded with `require()`, for tests and for anyone who wants to build the same links on a server: `buildSearchUrl`, `buildPlannerUrl`, `validateDates`, `validateDestination`, `validateSearch`, `validateBudget`, `validCurrency`, `validAccent`.

## Licence

MIT. See `LICENSE`.
