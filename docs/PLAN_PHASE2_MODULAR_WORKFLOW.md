# UTray Generator — Phase 2 Plan: Multi-Lane Blocks, Stacking Lip, Build-Plate Auto-Split & Drawer Planner

**Status:** Secondary roadmap (queued after [PLAN_CAD_LABELS_3MF.md](./PLAN_CAD_LABELS_3MF.md) is complete).
**Target Repo:** `utray-generator` (repository root)

---

## Scope Overview

Phase 2 expands UTray Generator from single-channel trays into a complete workshop drawer-planning and print-production suite:
1. **Multi-Lane Parallel U-Channel Blocks**
2. **Optional Gridfinity Stacking Lip & Finger Scoop**
3. **Printer Build-Plate Fit Check & Auto-Split**
4. **Drawer Layout Calculator**
5. **Filament / Volume Estimate & Print-Bed Orientation Helpers**

---

## Detailed Phased Breakdown

### 2A. Multi-Lane Parallel U-Channel Blocks
- **Config (`src/types/config.ts`)**:
  - Add `laneCount: number` (`1–6`, default `1`) and `laneMode: 'uniform' | 'custom'` + `customLaneWidthsMm?: number[]`.
  - Add `laneDividerThickness: number` (wall thickness between adjacent parallel U-channels, default `2.0 mm`).
- **Math & Geometry (`dimensions.ts`, `previewBuilder.ts`, `replicadBuilder.ts`, `openscadGenerator.ts`)**:
  - Compute per-lane X center offsets and inner channel widths inside the overall Gridfinity `outerWidth` (or sum of fractional lane widths).
  - Extrude / cut all `laneCount` U-channels and continuous curved divider grooves across each lane into one solid fused Gridfinity block (matching multi-row Slotfinity trays).
  - In `Assembly` / `Divider Plate` modes, generate dividers sized for each lane width if lanes differ.

### 2B. Optional Gridfinity Stacking Lip & Finger Scoop
- **Gridfinity Stacking Lip**:
  - Toggle `enableStackingLip: boolean` (available in `Gridfinity Standard` mode).
  - Add the standard 4.4 mm stepped Gridfinity top rim profile around the outer perimeter (`outerHeight` + lip height, or integrated into total height) across 3D preview, B-Rep STEP/STL, and OpenSCAD.
  - Automatically warn if `endCaps !== 'both'` (stacking lips normally require closed rims, or omit lip on open ends).
- **Finger Scoop**:
  - Toggle `enableFingerScoop: boolean` + `scoopRadius` on closed end walls (`Front` / `Back` / `Both`) to carve a smooth curved thumb cutout for easier tool/bit pickup.

### 2C. Printer Build-Plate Fit Check & Auto-Split
- **Printer Bed Presets**:
  - `none` (Off), `bambu-a1-mini` (`180×180 mm`), `bambu-x1-p1` (`256×256 mm`), `prusa-mk4` (`250×210 mm`), `ender-3` (`220×220 mm`), `custom` (`bedWidthMm × bedDepthMm`).
- **3D Viewport Overlay (`Viewport3D.tsx`)**:
  - Render a subtle dashed/outlined printer bed footprint on `Y = 0` with margin indicators when enabled.
  - Show a live warning badge in the HUD and `ControlPanel` if the current tray or `Divider Plate` exceeds the selected bed dimensions.
- **Auto-Split Long Trays**:
  - When a tray exceeds `bedDepthMm` (or `bedWidthMm`), offer a **Split for Build Plate** action that automatically breaks a long open-ended tray into mating `Front` + `None` (middle) + `Back` segments (with optional Y-dovetails or Gridfinity baseplate alignment) and packages them or lets the user export each segment cleanly.

### 2D. Drawer Layout Calculator
- **Drawer Planner Modal (`src/components/DrawerPlannerModal.tsx`)**:
  - Inputs: Drawer interior `Width (mm)` and `Depth (mm)`, Gridfinity baseplate clearance, and preferred lane/tray width mix (`0.5U`, `0.75U`, `1U`, `1.5U`, `2U`, `3U`).
  - Output:
    - Exact Gridfinity grid count (`cols × rows`) + remaining filler space (mm) + suggested custom-width filler tray.
    - Recommended modular open-ended chain per column (e.g., `4U Front + 4U None + 3U Back` split to fit the user's selected printer bed!).
    - One-click **"Load Segment into Generator"** button for each piece in the plan.

### 2E. Filament Estimate & Print-Bed Orientation Helpers
- **HUD Volume & Weight Estimate**:
  - Compute approximate solid volume (`cm³`) and estimated filament mass (`g`, configurable infill `%` / material density, default PLA `1.24 g/cm³`) in the viewport HUD.
- **Print-Bed Orientation Preview**:
  - Toggleable "Print Orientation" view in `Viewport3D` showing exact bed contact footprint for `Tray`, `Single Divider`, and `Divider Plate`.

---

## Verification Plan (When Phase 2 Is Implemented)
- Unit tests for multi-lane X offsets, stacking lip height math, build-plate overflow detection, and drawer layout tiling solver.
- B-Rep STEP/STL/3MF + OpenSCAD verification for multi-lane blocks and stacking-lip trays.
- `npm.cmd run test` and `npm.cmd run build` passing with zero errors.
