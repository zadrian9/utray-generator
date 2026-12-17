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

  it('warns and clamps magnet depth when magnetDepth exceeds available floor height', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      baseMode: 'gridfinity-standard',
      enableMagnets: true,
      floorThickness: 2.0, // floorZ = 6.75mm
      magnetDepth: 8.0,
    };
    const dims = computeDimensions(cfg);
    expect(dims.effectiveMagnetDepth).toBeCloseTo(6.25, 2);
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

  it('enforces a minimum 2.0mm floor thickness in both Gridfinity Standard and Flat Bottom modes', () => {
    const gf = computeDimensions({
      ...DEFAULT_CONFIG,
      baseMode: 'gridfinity-standard',
      floorThickness: 1.0,
    });
    expect(gf.floorZ).toBe(6.75); // 4.75 + 2.0

    const flat = computeDimensions({
      ...DEFAULT_CONFIG,
      baseMode: 'flat-bottom',
      floorThickness: 0.8,
    });
    expect(flat.floorZ).toBe(2.0);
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

  it('shrinks innerWidth to accommodate dovetail sockets while keeping outerWidth within Gridfinity unit size', () => {
    const plain = computeDimensions({ ...DEFAULT_CONFIG, enableInterlocks: false });
    const locked = computeDimensions({
      ...DEFAULT_CONFIG,
      enableInterlocks: true,
      interlockSides: 'x',
    });
    expect(locked.outerWidth).toBe(plain.outerWidth);
    expect(locked.innerWidth).toBeCloseTo(plain.innerWidth - 6.0, 2);
    expect(locked.effectiveWallX).toBeCloseTo(DEFAULT_CONFIG.wallThickness + 3.0, 2);
  });

  it('omits Y-axis dovetails on open ends and emits a warning', () => {
    const dims = computeDimensions({
      ...DEFAULT_CONFIG,
      endCaps: 'none',
      enableInterlocks: true,
      interlockSides: 'both',
    });
    expect(dims.hasXInterlock).toBe(true);
    expect(dims.hasYFrontInterlock).toBe(false);
    expect(dims.hasYBackInterlock).toBe(false);
    expect(dims.warnings.some((w) => w.includes('Y-axis dovetail'))).toBe(true);
  });

  it('clamps oversized magnet diameter on 1U feet and warns', () => {
    const dims = computeDimensions({
      ...DEFAULT_CONFIG,
      widthMode: '1U',
      enableMagnets: true,
      magnetHoleShape: 'star',
      magnetDiameter: 12.0,
    });
    expect(dims.effectiveMagnetDiameter).toBeLessThan(12.0);
    expect(dims.warnings.some((w) => w.includes('Magnet diameter clamped'))).toBe(true);
  });

  it('suppresses dovetails and warns when tray height above base is < 4mm', () => {
    const dims = computeDimensions({
      ...DEFAULT_CONFIG,
      baseMode: 'gridfinity-standard',
      wallHeight: 10,
      floorThickness: 4.0,
      enableInterlocks: true,
    });
    expect(dims.dovetailEnabled).toBe(false);
    expect(dims.warnings.some((w) => w.includes('too low for dovetail'))).toBe(true);
    expect(dims.warnings.some((w) => w.includes('very shallow'))).toBe(true);
  });
});

describe('generateOpenSCAD', () => {
  it('emits valid Customizer OpenSCAD source with configured labels and modules', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      widthMode: '0.75U',
      labels: ['M3', 'M4', 'M5'],
      enableInterlocks: true,
      enableMagnets: true,
      magnetHoleShape: 'star',
      magnetDiameter: 6.5,
      magnetDepth: 2.5,
      endCaps: 'front',
    };
    const scad = generateOpenSCAD(cfg);
    expect(scad).toContain('outer_width = 31;');
    expect(scad).toContain('end_caps = "front";');
    expect(scad).toContain('has_front_cap = (end_caps == "both" || end_caps == "front");');
    expect(scad).toContain('slot_positions_y = (slot_count > 0)');
    expect(scad).toContain('rotate([-90, 0, 0])');
    expect(scad).toContain('magnet_hole_shape = "star";');
    expect(scad).toContain('module star_magnet_hole(d, h, points = 6)');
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
