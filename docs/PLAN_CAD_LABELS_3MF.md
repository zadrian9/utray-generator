# UTray Generator — Planned Upgrade: Core CAD, 3D Labels & Multi-Color 3MF

**Status:** Approved specification, ready for implementation (pause point after `/grill-me` interview).
**Target Repo:** `utray-generator` (repository root)

---

## Locked-In Requirements

1. **Priority:** Core CAD & export quality first.
2. **Divider Label Placement:** Full-width (or wide centered) angled top face **flush with the tray rim height** (Slotfinity-style — maximizes label space and clears shallow drawers).
3. **3D Label Relief Modes:** Configurable toggle across **3 modes**:
   - `embossed` (raised `0.6 mm` above angled face — ideal for filament color swap / paint pen)
   - `debossed` (engraved `0.6 mm` flush into angled face)
   - `flush-inlay` (recessed `0.6 mm` into divider body + separate flush-top text solid for AMS/MMU multi-color 3MF printing)
4. **Label Text Sizing:** Auto-fit to available label face width with a max font height cap (so short `"1.0"` and long `"11/64"` both fit cleanly without overflowing).
5. **Exports:** Real 3D labels in **STEP**, **STL**, **OpenSCAD**, and new **multi-body `.3mf`** export (separate named bodies for Tray, Dividers, and Labels).
6. **Core Fixes & UX Polish:**
   - Eliminate `replicad.js:43` `RuntimeError: function signature mismatch` console warning on first STEP export.
   - Closed-bin (`innerBottomRadius = 0`, `endCaps = 'both'`) `-X` female dovetail preview parity.
   - **Undo / Redo** parameter history (`Ctrl+Z` / `Ctrl+Y` + buttons) & **Reset to Defaults**.
   - **Responsive collapsible sidebar** for smaller/narrow viewports.

---

## Phased Implementation Checklist

### Phase 1 — Config & Font Asset Setup
- **Types (`src/types/config.ts`)**:
  - Add `export type LabelReliefMode = 'embossed' | 'debossed' | 'flush-inlay';`
  - Add `labelReliefMode: LabelReliefMode` (default `'embossed'`) to `GeneratorConfig` and `MODULAR_LOCK_KEYS` if desired (or keep per-tray editable).
- **Offline Font (`public/fonts/`)**:
  - Bundle a self-contained bold sans-serif `.ttf` font (e.g., `LiberationSans-Bold.ttf` or `Inter-Bold.ttf`, zero external CDN URLs) in `public/fonts/` so `vite-plugin-pwa` precaches it for 100% offline STEP/STL/3MF text generation.
  - Update `vite.config.ts` `workbox.globPatterns` to include `ttf`.
- **Auto-Fit Sizing (`src/geometry/dimensions.ts`)**:
  - Compute `labelFaceWidth`, `labelFaceHeight`, and `computeAutoFitFontSize(label, faceWidth, faceHeight, maxFontMm)` so every label scales cleanly to fit.

### Phase 2 — Full-Width Flush Angled Divider & 3D Text B-Rep (`src/geometry/replicadBuilder.ts`, `src/geometry/previewBuilder.ts`, `src/geometry/openscadGenerator.ts`)
- **Geometry Redesign (`stepped-label`)**:
  - Replace the top-left protruding tab with a full-width angled top face flush with `outerHeight` (tilted at `labelAngleDeg`), supported cleanly by the divider body.
- **Replicad 3D Text**:
  - Load the bundled `.ttf` via `opentype.js` (or `replicad`'s `loadFont` / `drawText`) inside `cad.worker.ts` once at init.
  - Build `NamedBrepShape[]` returning:
    - `embossed`: fused text solid on divider body (or separate `Label_<name>` body in 3MF).
    - `debossed`: text solid cut `0.6 mm` into the angled face.
    - `flush-inlay`: text solid cut `0.6 mm` into the divider body + separate flush-top `Label_<name>` solid for multi-color 3MF/STEP.
- **Fix `replicad.js:43` Warning**:
  - Remove manual `deleteSketch()` calls on sketches passed to `loftWith` (let `replicad`'s `FinalizationRegistry` manage sketch wrappers) while keeping `replaceShape` on `Shape3D` solids.
- **Closed-Bin Dovetail Preview Parity (`src/geometry/previewBuilder.ts`)**:
  - Render the `-X` female dovetail socket cutout in 3D preview even when `!useChannelMode` (`innerBottomRadius = 0` and `endCaps = 'both'`).
- **OpenSCAD (`src/geometry/openscadGenerator.ts`)**:
  - Update `slotbit_divider()` to full-width flush angled face and support `label_relief_mode` (`"embossed"`, `"debossed"`, `"flush-inlay"`).

### Phase 3 — Multi-Body `.3mf` Export (`src/geometry/threemfExporter.ts`, `src/geometry/cad.worker.ts`, `src/components/ExportBar.tsx`)
- Build a lightweight, zero-CDN `.3mf` ZIP writer (using `fflate` or minimal store/deflate ZIP) emitting `[Content_Types].xml`, `_rels/.rels`, and `3D/3dmodel.model` with separate `<object>` meshes for `Tray`, `Dividers`, and `Labels` (assigning distinct base display colors so slicers auto-detect multi-color parts).
- Add **Export 3MF** button to `ExportBar.tsx` and `'3mf'` format support to `cad.worker.ts`.

### Phase 4 — UX Polish (`src/App.tsx`, `src/components/ControlPanel.tsx`, `src/index.css`)
- Add **Undo / Redo** history stack (`Ctrl+Z` / `Ctrl+Y` + header/sidebar buttons).
- Add **Reset to Defaults** button (with confirmation or undoable via Undo stack!).
- Add **Collapsible Sidebar** toggle button + responsive drawer behavior on narrow screens (`<= 860px`).

### Phase 5 — Verification
- Add Vitest unit tests for auto-fit font sizing, 3MF XML/archive structure, and `labelReliefMode` OpenSCAD output.
- Run `npm.cmd run test` and `npm.cmd run build` (verifying `.ttf` is precached in `dist/sw.js`).
- Test `.step`, `.stl`, and `.3mf` consecutive exports in the browser with zero console warnings/errors.
