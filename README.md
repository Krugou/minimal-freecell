# Minimal FreeCell

A sharp, fast FreeCell for the browser. **[Play it](https://krugou.github.io/minimal-freecell/)**

- Classic numbered deals (1 to 1,000,000), shareable as links such as `#617`
- Drag cards, or tap to send them to the best legal spot
- Supermoves, safe auto-foundation and unlimited undo
- Time, moves, win streak and statistics, saved in your browser
- English and Finnish, following your browser language
- Three table colours, synthesised sounds, desktop and mobile layouts

Shortcuts: `U` or `Ctrl+Z` undo, `R` restart, `N` new game, `M` sound.

Leaving a game after your first move counts as a loss. Restarting the same deal does not.

## Development

Requires Node 22.18 or newer.

```sh
npm install
npm run dev
npm test
npm run build
```

Pushes to `main` deploy to GitHub Pages.
