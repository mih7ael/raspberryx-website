# Raspberry X website

The website for https://raspberryx.net. Plain HTML, CSS and JavaScript, no framework.

| Folder | What is in it |
| --- | --- |
| `site` | The finished website. This is what goes online. Do not edit it by hand, the build writes it. |
| `src/pages` | The pages: `index.html` is the start page (Raspberry X OS), then launcher, support, privacy and 404 |
| `src/layout.html` | Header and footer of every page |
| `src/support.json` | The Bitcoin, Ethereum and Solana addresses of the page Support us |
| `src/benchmark.json` | The measured numbers against normal Windows. `null` shows "Soon". |
| `parts.mjs` | Makes the berry universe and the benchmark diagrams |
| `src/releases.json` | The latest versions. The build asks GitHub and saves the answer here. |
| `src/seo.json` | Titles and texts of the docs pages for search engines |
| `src/icons.json`, `src/brands.json` | Icons. The logos of other companies come from simple-icons, Xbox and Amazon from svgrepo.com. |
| `src/static` | CSS, JavaScript, fonts, pictures and videos |
| `src/sources.json` | Which version of the docs is on the website. The build writes it. |
| `src/questions.json` | The questions on the start page |
| `build.mjs` | Makes `site`. It stops when a link inside the site is broken. |
| `src/art` | Drawings that move: rocket, jars, dome, plant, jam pot and the logo made of balls |
| `tools` | Draws all the art and the preview pictures again. |

## Where the docs come from

They are not in this folder. The build reads them fresh from GitHub every time:

| What | Where |
| --- | --- |
| Docs and FAQ of the OS | `docs` in [mih7ael/raspberry-x-os](https://github.com/mih7ael/raspberry-x-os) |
| Berries, lists and all counts | `docs/raspberry-x.json` in the same place |
| Docs of the launcher | `docs` in [mih7ael/raspberry-x-launcher](https://github.com/mih7ael/raspberry-x-launcher) |

To change a text in the docs, change it there, not here. Only pictures that a page shows are taken.

## Where it is online

GitHub builds the website and puts it online. There are two ways, and `.github/workflows/site.yml` knows both:

- **GitHub Pages** (normal): nothing to set, only choose **GitHub Actions** under **Settings > Pages**.
- **hosttech**: set the variable `HOSTING` to `hosttech` and the secrets `HOSTTECH_SERVER`, `HOSTTECH_USER` and `HOSTTECH_PASSWORD`. The upload is encrypted (`tools/upload.sh`). Nothing on the server is deleted, so remove an old page there by hand.

By hand: run `npm run build` and upload everything in `site` into `httpdocs`, also the hidden file `.htaccess`.

## What changes by itself

`.github/workflows/site.yml` looks at `mih7ael/raspberry-x-os` and `mih7ael/raspberry-x-launcher` every hour and builds the website again when something is new:

| You change | On the website |
| --- | --- |
| a page in `docs` of the OS or the launcher | the documentation, its menu and the search |
| `docs/raspberry-x.json` | the berries, the search and all counts |
| a new release | the version number and the download |

These files are here. Change them on GitHub, and the website follows in a few minutes:

| File | What it is |
| --- | --- |
| `src/questions.json` | The questions on the start page |
| `src/benchmark.json` | The benchmark numbers and games |
| `src/support.json` | The Bitcoin, Ethereum and Solana addresses |

If something is wrong, the build stops and the old website stays online. GitHub pauses the hourly look after 60 days without any change; one click on **Enable workflow** starts it again.

## Build it on a PC

Needs [Node.js](https://nodejs.org) 22 or newer, [Git](https://git-scm.com) and internet. Nothing else has to lie next to this folder.

```powershell
npm ci
npm run build
```

To look at it, run `npx serve site` and open the address it shows.

`npm run preview` makes `site-preview`. Its links also work in a subfolder.

The font is Outfit (SIL Open Font License, see `src/static/fonts`).

## Rules

- Nothing goes online and nothing is pushed without the OK of the owner. Use the GitHub noreply address, never a real name or email.
- Simple English. No promises about FPS or speed, numbers that were not measured are marked as estimated, no invented reviews or users.
- Bugs only on Discord. We do not activate Windows and never offer a finished ISO.
- No cookies, no tracking, no ads. The only request to another server asks GitHub for the latest version.
- Buttons never move or change their size when the mouse is over them.
- When a section of a page changes, change `parts` in the first line of the page too. The second row of the menu and the phone menu come from it.
- The color is the raspberry red of the logo, `#da1340`, on black. The font is Outfit.
- In `src/support.json` are only public addresses of the donation wallet. Never recovery words or keys.
