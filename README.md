# SlotBit-Finity Generator

A browser-based parametric 3D CAD generator that combines **Bitfinity** (low-profile recessed Gridfinity floor with minimal wasted vertical space) and **Slotfinity** (fractional & whole Gridfinity widths, 14 mm modular divider pitch, curved U-trough bottom corners, and angled/stepped label dividers).

Everything runs **100% client-side** in your browser—live 3D WebGL preview via Three.js, exact B-Rep CAD export (`.step` and `.stl`) via OpenCASCADE WebAssembly (`replicad`), and standalone Customizer-ready OpenSCAD (`.scad`) code generation.

## Features

- **Fractional & Standard Gridfinity Widths**: `0.5U` (20.5 mm), `0.75U` (31.0 mm), `1U` (41.5 mm), `1.5U` (62.5 mm), `2U` (83.5 mm), `3U` (125.5 mm), or custom width in mm.
- **2 Base Profiles (2.0 mm Minimum Floor) & Custom Magnets**:
  - **Gridfinity Standard**: Traditional solid 4.75 mm Gridfinity base with configurable floor thickness above it (`2.0–6.0 mm`), plus optional magnet holes with adjustable diameter/depth and **Circular** or **Star Press-Fit** hole profiles.
  - **Flat Bottom**: Zero Gridfinity feet with adjustable bottom thickness (`2.0–10.0 mm`) and bottom edge rounding (`0–3.0 mm`).
  - **Dovetail Interlocks**: Trapezoidal male tabs + matching female sockets that shrink the internal U-trough to keep trays within the Gridfinity outer footprint.
- **Curved U-Trough & Open/Closed End Caps**: Configurable `Inner Bottom Corner Radius` (auto-clamps to a full semi-circular U-trough on narrow widths) with continuous curved divider grooves, plus **U-Channel End Caps** (`None` default for modular pass-through trays, `Both`, `Front`, or `Back`).
- **Modular Profile Lock & Saved Profiles**: Lock mating dimensions (`wallHeight`, `wallThickness`, `innerBottomRadius`, `baseMode`, `floorThickness`, `slotPitch`, `dividerThickness`, `slotClearance`, `slotDepth`, `dividerStyle`, `enableInterlocks`, etc.) while freely changing `Width`, `Length`, `End Caps`, and `Labels` across trays.
- **100% Local-First Dual Storage & Offline PWA**: Save profiles to **Browser Cache (IndexedDB)** or directly to a **Local Folder** (`.slotbit.json` files via File System Access API), monitor storage usage, lock browser storage with `navigator.storage.persist()`, and install as an offline-capable PWA (including cached OpenCASCADE `.wasm` for offline STEP/STL export).
- **Shareable Configuration Links**: Copy a compact `#cfg=...` URL to share your exact tray settings and modular lock state.
- **Modular Dividers & Batch Label Plates**: Configurable slot pitch (14 mm default), `Stepped Angled Label`, `Flat`, and `Cradle V-Notch` divider styles, plus presets for metric drills, imperial drills, metric taps, and end mills.
- **Exports**: Download **STEP (`.step`)**, **STL (`.stl`)**, **OpenSCAD (`.scad`)**, or save/load **JSON** presets.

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

The repository includes [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) and dynamic `base` path handling in [`vite.config.ts`](vite.config.ts). Pushing to `main` automatically runs tests, builds `dist/` (including the OpenCASCADE `.wasm` assets), and deploys to GitHub Pages when **Settings → Pages → Source** is set to **GitHub Actions**.

## License & Commercial Licensing

- **Open Source License**: This project is licensed under the **GNU Affero General Public License v3.0 (AGPLv3)** — see [`LICENSE`](LICENSE) for the full text.
- **Commercial License**: Proprietary or closed-source commercial use (including SaaS hosting or commercial redistribution without AGPLv3 source disclosure) requires a separate commercial license. Please contact `@zadrian9` for commercial licensing inquiries.
