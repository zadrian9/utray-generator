# UTray Generator

## Scope & Architecture
Browser-based parametric 3D CAD generator for modular Gridfinity U-channel tooling trays and dividers (fractional & whole Gridfinity widths: 0.5U, 0.75U, 1U, 1.5U, 2U, 3U, or custom mm; 14mm modular divider pitch; curved U-trough interior with continuous divider grooves; configurable end caps; stepped/angled label dividers; and batch drill/tool label plates).
- **Tech Stack**: Vite + React 19 + TypeScript, Three.js (60fps live viewport), `replicad` + `replicad-opencascadejs` (Web Worker B-Rep CAD for STEP, STL, and multi-body 3MF export), parametric OpenSCAD (`.scad`) generator, `vite-plugin-pwa` (Workbox offline precaching), Vitest.
- **Key Entry Points**:
  - `src/types/config.ts`: `GeneratorConfig`, `MODULAR_LOCK_KEYS`, `PRINTER_BED_PRESETS`, `MATERIAL_PRESETS`, `SavedProfile`, presets, and label sets.
  - `src/geometry/dimensions.ts`: Exact Gridfinity, multi-lane (`1–6` lanes, uniform/custom), stacking lip (`+4.4mm`), finger scoop, recessed-floor, curved U-trough, end-cap, slot pitch, divider-plate layout (`computeDividerPlateLayout`), build-plate fit & auto-split (`computeBedFit`, `computeSplitSegments`), drawer layout solver (`solveDrawerLayout`), analytical volume/filament mass (`computeVolumeEstimate`), and validation math.
  - `src/geometry/previewBuilder.ts`: Fast Three.js procedural geometry builder (with `sampleSyncedRoundedRect` for crisp closed-end stacking lip rings), printer bed footprint overlay (`buildPrinterBedOverlay`), and print-bed contact overlay (`buildPrintContactOverlay`).
  - `src/geometry/replicadBuilder.ts`, `src/geometry/cad.worker.ts`, & `src/geometry/threemfExporter.ts`: OpenCASCADE B-Rep builder (multi-lane, stacking lip, finger scoop, multi-width divider plates, bundled `public/fonts/UTray-Bold.ttf` 3D text relief), STEP/STL/multi-body 3MF exporter, and `buildStoreZip` batch segment ZIP exporter.
  - `src/geometry/openscadGenerator.ts`: Standalone Customizer-ready `.scad` generator with multi-lane, stacking lip, finger scoop, and multi-width divider plate parity.
  - `src/storage/localStorageEngine.ts`: Dual local-first storage (IndexedDB Browser Cache + File System Access API Direct Local Folder, `BroadcastChannel` sync, `navigator.storage.persist()`).
  - `src/utils/shareLink.ts`: Compact `#cfg=` URL encoder/decoder for sharing configurations.
  - `src/components/`: `Viewport3D.tsx`, `ControlPanel.tsx`, `ExportBar.tsx`, `DrawerPlannerModal.tsx`, `OpenScadModal.tsx`, `StorageFooter.tsx`, `StorageModal.tsx`.
  - `scripts/`: `copy-wasm.mjs` (copies `.wasm` to `public/`), `generate-icons.mjs` (generates `pwa-192x192.png` and `pwa-512x512.png`).
  - `.github/workflows/deploy.yml` & `vite.config.ts`: Automated GitHub Pages build/test/deploy with dynamic subpath `base` and Workbox PWA config.

## Current Status & Priorities
- **Current Pause Point**: **Phase 2 is implemented, verified, and published** (58/58 Vitest unit tests, clean `npm.cmd run build`, browser-verified; repo: https://github.com/zadrian9/utray-generator, live Pages: https://zadrian9.github.io/utray-generator/) ([docs/PLAN_PHASE2_MODULAR_WORKFLOW.md](docs/PLAN_PHASE2_MODULAR_WORKFLOW.md)), expanding Phase 1 into a workshop drawer-planning and print-production suite:
  - **2A — Multi-Lane Parallel U-Channel Blocks**: `1–6` parallel lanes (`uniform` or `custom` widths), configurable partition wall thickness (`1.2–6.0mm`, `>= 0.6mm` web guard), unified B-Rep/preview/OpenSCAD blocks, and distinct-width grouping in `Assembly` and `Divider Plate` modes.
  - **2B — Optional Gridfinity Stacking Lip & Finger Scoop**: `+4.4mm` stepped Gridfinity top rim (`enableStackingLip`, omitting open ends with automatic warning) and semicircular thumb cutouts (`enableFingerScoop`, `scoopRadius`) on closed end walls, cleanly coordinated with female dovetail sockets.
  - **2C — Printer Build-Plate Fit Check & Auto-Split**: Printer bed presets (`Bambu A1 Mini`, `Bambu X1/P1/A1`, `Prusa MK4`, `Ender-3`, `Custom`) with `Y = 0` footprint overlay, live HUD/ControlPanel fit badges, and **Split for Build Plate** (`Front` + `None` + `Back` and lane-slice segments) with one-click segment loading and batch `.zip` export (`.stl`, `.3mf`, `.step`, `.scad`).
  - **2D — Drawer Layout Calculator**: `DrawerPlannerModal.tsx` (`Drawer interior W × D mm` + preferred `U` mix) computing `cols × rows`, custom-width `flat-bottom` filler trays, bed-split modular chains, one-click segment loading, and **Export All Pieces (.zip)** (`.stl`, `.3mf`, `.step`, `.scad` + `DRAWER_LAYOUT_SUMMARY.txt` with OCCT worker geometry caching).
  - **2E — Filament Estimate & Print Orientation View**: Analytical volume (`cm³`) and filament mass (`g` by infill `%` and material density) in the HUD & sidebar, plus a **Print View** first-layer bed contact overlay in `Viewport3D.tsx`.
- **Implemented Baseline (Phase 1)**: Full-width angled `stepped-label` divider face flush with tray rim height, bundled offline `public/fonts/UTray-Bold.ttf` with `embossed`/`debossed`/`flush-inlay` 3D label geometry, zero-dependency multi-body `.3mf` export, two base modes (`Gridfinity Standard`, `Flat Bottom` ≥2.0mm), curved U-trough interior, configurable end caps (`None` default, `Both`, `Front`, `Back`), in-footprint trapezoidal dovetail interlocks, Circular/Star Press-Fit magnets, Modular Profile Lock (`MODULAR_LOCK_KEYS`), Local-First Dual Storage + Offline PWA, `#cfg=` share links, Undo/Redo, and collapsible sidebar.

## Key Invariants & Gotchas
- `replicad-opencascadejs` `.wasm` must be copied to `public/` via `scripts/copy-wasm.mjs` (runs on `postinstall`/`predev`/`prebuild`) so the Web Worker's `locateFile` resolves it cleanly using `import.meta.env.BASE_URL`.
- Workbox `cacheId` (`utray-generator`), IndexedDB (`utray-generator-db`), and `localStorage` keys are namespaced to avoid collisions on the shared `zadrian9.github.io` origin.
- `[hidden] { display: none !important; }` in `src/index.css` ensures flex buttons (`#folderReconnectBtn`, `#lockStorageBtn`, install button) stay hidden when `[hidden]` is set.
- Curved U-troughs preserve `>= 0.8mm` floor under continuous grooves, both base modes enforce a minimum `2.0mm` floor thickness, and enabling dovetail interlocks thickens walls inward (`effectiveWallX`) so female sockets stay inside the Gridfinity outer footprint.
- Multi-lane internal partitions enforce `>= 0.6mm` web thickness between back-to-back divider grooves; Y-interlocks are automatically suppressed on scooped end walls if a lane finger scoop overlaps `x = 0`.
- Keep boolean cutting tools slightly oversized (`0.5mm`–`1.0mm` past open faces) in `replicadBuilder.ts` and `.delete()` temporary OCCT shapes and loft sketches after boolean/loft operations (including per-segment loops in `cad.worker.ts`) to prevent WASM heap exhaustion across consecutive or batch exports.
- Always use `shape.blobSTEP()` (via `buildSingleCompoundForStl` for multi-part exports) instead of `replicad.exportSTEP()` in `cad.worker.ts` to avoid `replicad@0.20.5`'s `XSControl_WorkSession` `FinalizationRegistry` double-free crash (`RuntimeError: function signature mismatch`) and `TDocStd_Document` heap leak; respawn the CAD worker after completed batch ZIP exports to reclaim WASM memory.
- Always weld per-face OpenCASCADE meshes via `weldMeshFor3MF()` in `threemfExporter.ts` before writing 3MF XML so indexed 3MF exports are watertight with 0 open edges.

## Dev & Verification Commands (Windows PowerShell)
- Install: `npm.cmd install`
- Dev server: `npm.cmd run dev`
- Unit tests: `npm.cmd run test`
- Production build: `npm.cmd run build`
