# AGENTS.md

These instructions apply within this repository.

## Project Scope

- This project is a Vite + React + TypeScript client for Neshan Radio.
- The app is an installable PWA with a manifest, icons, and a production service worker.
- The station lineup is config-driven and intended to stay easy to maintain.

## Commands

- Install dependencies: `npm install`
- Run the dev server: `npm run dev`
- Create a production build: `npm run build`

## Implementation Notes

- Keep user-facing copy free of internal implementation details, file paths, raw stream URLs, and APK-analysis notes.
- Prefer local/system fonts only. Do not add remote font imports.
- In Vite dev, do not rely on the production service worker. Keep dev behavior free of stale-cache interference.
- Keep changes focused. Avoid refactoring unrelated parts of the player.

## UI Notes

- Preserve the existing visual direction unless a task explicitly asks for redesign work.
- Keep the station cards responsive. Status badges and labels must stay inside their containers at narrow widths.
