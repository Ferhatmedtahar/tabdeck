<p align="center">
  <img src="docs/logo.svg" width="72" height="72" alt="" />
</p>

<h1 align="center">tabdeck</h1>

<p align="center">
  See all your open tabs with previews, search them and switch from the keyboard.<br />
  Free and open source, for Chrome, Edge and Firefox.
</p>

<p align="center">
  <img src="docs/demo.gif" width="800" alt="Picking a tab in the switcher, then flipping through tabs with the deck" />
</p>

## Features

- **Switcher**: `Alt+Q` shows every open tab in a grid
- **Deck** like Alt+Tab: hold `Alt`, tap `A` to flip through large cards, let go to switch
- **Previews** of every tab you have visited, or a simple list if you turn previews off
- **Search** by title or address, and filter by when you last viewed or opened a tab
- **Grouped by window**, with the window you are in first, and split-view tabs shown together
- **Actions from the keyboard**: close, reload or open a new tab in the background
- **Themes**: light, dark or system, with your own accent color
- **Looks**: liquid glass, frosted or solid panels, with your own background, blur, corners and animation speed. The liquid edge effect needs Chrome or Edge; Firefox shows blurred glass
- **Works everywhere**: opens full screen on browser pages where extensions can't draw

`Ctrl+Tab` keeps working as usual. tabdeck only opens with its own shortcuts.

## Install

You need [Node.js](https://nodejs.org) 20 or newer.

```sh
git clone https://github.com/Ferhatmedtahar/tabdeck.git
cd tabdeck
node scripts/build.mjs
```

**Chrome or Edge (123+):** open `chrome://extensions` or `edge://extensions`, turn on **Developer mode**, click **Load unpacked** and pick `dist/chrome`.

**Firefox (128+):** open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and pick `dist/firefox/manifest.json`. It is removed when Firefox restarts until the add-on is signed by Mozilla.

Turn on **Tab previews** in the settings page that opens after install, then press `Alt+Q` or `Alt+A` on any page.

## Keys

| Keys | Action |
| --- | --- |
| `Alt+Q` | Open or close the switcher (`Option+Q` on macOS) |
| Hold `Alt`, tap `A` | Flip through the deck, let go to switch (`Option+A` on macOS). Add `Shift` to go back |
| Arrow keys | Move around |
| `Enter` | Switch to the selected tab |
| `Alt+W` / `Alt+R` / `Alt+T` | In the switcher: close, reload, or open a new tab in the background |
| `Esc` | Close tabdeck |

Change the keys in settings. Change `Alt+Q` and `Alt+A` at `chrome://extensions/shortcuts` in Chrome, `edge://extensions/shortcuts` in Edge, or in tabdeck's settings in Firefox.

## Permissions

- `tabs` to list your tabs, `storage` for settings and previews, `scripting` and `activeTab` to open the switcher or the deck over the page.
- All sites (optional, off until you turn on previews) to take a picture of a tab when you switch to it.

Nothing is sent anywhere. Previews stay on your computer, and private windows never get them.

## Development

```sh
pnpm install   # dev tools only
pnpm dev       # rebuild on every change
pnpm check     # lint and build
pnpm package   # zip both versions into dist/
```

## License

[MIT](LICENSE)
