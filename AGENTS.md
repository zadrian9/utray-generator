# SlotBit-Finity Generator

## Scope & Architecture
Browser-based parametric 3D CAD generator combining **Bitfinity** (low-profile Gridfinity recessed floor with minimal wasted vertical space) and **Slotfinity** (fractional & whole Gridfinity widths: 0.5U, 0.75U, 1U, 1.5U, 2U, 3U, or custom mm; 14mm modular divider pitch; curved U-trough interior with continuous divider grooves; configurable end caps; stepped/angled label dividers; and batch drill/tool label plates).
- **Tech Stack**: Vite + React 19 + TypeScript, Three.js (60fps live viewport), `replicad` + `replicad-opencascadejs` (Web Worker B-Rep CAD for STEP & STL export), parametric OpenSCAD (`.scad`) generator, Vitest.
- **Key Entry Points**:
  - `src/types/config.ts`: `GeneratorConfig`, presets, and label sets.
  - `src/geometry/dimensions.ts`: Exact Gridfinity, recessed-floor, curved U-trough, end-cap, slot pitch, and validation math.
  - `src/geometry/previewBuilder.ts`: Fast Three.js procedural geometry builder.
  - `src/geometry/replicadBuilder.ts` & `src/geometry/cad.worker.ts`: OpenCASCADE B-Rep builder & STEP/STL exporter.
  - `src/geometry/openscadGenerator.ts`: Standalone Customizer-ready `.scad` generator.
  - `src/components/`: `Viewport3D.tsx`, `ControlPanel.tsx`, `ExportBar.tsx`, `OpenScadModal.tsx`.
  - `.github/workflows/deploy.yml` & `vite.config.ts`: Automated GitHub Pages build/test/deploy with dynamic subpath `base`.

## Current Status & Priorities
- Implemented: Three base modes (`GF Recessed`, `GF Standard`, `Flat Bottom` with adjustable thickness & bottom edge rounding), curved U-trough interior (`innerBottomRadius`, auto-clamping to full U on narrow widths), configurable U-channel end caps (`Both`, `Front`, `Back`, `None`), interactive X-section cutaway, STEP/STL/OpenSCAD export, and 11 Vitest unit tests.

## Key Invariants & Gotchas
- `replicad-opencascadejs` `.wasm` must be copied to `public/` via `scripts/copy-wasm.mjs` (runs on `postinstall`/`predev`/`prebuild`) so the Web Worker's `locateFile` resolves it cleanly using `import.meta.env.BASE_URL`.
- Square-bottom low-profile recessed floor cavity must stay safely inside the 4.75mm Gridfinity foot chamfer below `Z = 4.75mm` to avoid thin-wall breakthroughs; curved U-troughs preserve `>= 0.8mm` floor under continuous grooves.
- Keep boolean cutting tools slightly oversized (`0.5mm`–`1.0mm` past open faces) in `replicadBuilder.ts` and `.delete()` temporary OCCT shapes after boolean operations to prevent WASM heap exhaustion across consecutive exports.

## Dev & Verification Commands (Windows PowerShell)
- Install: `npm.cmd install`
- Dev server: `npm.cmd run dev`
- Unit tests: `npm.cmd run test`
- Production build: `npm.cmd run build`
