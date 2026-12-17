# SlotBit-Finity Generator

A browser-based parametric 3D CAD generator that combines **Bitfinity** (low-profile recessed Gridfinity floor with minimal wasted vertical space) and **Slotfinity** (fractional & whole Gridfinity widths, 14 mm modular divider pitch, curved U-trough bottom corners, and angled/stepped label dividers).

Everything runs **100% client-side** in your browser—live 3D WebGL preview via Three.js, exact B-Rep CAD export (`.step` and `.stl`) via OpenCASCADE WebAssembly (`replicad`), and standalone Customizer-ready OpenSCAD (`.scad`) code generation.

## Features

- **Fractional & Standard Gridfinity Widths**: `0.5U` (20.5 mm), `0.75U` (31.0 mm), `1U` (41.5 mm), `1.5U` (62.5 mm), `2U` (83.5 mm), `3U` (125.5 mm), or custom width in mm.
- **3 Base Profiles**:
  - **GF Recessed**: Bitfinity-style low-profile floor recessed into the 4.75 mm Gridfinity foot cavity.
  - **GF Standard**: Traditional solid 4.75 mm Gridfinity base with configurable floor thickness above it.
  - **Flat Bottom**: Zero Gridfinity feet with adjustable bottom thickness (`1.0–10.0 mm`) and bottom edge rounding (`0–3.0 mm`).
- **Curved U-Trough & Open/Closed End Caps**: Configurable `Inner Bottom Corner Radius` (auto-clamps to a full semi-circular U-trough on narrow widths) with continuous curved divider grooves, plus **U-Channel End Caps** (`Both`, `Front`, `Back`, `None`).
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
