# UTray Generator

**Live App (GitHub Pages):** https://zadrian9.github.io/utray-generator/

A browser-based parametric 3D CAD generator for modular Gridfinity **U-channel tooling trays** and **custom dividers**, supporting fractional & whole Gridfinity widths, 14 mm modular divider pitch, curved U-trough bottom corners, open/closed end caps, and angled/stepped label dividers.

Everything runs **100% client-side** in your browser—live 3D WebGL preview via Three.js, exact B-Rep CAD export (`.step`, `.stl`, and multi-body `.3mf`) via OpenCASCADE WebAssembly (`replicad`), and standalone Customizer-ready OpenSCAD (`.scad`) code generation.

## Features

- **Fractional & Standard Gridfinity Widths**: `0.5U` (20.5 mm), `0.75U` (31.0 mm), `1U` (41.5 mm), `1.5U` (62.5 mm), `2U` (83.5 mm), `3U` (125.5 mm), or custom width in mm.
- **2 Base Profiles (2.0 mm Minimum Floor) & Custom Magnets**:
  - **Gridfinity Standard**: Traditional solid 4.75 mm Gridfinity base with configurable floor thickness above it (`2.0–6.0 mm`), plus optional magnet holes with adjustable diameter/depth and **Circular** or **Star Press-Fit** hole profiles.
  - **Flat Bottom**: Zero Gridfinity feet with adjustable bottom thickness (`2.0–10.0 mm`) and bottom edge rounding (`0–3.0 mm`).
  - **Dovetail Interlocks**: Trapezoidal male tabs + matching female sockets that shrink the internal U-trough to keep trays within the Gridfinity outer footprint.
- **Curved U-Trough & Open/Closed End Caps**: Configurable `Inner Bottom Corner Radius` (auto-clamps to a full semi-circular U-trough on narrow widths) with continuous curved divider grooves, plus **U-Channel End Caps** (`None` default for modular pass-through trays, `Both`, `Front`, or `Back`).
- **Modular Profile Lock & Saved Profiles**: Lock mating dimensions (`wallHeight`, `wallThickness`, `innerBottomRadius`, `baseMode`, `floorThickness`, `slotPitch`, `dividerThickness`, `slotClearance`, `slotDepth`, `dividerStyle`, `enableInterlocks`, etc.) while freely changing `Width`, `Length`, `End Caps`, and `Labels` across trays.
- **100% Local-First Dual Storage & Offline PWA**: Save profiles to **Browser Cache (IndexedDB)** or directly to a **Local Folder** (`.utray.json` files via File System Access API), monitor storage usage, lock browser storage with `navigator.storage.persist()`, and install as an offline-capable PWA (including cached OpenCASCADE `.wasm` for offline STEP/STL export).
- **Shareable Configuration Links**: Copy a compact `#cfg=...` URL to share your exact tray settings and modular lock state.
- **Modular Dividers & 3D Labels**: Configurable slot pitch (14 mm default), full-width flush-height `Stepped Angled Label` with auto-fit offline bold font (`Embossed`, `Debossed`, or `Flush Inlay` 3D text), `Flat`, and `Cradle V-Notch` divider styles, plus presets for metric drills, imperial drills, metric taps, and end mills.
- **Multi-Lane Parallel U-Channel Blocks**: Configure `1–6` uniform or custom-width parallel lanes inside a single Gridfinity block, with lane-matched dividers in `Assembly` and `Divider Plate` modes.
- **Stacking Lip & Finger Scoop**: Optional `4.4 mm` stepped Gridfinity stacking lip (in `Gridfinity Standard` mode, omitted on open ends with automatic warnings) and curved thumb finger scoops on closed end walls.
- **Build-Plate Fit Check & Auto-Split**: Live printer bed overlay (`Bambu A1 Mini`, `Bambu X1/P1`, `Prusa MK4`, `Ender-3`, or `Custom`) with overflow badges and **Split for Build Plate** (load individual segments or export a batch `.zip` of STEP/STL/3MF/SCAD files).
- **Drawer Layout Calculator & Filament HUD**: Plan `cols × rows` drawer layouts with custom-width filler trays, bed-split modular chains, one-click segment loading, live volume/mass (`cm³` / `g`) estimates, and **Print View** bed contact footprint overlays.
- **UX & Workspace**: Undo/Redo (`Ctrl+Z` / `Ctrl+Y`), undoable Reset to Defaults, and a collapsible responsive sidebar (`<= 860px` drawer).
- **Exports**: Download **STEP (`.step`)**, **STL (`.stl`)**, **Multi-Body 3MF (`.3mf` with Tray/Dividers/Labels materials for AMS/MMU slicers)**, **OpenSCAD (`.scad`)**, or save/load **JSON** presets.

## Local Development

```bash
npm install
npm run dev
```

### Verification

```bash
npm run test
npm run build
```

## GitHub Pages Deployment

Live at **https://zadrian9.github.io/utray-generator/**.

The repository includes [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) and dynamic `base` path handling in [`vite.config.ts`](vite.config.ts). Pushing to `main` automatically runs tests, builds `dist/` (including the OpenCASCADE `.wasm` assets), and deploys to GitHub Pages when **Settings → Pages → Source** is set to **GitHub Actions**.

## License & Commercial Licensing

- **Open Source License**: This project is licensed under the **GNU Affero General Public License v3.0 (AGPLv3)** — see [`LICENSE`](LICENSE) for the full text.
- **Commercial License**: Proprietary or closed-source commercial use (including SaaS hosting or commercial redistribution without AGPLv3 source disclosure) requires a separate commercial license. Please contact `@zadrian9` for commercial licensing inquiries.
