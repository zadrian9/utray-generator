# SlotBit-Finity Generator

## Scope & Architecture
Browser-based parametric 3D CAD generator combining **Bitfinity** (low-profile Gridfinity recessed floor with minimal wasted vertical space) and **Slotfinity** (fractional & whole Gridfinity widths: 0.5U, 0.75U, 1U, 1.5U, 2U, 3U, or custom mm; 14mm modular divider pitch; curved U-trough interior with continuous divider grooves; configurable end caps; stepped/angled label dividers; and batch drill/tool label plates).
- **Tech Stack**: Vite + React 19 + TypeScript, Three.js (60fps live viewport), `replicad` + `replicad-opencascadejs` (Web Worker B-Rep CAD for STEP & STL export), parametric OpenSCAD (`.scad`) generator, `vite-plugin-pwa` (Workbox offline precaching), Vitest.
- **Key Entry Points**:
  - `src/types/config.ts`: `GeneratorConfig`, `MODULAR_LOCK_KEYS`, `SavedProfile`, presets, and label sets.
  - `src/geometry/dimensions.ts`: Exact Gridfinity, recessed-floor, curved U-trough, end-cap, slot pitch, and validation math.
  - `src/geometry/previewBuilder.ts`: Fast Three.js procedural geometry builder.
  - `src/geometry/replicadBuilder.ts` & `src/geometry/cad.worker.ts`: OpenCASCADE B-Rep builder & STEP/STL exporter.
  - `src/geometry/openscadGenerator.ts`: Standalone Customizer-ready `.scad` generator.
  - `src/storage/localStorageEngine.ts`: Dual local-first storage (IndexedDB Browser Cache + File System Access API Direct Local Folder, `BroadcastChannel` sync, `navigator.storage.persist()`).
  - `src/utils/shareLink.ts`: Compact `#cfg=...` URL encoder/decoder for sharing configurations.
  - `src/components/`: `Viewport3D.tsx`, `ControlPanel.tsx`, `ExportBar.tsx`, `OpenScadModal.tsx`, `StorageFooter.tsx`, `StorageModal.tsx`.
  - `scripts/`: `copy-wasm.mjs` (copies `.wasm` to `public/`), `generate-icons.mjs` (generates `pwa-192x192.png` and `pwa-512x512.png`).
  - `.github/workflows/deploy.yml` & `vite.config.ts`: Automated GitHub Pages build/test/deploy with dynamic subpath `base` and Workbox PWA config.

## Current Status & Priorities
- Implemented: Two base modes (`Gridfinity Standard`, `Flat Bottom` with adjustable thickness ≥2.0mm & bottom edge rounding), curved U-trough interior (`innerBottomRadius`, auto-clamping to full U on narrow widths) with uniform outer corner radius, configurable U-channel end caps (`None` default, `Both`, `Front`, `Back`), in-footprint open-top slide-in trapezoidal male/female dovetail interlocks (shrinks `innerWidth` to preserve Gridfinity outer footprint, omits Y-interlocks on open ends), configurable magnet diameter/depth (safely clamped to foot bevel) + Circular/Star Press-Fit hole profile, upward-facing laid-flat `stepped-label` dividers, fully parametric OpenSCAD expressions, Modular Profile Lock (`MODULAR_LOCK_KEYS`) + saved profiles, Local-First Dual Storage + Offline PWA (`replicad_single.wasm` precached), Shareable `#cfg=` configuration links, interactive X-section cutaway, STEP/STL/OpenSCAD export, and 18 Vitest unit tests.

## Key Invariants & Gotchas
- `replicad-opencascadejs` `.wasm` must be copied to `public/` via `scripts/copy-wasm.mjs` (runs on `postinstall`/`predev`/`prebuild`) so the Web Worker's `locateFile` resolves it cleanly using `import.meta.env.BASE_URL`.
- Workbox `cacheId` (`slotbit-finity-generator`), IndexedDB (`slotbit-finity-generator-db`), and `localStorage` keys are namespaced to avoid collisions on the shared `zadrian9.github.io` origin.
- `[hidden] { display: none !important; }` in `src/index.css` ensures flex buttons (`#folderReconnectBtn`, `#lockStorageBtn`, install button) stay hidden when `[hidden]` is set.
- Curved U-troughs preserve `>= 0.8mm` floor under continuous grooves, both base modes enforce a minimum `2.0mm` floor thickness, and enabling dovetail interlocks thickens walls inward (`effectiveWallX`) so female sockets stay inside the Gridfinity outer footprint.
- Keep boolean cutting tools slightly oversized (`0.5mm`–`1.0mm` past open faces) in `replicadBuilder.ts` and `.delete()` temporary OCCT shapes after boolean operations to prevent WASM heap exhaustion across consecutive exports.

## Dev & Verification Commands (Windows PowerShell)
- Install: `npm.cmd install`
- Dev server: `npm.cmd run dev`
- Unit tests: `npm.cmd run test`
- Production build: `npm.cmd run build`
