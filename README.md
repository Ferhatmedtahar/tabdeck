# tabdeck

A tab switcher for Chrome, Edge and Firefox. Press one shortcut and every open tab shows up in a grid with a preview, like Alt+Tab for your browser. Search by title or address, filter by date, and switch, close or reload tabs without touching the mouse.

Ctrl+Tab and Ctrl+Shift+Tab keep working exactly as before. tabdeck only opens when you press its own shortcut.

Free and open source under the MIT license. Works on Windows, macOS and Linux. Safari is not supported.

## Features

- **One shortcut:** `Alt+Q` by default (`Option+Q` on macOS).
- **Quick switch, like Alt+Tab:** hold `Alt`, tap `Q` to move through the tabs of the window you are in, and let go to switch.
- **Previews:** each page gets a small picture when you visit it, and it is still there after a restart. With previews off, tabs show as a simple list.
- **Search:** type to filter by title or address. Every word must match.
- **Date filter:** by when you last viewed a tab (last hour, today, last 7 days, older) or when it was opened (tracked from install).
- **Keyboard first:** arrow keys to move, `Enter` to switch, `Esc` to close.
- **Actions with your own keys:** close tab (`Alt+W`), reload tab (`Alt+R`), open a new tab in the background (`Alt+T`). Middle-click a tile also closes it.
- **Settings popup:** change the keys and theme, pick all windows or the current window only, and turn previews on or off.
- **Grouped by window:** the window you are in comes first, other windows follow in their own sections, and you can fold any section away.
- **Split view:** two tabs open side by side show up as one tile with both previews.
- **Themes:** pick light, dark or system, and the color of buttons and highlights, in settings.
- **Works everywhere:** on browser pages where extensions can't draw (settings, the new tab page, web stores), the switcher opens full screen with no window frame instead.
- **Light and dark:** follows your system theme and respects reduced motion.

## Install from source

You need [Node.js](https://nodejs.org) 20 or newer. The build has no dependencies, so you can skip installing anything.

```sh
git clone https://github.com/Ferhatmedtahar/tabdeck.git
cd tabdeck
node scripts/build.mjs
```

This creates `dist/chrome` (Chrome, Edge, Brave and other Chromium browsers) and `dist/firefox`.

### Chrome or Edge (123 or newer)

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and pick the `dist/chrome` folder.

### Firefox (128 or newer)

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on** and pick `dist/firefox/manifest.json`.

A temporary add-on is removed when Firefox restarts. For a permanent install, the add-on has to be signed by Mozilla (free), for example with `pnpm dlx web-ext sign --source-dir dist/firefox --channel=unlisted`.

To use tabdeck on local files (`file://` pages), turn on **Allow access to file URLs** on the extension's details page.

### First run

The settings page opens after install. Turn on **Tab previews** there if you want pictures in the grid. Then press `Alt+Q` on any page.

To change the shortcut that opens tabdeck:

- **Chrome:** `chrome://extensions/shortcuts`
- **Edge:** `edge://extensions/shortcuts`
- **Firefox:** right in the tabdeck settings popup

The settings popup links to the right place for your browser.

## Permissions

| Permission | Why |
| --- | --- |
| `tabs` | Read the title, address and icon of your open tabs to list them. |
| `storage` | Save your settings and up to 120 previews on your computer. Private windows never get previews. |
| `scripting` | Draw the switcher on top of the current page when you press the shortcut. |
| `activeTab` | Take a preview of the current tab and open the switcher on it after you press the shortcut. |
| `<all_urls>` (optional, off by default) | Take a preview of a tab whenever you switch to it. Only asked for when you turn previews on. |

tabdeck has no analytics, sends nothing over the network and does not read the text or code of the pages you visit. Previews stay on your computer.

## Development

The project uses [pnpm](https://pnpm.io). The only dev dependencies are ESLint and its config.

```sh
pnpm install         # dev tools only
pnpm dev             # build both browsers and rebuild when src/ changes
pnpm build           # build dist/chrome and dist/firefox
pnpm build:chrome    # one browser only (also build:firefox)
pnpm lint            # check the code (lint:fix to fix what it can)
pnpm check           # lint, then build
pnpm package         # build and zip both versions into dist/
pnpm clean           # remove dist/
```

To run Mozilla's add-on checker without adding it to the project:

```sh
pnpm dlx web-ext lint --source-dir dist/firefox
```

Project layout:

```
src/
  manifest.json          shared manifest; the build adds the browser-specific parts
  background/
    index.js             shortcut and tab events
    switcher-api.js      answers the switcher's requests (tabs, previews, actions)
    previews.js          takes and shrinks tab pictures
    overlay.js           draws the switcher on top of the page
    window.js            full-screen window for pages that block the overlay
  switcher/
    index.html           the tab grid
    index.js             search, filters, keys and actions
    model.js             groups tabs by window and split view
    navigation.js        arrow key movement across the grid
    tile.js              one tab or split view in the grid
    switcher.css
  settings/
    index.html           popup and options page
    index.js
    settings.css
  shared/
    browser.js           browser API and feature checks
    messages.js          talks to the background from the switcher
    keycaps.js           shows shortcuts as keyboard keys
    settings.js          saved settings and defaults
    storage.js           storage for previews, dates and folded windows
    theme.js             light and dark mode and the accent color
    keys.js              key combos
    time.js              date filters and "5 minutes ago"
  styles/
    tokens.css           colors, spacing and radius
    base.css             reset and accessibility helpers
    components.css       buttons, inputs and selects
  assets/icons/
scripts/
  build.mjs              builds dist/chrome and dist/firefox, --watch and --zip
  zip.mjs                zips a folder without extra tools
```

## License

MIT
