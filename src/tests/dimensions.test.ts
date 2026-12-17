import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type GeneratorConfig, type WidthMode } from '../types/config';
import { computeDimensions } from '../geometry/dimensions';
import { generateOpenSCAD } from '../geometry/openscadGenerator';

describe('computeDimensions', () => {
  it('computes exact Slotfinity fractional & whole Gridfinity outer widths', () => {
    const expected: Array<[WidthMode, number]> = [
      ['0.5U', 20.5],
      ['0.75U', 31.0],
      ['1U', 41.5],
      ['1.5U', 62.5],
      ['2U', 83.5],
      ['3U', 125.5],
    ];

    for (const [widthMode, expectedMm] of expected) {
      const cfg: GeneratorConfig = { ...DEFAULT_CONFIG, widthMode };
      const dims = computeDimensions(cfg);
      expect(dims.outerWidth).toBe(expectedMm);
    }
  });

  it('supports custom width in mm', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      widthMode: 'custom',
      customWidthMm: 55.0,
    };
    const dims = computeDimensions(cfg);
    expect(dims.outerWidth).toBe(55.0);
  });

  it('computes centered 14mm pitch slot positions', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      lengthMode: 'units',
      lengthUnits: 4, // 167.5mm outer, ~162.7mm inner, ~152.7mm usable
      slotPitch: 14,
      endCaps: 'both',
    };
    const dims = computeDimensions(cfg);
    expect(dims.slotCount).toBe(11);
    expect(dims.slotPositionsY.length).toBe(11);
    expect(dims.slotPositionsY[5]).toBe(0);
    expect(dims.slotPositionsY[6] - dims.slotPositionsY[5]).toBeCloseTo(14, 3);
  });

  it('warns and clamps magnet depth when floorThickness is too thin', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      baseMode: 'gridfinity-low-profile',
      enableMagnets: true,
      floorThickness: 1.6,
      magnetDepth: 2.2,
    };
    const dims = computeDimensions(cfg);
    expect(dims.effectiveMagnetDepth).toBeLessThanOrEqual(1.1);
    expect(dims.warnings.some((w) => w.includes('Floor height'))).toBe(true);
  });

  it('reports zero foot height in flat-bottom mode and supports bottom rounding', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      baseMode: 'flat-bottom',
      floorThickness: 6.0,
      bottomRounding: 1.5,
    };
    const dims = computeDimensions(cfg);
    expect(dims.footHeight).toBe(0);
    expect(dims.footCells.length).toBe(0);
    expect(dims.floorZ).toBe(6.0);
    expect(dims.slotBottomZ).toBe(4.8);
    expect(dims.effectiveBottomRounding).toBe(1.5);
    expect(dims.recessedFloorClearanceSaved).toBe(0);
  });

  it('keeps slotBottomZ at 4.75mm in square-bottom low-profile mode so slots never cut into feet', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      baseMode: 'gridfinity-low-profile',
      floorThickness: 1.6,
      innerBottomRadius: 0,
    };
    const dims = computeDimensions(cfg);
    expect(dims.floorZ).toBe(1.6);
    expect(dims.slotBottomZ).toBe(4.75);
  });

  it('auto-clamps innerBottomRadius to a full U-trough on 0.5U trays and preserves >= 0.8mm floor under grooves', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      widthMode: '0.5U',
      floorThickness: 1.6,
      innerBottomRadius: 15,
    };
    const dims = computeDimensions(cfg);
    expect(dims.effectiveInnerBottomRadius).toBeCloseTo(dims.innerWidth / 2 - 0.1, 2);
    expect(dims.troughBottomZ - dims.bottomSlotDepth).toBeGreaterThanOrEqual(0.8);
    expect(dims.dividerBottomRadius).toBeGreaterThan(0);
  });

  it('places floorZ above 4.75mm in gridfinity-standard mode', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      baseMode: 'gridfinity-standard',
      floorThickness: 2.0,
    };
    const dims = computeDimensions(cfg);
    expect(dims.floorZ).toBe(6.75);
    expect(dims.slotBottomZ).toBe(5.55);
    expect(dims.footCells.length).toBeGreaterThan(0);
  });

  it('clamps slot depth to preserve at least 1.0mm of outer wall', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      wallThickness: 2.0,
      slotDepth: 5.0,
    };
    const dims = computeDimensions(cfg);
    expect(dims.effectiveSlotDepth).toBe(1.0);
    expect(dims.warnings.some((w) => w.includes('≥1.0mm outer wall'))).toBe(true);
  });

  it('computes cavity bounds for all 4 endCaps modes (both, front, back, none)', () => {
    const both = computeDimensions({ ...DEFAULT_CONFIG, endCaps: 'both' });
    expect(both.hasFrontCap).toBe(true);
    expect(both.hasBackCap).toBe(true);
    expect(both.cavityLength).toBeCloseTo(both.innerLength, 2);

    const front = computeDimensions({ ...DEFAULT_CONFIG, endCaps: 'front' });
    expect(front.hasFrontCap).toBe(true);
    expect(front.hasBackCap).toBe(false);
    expect(front.cavityYEnd).toBeCloseTo(front.outerLength / 2, 2);

    const back = computeDimensions({ ...DEFAULT_CONFIG, endCaps: 'back' });
    expect(back.hasFrontCap).toBe(false);
    expect(back.hasBackCap).toBe(true);
    expect(back.cavityYStart).toBeCloseTo(-back.outerLength / 2, 2);

    const none = computeDimensions({ ...DEFAULT_CONFIG, endCaps: 'none' });
    expect(none.hasFrontCap).toBe(false);
    expect(none.hasBackCap).toBe(false);
    expect(none.cavityLength).toBeCloseTo(none.outerLength, 2);
  });
});

describe('generateOpenSCAD', () => {
  it('emits valid Customizer OpenSCAD source with configured labels and modules', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      widthMode: '0.75U',
      labels: ['M3', 'M4', 'M5'],
      enableInterlocks: true,
      endCaps: 'front',
    };
    const scad = generateOpenSCAD(cfg);
    expect(scad).toContain('outer_width = 31;');
    expect(scad).toContain('end_caps = "front";');
    expect(scad).toContain('has_front_cap = true;');
    expect(scad).toContain('has_back_cap = false;');
    expect(scad).toContain('inner_bottom_radius = 10;');
    expect(scad).toContain('module u_trough_2d(w, h, r)');
    expect(scad).toContain('bottom_rounding = 0;');
    expect(scad).toContain('labels = ["M3", "M4", "M5"];');
    expect(scad).toContain('enable_interlocks = true;');
    expect(scad).toContain('module slotbit_tray()');
    expect(scad).toContain('module slotbit_divider(label_text = "")');
    expect(scad).toContain('module slotbit_divider_plate(lbls = labels)');
  });
});
