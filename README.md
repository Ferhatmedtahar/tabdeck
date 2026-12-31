# tabdeck

A tab switcher for Chrome, Edge and Firefox. Press one shortcut and every open tab shows up in a grid with a preview, like Alt+Tab for your browser. Search by title or address, filter by date, and switch, close or reload tabs without touching the mouse.

Ctrl+Tab and Ctrl+Shift+Tab keep working exactly as before. tabdeck only opens when you press its own shortcut.

Free and open source under the MIT license. Works on Windows, macOS and Linux. Safari is not supported.

## Features

- **One shortcut:** `Alt+Q` by default (`Option+Q` on macOS). Press it again to close.
- **Previews:** each tab gets a small picture the moment you visit it. Tabs you have not opened since installing show their icon and title.
- **Search:** type to filter by title or address. Every word must match.
- **Date filter:** by when you last viewed a tab (last hour, today, last 7 days, older) or when it was opened (tracked from install).
- **Keyboard first:** arrow keys to move, `Enter` to switch, `Esc` to close.
- **Actions with your own keys:** close tab (`Alt+W`), reload tab (`Alt+R`), open a new tab in the background (`Alt+T`). Middle-click a tile also closes it.
- **Settings popup:** change the keys, pick all windows or the current window only, and turn previews on or off.
- **Works everywhere:** on browser pages where extensions can't draw (settings, the new tab page, web stores), the switcher opens in a small window instead.
- **Light and dark:** follows your system theme and respects reduced motion.

## Install from source

You need [Node.js](https://nodejs.org) 20 or newer. There are no runtime dependencies.

```sh
git clone https://github.com/Ferhatmedtahar/tabdeck.git
cd tabdeck
npm run build
```

This creates `dist/chrome` (Chrome, Edge, Brave and other Chromium browsers) and `dist/firefox`.

### Chrome or Edge

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and pick the `dist/chrome` folder.

### Firefox (128 or newer)

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on** and pick `dist/firefox/manifest.json`.

A temporary add-on is removed when Firefox restarts. For a permanent install, the add-on has to be signed by Mozilla (free), for example with `npx web-ext sign --channel=unlisted`.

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
| `storage` | Save your settings, and keep previews in session storage that is cleared when the browser closes. |
| `scripting` | Draw the switcher on top of the current page when you press the shortcut. |
| `activeTab` | Take a preview of the current tab and open the switcher on it after you press the shortcut. |
| `<all_urls>` (optional, off by default) | Take a preview of a tab whenever you switch to it. Only asked for when you turn previews on. |

tabdeck has no analytics, sends nothing over the network and does not read the text or code of the pages you visit. Previews stay in your browser's memory.

## Development

```sh
npm install          # eslint and web-ext, only needed for linting
npm run build        # build both browsers
npm run lint         # eslint
npm run lint:firefox # Mozilla's add-on linter on dist/firefox
npm run start:firefox
npm run zip          # build and zip both versions into dist/ (needs the zip command)
```

Project layout:

```
src/
  manifest.json      shared manifest, the build adds the browser-specific parts
  background.js      shortcut, previews, overlay injection, popup window fallback
  switcher.html/js/css  the tab grid
  popup.html/js/css  settings (also used as the options page)
  lib/               shared helpers: browser API, settings, keys, dates
  styles/tokens.css  design tokens
scripts/build.mjs    builds dist/chrome and dist/firefox
```

## License

MIT
