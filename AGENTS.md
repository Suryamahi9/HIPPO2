# Repository Guidelines

## Project Structure

`app/src/main.ts` connects the Three.js scene, UI, and Zustand store. Under `app/src/`, put scene objects and materials in `world/`, camera and scroll behavior in `systems/`, DOM controls in `ui/`, and shared state in `state/store.ts`. Generate textures and posters in `world/textures.ts` to keep the HTML build self-contained.

The build script combines `index.html`, `body.html`, `styles.css`, and bundled JavaScript. Preserve the CSS, BODY, and JS placeholders in `index.html`. Edit the source files and rebuild to update the generated HTML.

## Build and Local Development

Run these commands from `app/` after `cd app`.

- `npm install` installs application and build dependencies.
- `npx tsc --noEmit` checks strict TypeScript types separately from bundling.
- `npm run build -- --debug` writes `dist/debug.html` with inline source maps. Open it in a browser and rebuild after changes.
- `npm run build` writes the minified release to `../download/hippo.html`.

## Coding Style and Naming

Use two-space indentation, single quotes, semicolons, and `import type` for type-only imports. Use PascalCase for classes and their primary modules (`SceneManager.ts`), camelCase for functions and variables, and lowercase names for utilities (`math.ts`). Follow nearby formatting because the project has no configured linter or formatter.

## Testing

The project has no unit test runner or coverage threshold. Type-check and build before submitting changes. For visual changes, scroll through the affected sections and check the browser console.

For repeatable screenshots, run the following from the repository root after a debug build. Playwright is a separate dependency for the screenshot script.

```sh
npm install --no-save playwright
npx playwright install chromium
node scripts/shot.mjs app/dist/debug.html app/dist/shots scripts/actions/quick.json
```

Review the screenshots and console output. Add scenarios under `scripts/actions/` using descriptive JSON filenames and numbered captures such as `03-anatomy.jpg`.

## Commits and Pull Requests

This checkout has no Git history to establish a commit convention. Use short imperative subjects such as `Fix camera drift in the anatomy section`. Describe the change, link relevant issues, list checks performed, and attach before-and-after screenshots for visual changes.
