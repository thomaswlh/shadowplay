# ShadowPlay

English | [繁體中文](README.zh-TW.md)

A local-first digital shadow puppet theatre built for young creators (ages 6–12) and university student volunteers. ShadowPlay brings handmade paper and translucent plastic puppets onto a digital stage with local background removal, manual touch-up tools, live multi-character controls, lighting and silhouette simulation, portable JSON backups, an offline-replayable AI Magic Theatre, and an optional DeepSeek AI Director workbench.

## Key Features

### Asset Import & Cutout Editing
- **Local import with originals preserved**: Supports JPG, PNG, and WebP entirely in the browser while keeping full-resolution source images intact.
- **Background removal & manual touch-up**: Includes flood-fill edge cutout, light/dark backdrop modes, eyedropper color picking, and undoable crop, rectangle removal, eraser, and restore brushes.
- **Custom backgrounds**: Ships with three built-in scenes (Traditional Shadow Theatre, Moonlit Forest, Paper Adventure) plus local import, naming, preview, and management for custom backdrops.

### Live Digital Shadow Stage
- **Multi-puppet controls**: Independent drag, scale, rotate, flip, layer ordering, jump, and wobble controls, plus role tagging (character, prop, or scenery).
- **Lighting & silhouette simulation**: Real-time lamp brightness, shadow softness, and color vs. black silhouette modes.
- **Presentation mode**: Fullscreen performance view with keyboard shortcuts (arrow keys to move, scale, rotate, flip, jump, wobble, and undo).

### AI Magic Theatre & Optional AI Director
- **Offline stories & timeline scrubbing**: Supports local rule-based story drafts, importing external `shadowplay-performance` JSON scripts, full timeline scrubbing, and automated playback with collision-aware speech bubbles and bottom subtitles.
- **Optional DeepSeek AI Director**: Connects through same-origin Vite server middleware, supporting both new stories and revisions/continuations of the current story. The director inspects authorized cutouts, edits performances through safe tools, and reviews keyframes rendered by the real stage engine.
- **Explicit consent & non-destructive apply**: Selected cutouts are sent only after explicit authorization, and generated candidates enter the editor only when the operator clicks Apply, leaving the saved stage untouched.

### Local Storage & Portable Backups
- **Two-layer local persistence**: Source images and cutouts are stored in browser IndexedDB, while stage settings and recent edits sync to localStorage to reduce data loss on sudden reloads.
- **Single-file backup & fault tolerance**: Export and restore complete JSON backups (source images, cutouts, custom backgrounds, and stage settings). If a single puppet or background image becomes unreadable, the rest of the stage still loads and runs.

## Tech Stack & Requirements

- **Frontend**: React 19, TypeScript, Vite 8
- **Testing**: Vitest (unit tests), Node Test Runner (server tests), Playwright (Chromium E2E tests)
- **Runtime**: Node.js 22 or 24 (verified on Node.js 24.18.0) and Chromium / Google Chrome
- **Network**: Manual stage, local story drafts, and prepared story playback require no database, credentials, or internet access. Only the optional DeepSeek AI Director requires internet access and server-side configuration.

## Quick Start

Install dependencies and run locally:

```bash
npm ci
npm run dev
```

For workshop use, build and serve the production bundle, then open `127.0.0.1:4173` in Chrome:

```bash
npm ci
npm run build
npm run preview
```

## Optional: DeepSeek AI Director Setup

To enable the AI Director workbench, configure the server-side environment variables listed in [`.env.example`](.env.example) in the terminal running `npm run preview`.

- **Server-side isolation**: Keep provider settings strictly in the server shell environment rather than client bundles, browser storage, story JSON, or Git. When unconfigured, the AI Director panel shows as unavailable while all other theatre features work normally.
- **Model & protocol**: Defaults to `deepseek-flash` (Chat Completions tool calls, thinking mode, and multi-turn image messages). Raw provider responses are never exposed to the browser.
- **Image scope**: After consent is checked, only cutouts for the selected assets (resized to max 512 px and re-encoded as WebP) and director-rendered stage keyframes are sent. Original uncropped files stay local.

## Scripts & Verification

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local Vite dev server (`127.0.0.1`) |
| `npm run build` | Run TypeScript type-checking (`tsc --noEmit`) and build for production |
| `npm run preview` | Serve the production build locally (`127.0.0.1:4173`) |
| `npm test` | Run `src/` unit tests with Vitest |
| `npm run test:server` | Run AI Director server middleware tests (`server/director.test.mjs`) |
| `npm run test:e2e` | Run Playwright Chromium end-to-end tests |
| `npm run rehearse` | Run the offline rehearsal script against a running `preview` server (writes `docs/audits/evidence/phase-2-rehearsal-results.json`) |

> On macOS, Playwright prefers the locally installed Google Chrome; on other platforms, install Playwright Chromium first.

## Project Structure

- `src/components/`: Stage, control panel, import/background/help dialogs, Magic Theatre, and Director panel
- `src/hooks/`: Puppet assets, custom backgrounds, and speech narration hooks
- `src/lib/`: Cutout processing, stage math and rendering, playback timeline, director tools, diagnostics, and storage
- `server/`: Same-origin Vite middleware (DeepSeek AI Director proxy, budget and turn guards)
- `tests/`: Playwright E2E suites (manual stage, Magic Theatre, AI Director)
- `public/`: Built-in sample puppet SVGs (`dragon`, `flower`, `rabbit`) and web manifest
- `docs/`: Workshop operator guide (Traditional Chinese) and phase audit reports
- `.env.example`: Environment variable template for the optional AI Director server

## Offline Operation & Backups

- **Offline boundary**: External internet can be disconnected during a workshop as long as the local `npm run preview` server stays running. Production does not register a new service worker, so reloading after stopping the server is not supported.
- **Consistent browser profile**: Use the same Chrome profile, host, and port (`127.0.0.1:4173`) so local IndexedDB data remains accessible.
- **Saving & backups**: Wait for the local save confirmation after adding a new puppet so IndexedDB finishes writing. Clearing browser site data deletes local assets; export a full JSON backup for important projects (story JSON files are downloaded separately).

## Known Limitations & Workshop Notes

- **Cutouts & physical projection**: Automatic cutout cannot reliably handle all translucent plastic glare, shadows, or busy backgrounds, so manual touch-up remains essential. On-screen preview approximates lighting and does not replace testing with the real projector and room lighting.
- **File & memory guards**: Single-image imports are capped at 25 MB and 40 MP (processed to max 1600 px); full project backups enforce a 150 MB total limit and 30 MB per-image guard.
- **Motion & speech synthesis**: Jump and wobble animations move each puppet as a rigid body without jointed limbs. Voice narration depends on Traditional Chinese voices installed in the OS; subtitles remain available when no voice is installed.
- **AI Director verification status**: DeepSeek integration is verified end-to-end with mock tests, but live provider latency, cost, and story quality have not yet been evaluated against a live account. Confirm provider data terms, obtain consent before sending participant artwork, and review generated stories before presenting them.

## Documentation

The detailed operator manual and audit reports are written in Traditional Chinese:

- [Workshop Operator Guide](docs/workshop-operator-guide.md)
- [Phase 3.2 Stage Refinement Report](docs/audits/shadowplay-phase-3-2-stage-refinement.md)
- [Phase 3.1 Refinement Report](docs/audits/shadowplay-phase-3-1-refinement.md)
- [Phase 3 Independent Audit Report](docs/audits/shadowplay-phase-3-independent-audit.md)
- [Phase 3 AI Magic Theatre Report](docs/audits/shadowplay-phase-3-ai-magic-theatre.md)
- [Phase 2 Stabilization Report](docs/audits/shadowplay-phase-2-stabilization.md)
- [Initial Implementation Audit](docs/audits/shadowplay-implementation-audit.md)
