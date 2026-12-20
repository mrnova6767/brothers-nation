# Brothers Nation

A personal breaking-news app for two brothers. It pulls real stories, real photos and real links
from trusted news outlets, and refreshes itself for free about every 15 minutes.

**App link:** `https://mrnova6767.github.io/brothers-nation/`

---

## Install it

**Windows computer (the real app)**
1. Open the app link and click **Download app** at the top.
2. Open `Brothers-Nation-Setup.exe` from your Downloads.
3. If a blue "Windows protected your PC" box appears, click **More info**, then **Run anyway**.
   (It shows because the app has no paid certificate. Those cost money.)

The app goes on your Desktop and Start menu with the star logo, and you can pin it to the taskbar.
It shows the live site, so it is always up to date. To rebuild the installer after changing
`desktop/`, run `desktop\build.ps1`, then upload the new file to the repo's Releases page.

**iPhone**
1. Open the app link in **Safari**.
2. Tap the **Share** button (the square with an arrow pointing up).
3. Tap **Add to Home Screen**, then **Add**.

**Android**
1. Open the app link in **Chrome**.
2. Tap **Install app** at the top of the page (or the three dots, then **Install app**).

**Laptop (Chrome or Edge)**
1. Open the app link.
2. Click **Install app** at the top of the page (or the small install icon in the address bar).

Once installed it opens like a normal app, and it still shows the last news it loaded when you are offline.

## Send it to your brother

Scroll to the bottom of the app and tap **Send Brothers Nation link**. On a phone that opens the
normal share menu, so you can text it. He opens the link and installs it the same way.

## How it updates

- GitHub runs a small script every 15 minutes that reads the news feeds and rebuilds the news file.
  (GitHub sometimes runs a few minutes late. That is normal.)
- The app checks for a newer file every 5 minutes and whenever you reopen it. If there are new
  stories it shows a red **New stories, tap to load** pill instead of jumping the page.
- **Update now** in the app re-downloads the latest file right away.

### Force an update right now

1. Go to your repo on github.com.
2. Click **Actions**, then **Update news** on the left.
3. Click **Run workflow**, then the green **Run workflow** button. It takes about a minute.

## Add or remove a news source

Everything is in the file `feeds.json`. Each section has a list of outlets:

```json
"sports": [
  { "name": "CBS Sports", "url": "https://www.cbssports.com/rss/headlines/" }
]
```

- **Remove a source:** delete its line.
- **Add a source:** copy a line and change the `name` and the `url` (the outlet's RSS feed address).
  Every line except the last one in a section ends with a comma.
- `"fallback": true` means "only use this one when the section is running short".

You can edit the file right on github.com (open the file, click the pencil, then **Commit changes**).
The next update uses the new list.

### Sources in use

| Section | Outlets |
|---|---|
| Breaking | NPR, ABC News, CBS News, NBC News, BBC News, Fox News |
| Orlando | FOX 35 Orlando, WESH 2, WKMG News 6, WFTV 9, Orlando Weekly (Florida Phoenix as the statewide fallback) |
| Politics | NPR, Politico, The Hill, Fox News, CBS News |
| World | BBC News, NPR, Al Jazeera, France 24, CBS News |
| Money | CNBC, MarketWatch, Yahoo Finance, Fortune |
| Tech & AI | The Verge, TechCrunch, Ars Technica |
| Movies & TV | Variety, Deadline, The Hollywood Reporter |
| Celebs | Us Weekly, Page Six, E! News, TMZ |
| Sports | CBS Sports, Yahoo Sports, FOX Sports |
| Viral | Dexerto, Know Your Meme, Mashable, BuzzFeed, The Daily Dot |
| YouTube | Tubefilter, Dexerto |

Tried but not usable (they block automatic readers or shut their feed): Orlando Sentinel,
The Guardian, ESPN, People, Florida Politics. Market numbers come from Yahoo Finance and CoinGecko
(Stooq no longer gives free data without a key).

## Optional: real YouTube trending videos

Without this, the YouTube section shows news *about* YouTube. With a free key it also shows the
top 8 trending videos with their real thumbnails.

1. Go to <https://console.cloud.google.com/> and sign in with a Google account.
2. Create a project (any name).
3. Open **APIs & Services → Library**, search **YouTube Data API v3**, and click **Enable**.
4. Open **APIs & Services → Credentials → Create credentials → API key**. Copy the key.
5. On github.com open your repo: **Settings → Secrets and variables → Actions → New repository secret**.
   Name it `YOUTUBE_API_KEY`, paste the key, and save.

It is free (the app uses a tiny part of the free daily allowance). Never put the key in a file or a chat.

## For the curious: what is in this folder

| Path | What it is |
|---|---|
| `site/` | The app itself (page, styles, code, icons, and `news.json`) |
| `feeds.json` | The list of news sources |
| `scripts/fetch-news.mjs` | Builds `site/news.json` from the feeds |
| `scripts/make-icons.mjs` | Draws the app icons |
| `scripts/serve.mjs` | Shows the app on your own computer at `http://localhost:4173` |
| `.github/workflows/update-news.yml` | Tells GitHub to update every 15 minutes |

Photos and stories belong to their publishers. The app links to the full story on their site.
