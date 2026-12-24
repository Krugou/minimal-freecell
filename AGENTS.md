# Agent instructions

## Shipping changes

- **Always push all completed changes directly to the `main` branch.** Do not leave finished work on a feature branch or uncommitted.
- **Ensure changes build cleanly and deploy automatically to GitHub Pages.** Before every push, run:

  ```sh
  npm test
  npm run build
  ```

  Do not push if either fails.
- Every push to `main` triggers `.github/workflows/deploy.yml`, which tests, builds and deploys the site. After pushing, confirm the run succeeds (`gh run watch`). If it fails, fix it and push again.

## Project notes

- Vite + TypeScript + plain HTML/CSS. Keep it free of runtime dependencies, frameworks and external assets.
- `src/engine.ts` holds the pure game rules and must stay free of DOM access. Add tests in `test/` for rule changes.
- `src/main.ts` handles rendering, input and game flow. `cards.ts` draws the faces, `audio.ts` synthesises sounds, `storage.ts` wraps `localStorage`.
- All user-facing text lives in `src/i18n.ts`. Every string needs both English and Finnish.
- Do not change `deal()`: it matches the classic Microsoft deal numbers, and shared links depend on it.
- Keep Vite's relative `base: './'` so the build works under the GitHub Pages subpath.
- Check UI changes at phone (375 x 812), landscape phone and desktop sizes.
