# 🔎 SearchHub

A browser-based start page that puts your bookmarks, search tools, market watchlist and RSS feeds in one place.

Please star this repository! ⭐

[![App Image](Non-App/App%20Image.png)](https://kay-who-codes.github.io/SearchHub/)

**Live app:** https://kay-who-codes.github.io/SearchHub/

## Channels

| Key | Channel | What it does |
| --- | --- | --- |
| 1 | **Bookmarks** | Searchable bookmark cards across six pages (Everyday, Secondary, App Dev, Gaming, Socialise, Creative), with a compact view |
| 2 | **Search** | Send one query to your chosen platform: search engines, gaming, research, legal, social, shopping and more |
| 3 | **Advanced** | Build searches with operators and filters, choose an engine, preview the URL and revisit recent searches |
| 4 | **SubSearch** | Ready-made saved searches, with a filter box |
| 5 | **LexSearch** | Advanced search for BAILII case law and legislation.gov.uk |
| 6 | **X Search** | Build X searches by keyword, account, content type and engagement |
| 7 | **Pulse** | Stock watchlist with target prices, TradingView charts and links to filings and statistics |
| 8 | **RSS** | Feed reader with categories, search, feed management and OPML import/export |
| 9 | **Countdowns** | Your own countdowns to dates and times |
| 0 | **To-do** | E. Matrix priority board and chart, with optional Todoist sync |

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| `1`–`9`, `0` | Jump to a channel |
| `↑` / `↓` | Previous or next channel |
| `Page Up` / `Page Down` | Previous or next channel, even while typing |
| `?` | Show the shortcuts panel |

## Themes

Open the gear menu to pick a preset colour scheme (including Rainbow) or create a custom one. The sidebar can also be collapsed.

## Your data

There is no account. Your theme, sidebar state, bookmark view, Advanced search engine and history, RSS subscriptions and countdowns are saved in your browser's `localStorage`. They do not sync between devices, and clearing site data removes them. Use OPML export to back up your feeds.

## External services

- **Pulse** gets market data through a Cloudflare Worker. You can instead enter your own [Finnhub](https://finnhub.io) API key, which is not saved and has to be re-entered after a reload.
- **Charts** are [TradingView](https://www.tradingview.com) widgets.
- **RSS** feeds are loaded through [rss2json](https://rss2json.com), so its limits and availability apply.
- Fonts, icons and the shared header load from third-party CDNs.

## Project structure

```
SearchHub/
├── index.html              # App shell: navigation, themes, shortcuts
├── AppFiles/               # Icons and logos
└── Pages/
    ├── bookmarks.html
    ├── search.html
    ├── advanced.html
    ├── subsearch.html
    ├── lexsearch.html
    ├── xsearch.html
    ├── pulse.html
    ├── RSS.html
    ├── countdowns.html
    ├── todo.html           # Frames ematrix.html
    ├── ematrix.html
    ├── rss.js              # Feed list and reader logic
    └── category-colors.js  # Shared category palette
```

## Running locally

There is no build step. Pages are loaded with `fetch`, so serve the folder rather than opening `index.html` directly:

```bash
git clone https://github.com/kay-who-codes/SearchHub.git
cd SearchHub
python -m http.server 8000
```

Then open http://localhost:8000.

## Customising

- **Add a channel:** create an HTML fragment in `Pages/` and add an entry to the `PAGES` array in `index.html`.
- **Edit bookmarks:** change the bookmark data in `Pages/bookmarks.html`.
- **Change default feeds:** edit the list in `Pages/rss.js`, or use **Manage feeds** for changes in your own browser only.
- **Change category colours:** edit `Pages/category-colors.js`.
