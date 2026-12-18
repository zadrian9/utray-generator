import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type GeneratorConfig, type WidthMode } from '../types/config';
import {
  computeAutoFitFontSize,
  computeBedFit,
  computeDimensions,
  computeDividerPlateLayout,
  computeSplitSegments,
  computeVolumeEstimate,
  solveDrawerLayout,
  STACKING_LIP_HEIGHT,
} from '../geometry/dimensions';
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
    expect(scad).toContain('label_relief_mode = "embossed";');
  });

  it('computes full-width flush angled label face metrics and auto-fits font sizes', () => {
    const dims1U = computeDimensions({ ...DEFAULT_CONFIG, widthMode: '1U' });
    expect(dims1U.labelFaceWidth).toBe(dims1U.dividerWidth);
    expect(dims1U.labelBendZ).toBeLessThan(dims1U.dividerHeight);
    expect(dims1U.labelFaceSlantH).toBeGreaterThan(0);

    const fontShort1U = computeAutoFitFontSize('1.0', dims1U.labelFaceWidth, dims1U.labelFaceSlantH);
    expect(fontShort1U).toBe(4.2);

    const dimsHalfU = computeDimensions({ ...DEFAULT_CONFIG, widthMode: '0.5U' });
    const fontShortHalfU = computeAutoFitFontSize('1.0', dimsHalfU.labelFaceWidth, dimsHalfU.labelFaceSlantH);
    const fontFractionHalfU = computeAutoFitFontSize('11/64', dimsHalfU.labelFaceWidth, dimsHalfU.labelFaceSlantH);
    const fontLongHalfU = computeAutoFitFontSize('11/64 IN', dimsHalfU.labelFaceWidth, dimsHalfU.labelFaceSlantH);
    expect(fontFractionHalfU).toBeLessThanOrEqual(4.2);
    expect(fontLongHalfU).toBeLessThan(4.2);
    expect(fontLongHalfU).toBeLessThanOrEqual(fontShortHalfU);
    expect(fontLongHalfU).toBeGreaterThanOrEqual(1.6);
  });
});

describe('Phase 2: multi-lane, stacking lip, finger scoop, bed fit, split, drawer & volume', () => {
  it('computes symmetric X center offsets and exact inner width sum for uniform multi-lane blocks (1..6 lanes)', () => {
    for (const laneCount of [1, 2, 3, 4, 5, 6]) {
      const cfg: GeneratorConfig = {
        ...DEFAULT_CONFIG,
        widthMode: '3U', // 125.5mm
        laneCount,
        laneMode: 'uniform',
        laneDividerThickness: 2.0,
      };
      const dims = computeDimensions(cfg);
      expect(dims.laneCount).toBe(laneCount);
      expect(dims.lanes.length).toBe(laneCount);
      expect(dims.hasDistinctLaneWidths).toBe(false);

      // Symmetry around X = 0
      for (let i = 0; i < laneCount; i++) {
        expect(dims.lanes[i].centerX + dims.lanes[laneCount - 1 - i].centerX).toBeCloseTo(0, 2);
      }

      const sumInner = dims.lanes.reduce((acc, l) => acc + l.innerWidth, 0);
      const partitions = (laneCount - 1) * dims.effectiveLaneDividerThickness;
      expect(sumInner + partitions + 2 * dims.effectiveWallX).toBeCloseTo(dims.outerWidth, 1);
    }
  });

  it('scales custom lane widths proportionally, detects distinct lane widths, and groups divider plate centered at (0, 0)', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      widthMode: '2U', // 83.5mm
      laneCount: 2,
      laneMode: 'custom',
      customLaneWidthsMm: [25, 50],
      laneDividerThickness: 2.0,
      labels: ['1.0', '2.0', '3.0'],
      plateColumns: 3,
      plateSpacing: 4.0,
    };
    const dims = computeDimensions(cfg);
    expect(dims.lanes.length).toBe(2);
    expect(dims.lanes[1].innerWidth).toBeCloseTo(dims.lanes[0].innerWidth * 2, 1);
    expect(dims.hasDistinctLaneWidths).toBe(true);
    expect(dims.warnings.some((w) => w.includes('Custom lane widths scaled'))).toBe(true);

    const plate = computeDividerPlateLayout(cfg, dims);
    expect(plate.distinctLaneIndices).toEqual([0, 1]);
    expect(plate.items.length).toBe(6);

    const block0 = plate.items.filter((it) => it.laneIndex === 0);
    const block1 = plate.items.filter((it) => it.laneIndex === 1);
    expect(block0.every((it) => it.laneLabel === 'L1')).toBe(true);
    expect(block1.every((it) => it.laneLabel === 'L2')).toBe(true);
    // Block 1 sits below block 0 along -Y
    expect(block1[0].y).toBeLessThan(block0[0].y);

    // Overall bounding box is centered at (0, 0)
    const minX = Math.min(...plate.items.map((it) => it.x - it.dividerWidth / 2));
    const maxX = Math.max(...plate.items.map((it) => it.x + it.dividerWidth / 2));
    const minY = Math.min(...plate.items.map((it) => it.y - dims.dividerHeight / 2));
    const maxY = Math.max(...plate.items.map((it) => it.y + dims.dividerHeight / 2));
    expect((minX + maxX) / 2).toBeCloseTo(0, 2);
    expect((minY + maxY) / 2).toBeCloseTo(0, 2);
    expect(maxX - minX).toBeCloseTo(plate.widthMm, 2);
    expect(maxY - minY).toBeCloseTo(plate.depthMm, 2);
  });

  it('clamps excessive laneCount on narrow trays and guards internal partition slot depth', () => {
    const narrow = computeDimensions({
      ...DEFAULT_CONFIG,
      widthMode: '0.5U', // 20.5mm
      laneCount: 6,
      laneDividerThickness: 2.0,
    });
    expect(narrow.laneCount).toBeLessThan(6);
    expect(narrow.warnings.some((w) => w.includes('parallel lane(s)'))).toBe(true);

    const thinPartition = computeDimensions({
      ...DEFAULT_CONFIG,
      widthMode: '2U',
      laneCount: 2,
      laneDividerThickness: 1.6, // max safe slot = (1.6 - 0.6)/2 = 0.5mm
      wallThickness: 2.4,
      slotDepth: 1.2,
    });
    expect(thinPartition.effectiveSlotDepth).toBeCloseTo(0.5, 2);
    expect(thinPartition.lanes[0].effectiveSlotDepth).toBeCloseTo(0.5, 2);
    expect(thinPartition.slotBottomZ).toBeCloseTo(
      thinPartition.troughBottomZ - thinPartition.bottomSlotDepth,
      3,
    );
    expect(thinPartition.warnings.some((w) => w.includes('≥0.6mm partition wall'))).toBe(true);
  });

  it('computes stacking lip height math and open-end / flat-bottom warnings', () => {
    const closedGf = computeDimensions({
      ...DEFAULT_CONFIG,
      baseMode: 'gridfinity-standard',
      wallHeight: 22,
      endCaps: 'both',
      enableStackingLip: true,
    });
    expect(closedGf.stackingLipEnabled).toBe(true);
    expect(closedGf.stackingLipHeight).toBeCloseTo(STACKING_LIP_HEIGHT, 3);
    expect(closedGf.totalHeight).toBeCloseTo(22 + 4.4, 3);
    expect(closedGf.outerHeight).toBe(22);
    expect(closedGf.hasFrontLip).toBe(true);
    expect(closedGf.hasBackLip).toBe(true);
    expect(closedGf.hasSideLips).toBe(true);

    const frontOnly = computeDimensions({
      ...DEFAULT_CONFIG,
      baseMode: 'gridfinity-standard',
      endCaps: 'front',
      enableStackingLip: true,
    });
    expect(frontOnly.hasFrontLip).toBe(true);
    expect(frontOnly.hasBackLip).toBe(false);
    expect(frontOnly.warnings.some((w) => w.includes('Stacking lip omitted on open ends'))).toBe(true);

    const flat = computeDimensions({
      ...DEFAULT_CONFIG,
      baseMode: 'flat-bottom',
      endCaps: 'both',
      enableStackingLip: true,
    });
    expect(flat.stackingLipEnabled).toBe(false);
    expect(flat.stackingLipHeight).toBe(0);
    expect(flat.totalHeight).toBe(flat.outerHeight);
    expect(flat.warnings.some((w) => w.includes('only available in Gridfinity Standard'))).toBe(true);
  });

  it('clamps finger scoop radius, guards open-end / shallow trays, and avoids Y-interlock collision', () => {
    const openTray = computeDimensions({
      ...DEFAULT_CONFIG,
      endCaps: 'none',
      enableFingerScoop: true,
    });
    expect(openTray.fingerScoopEnabled).toBe(false);
    expect(openTray.scoopRadius).toBe(0);
    expect(openTray.warnings.some((w) => w.includes('at least one closed end wall'))).toBe(true);

    const shallowTray = computeDimensions({
      ...DEFAULT_CONFIG,
      baseMode: 'gridfinity-standard',
      wallHeight: 10,
      floorThickness: 2.0, // floorZ = 6.75 -> maxScoopDepth = 1.75 < 3.0
      endCaps: 'both',
      enableFingerScoop: true,
    });
    expect(shallowTray.fingerScoopEnabled).toBe(false);
    expect(shallowTray.warnings.some((w) => w.includes('too shallow'))).toBe(true);

    const scoopedWithY = computeDimensions({
      ...DEFAULT_CONFIG,
      widthMode: '1U',
      wallHeight: 24,
      endCaps: 'both',
      enableFingerScoop: true,
      scoopRadius: 20, // clamped to innerWidth * 0.42
      enableInterlocks: true,
      interlockSides: 'both',
    });
    expect(scoopedWithY.fingerScoopEnabled).toBe(true);
    expect(scoopedWithY.scoopRadius).toBeLessThanOrEqual(scoopedWithY.innerWidth * 0.42 + 0.01);
    expect(scoopedWithY.hasXInterlock).toBe(true);
    expect(scoopedWithY.hasYFrontInterlock).toBe(false);
    expect(scoopedWithY.hasYBackInterlock).toBe(false);
    expect(scoopedWithY.warnings.some((w) => w.includes('Y-axis dovetail interlocks suppressed'))).toBe(true);
  });

  it('detects printer build-plate fit (direct, rotated 90°, overflow) without mutating dims.warnings', () => {
    // 1U x 5U = 41.5 x 209.5mm -> fits Bambu X1 (256x256), overflows A1 Mini (180x180)
    const overflowCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'tray',
      widthMode: '1U',
      lengthUnits: 5,
      printerBedPreset: 'bambu-a1-mini',
    };
    const dims = computeDimensions(overflowCfg);
    const warnCountBefore = dims.warnings.length;
    const fit = computeBedFit(overflowCfg, dims);
    expect(dims.warnings.length).toBe(warnCountBefore);
    expect(fit.enabled).toBe(true);
    expect(fit.overflowsBed).toBe(true);
    expect(fit.fitsRotated).toBe(false);
    expect(fit.needsSplit).toBe(true);
    expect(dims.warnings.some((w) => w.includes('Split for Build Plate'))).toBe(true);

    // 5U-long x 1U-wide -> 41.5 x 209.5mm on custom 220 x 180mm bed -> fits rotated 90°
    const rotCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'tray',
      widthMode: '1U',
      lengthUnits: 5,
      printerBedPreset: 'custom',
      bedWidthMm: 220,
      bedDepthMm: 180,
    };
    const rotDims = computeDimensions(rotCfg);
    const rotFit = computeBedFit(rotCfg, rotDims);
    expect(rotFit.overflowsBed).toBe(true);
    expect(rotFit.fitsRotated).toBe(true);
    expect(rotFit.needsSplit).toBe(false);
    expect(rotDims.warnings.some((w) => w.includes('rotate 90°'))).toBe(true);

    // Divider plate overflow on A1 Mini (180x180) with 2U x 12 labels
    const plateCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'divider-plate',
      widthMode: '2U',
      plateColumns: 3,
      labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
      printerBedPreset: 'bambu-a1-mini',
    };
    const plateDims = computeDimensions(plateCfg);
    const plateFit = computeBedFit(plateCfg, plateDims);
    expect(plateFit.overflowsBed).toBe(true);
  });

  it('splits overflowing trays into mating Front + None + Back segments that preserve lengthUnits and fit the bed', () => {
    const longCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      widthMode: '1U',
      lengthMode: 'units',
      lengthUnits: 9, // 377.5mm
      endCaps: 'both',
      printerBedPreset: 'bambu-a1-mini',
    };
    const segs = computeSplitSegments(longCfg, 180, 180);
    expect(segs.length).toBe(3); // 4U + 4U + 1U
    expect(segs[0].role).toBe('front');
    expect(segs[0].endCaps).toBe('front');
    expect(segs[1].role).toBe('middle');
    expect(segs[1].endCaps).toBe('none');
    expect(segs[2].role).toBe('back');
    expect(segs[2].endCaps).toBe('back');
    expect(segs.reduce((acc, s) => acc + (s.lengthUnits ?? 0), 0)).toBe(9);
    expect(segs.every((s) => s.fitsBed)).toBe(true);

    // Multi-lane X × Y split on narrow bed (100x180)
    const wideMultiLane: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      widthMode: '3U', // 125.5mm
      laneCount: 3,
      lengthMode: 'units',
      lengthUnits: 6, // 251.5mm
      endCaps: 'both',
    };
    const xySegs = computeSplitSegments(wideMultiLane, 100, 180);
    expect(xySegs.length).toBe(4); // 2 X slices × 2 Y slices
    expect(xySegs.every((s) => s.fitsBed)).toBe(true);
    expect(xySegs.every((s) => s.laneSlice !== undefined)).toBe(true);
  });

  it('solves drawer layout tiling with cols×rows, remaining filler width, mixed widths, and shallow depth guard', () => {
    const plan = solveDrawerLayout({
      drawerWidthMm: 360, // 8 cols (336mm) + 24mm remainder
      drawerDepthMm: 450, // 10 rows (420mm) + 30mm remainder
      gridClearance: 0.5,
      preferredWidths: ['2U', '1U'],
      maxBedWidthMm: 180,
      maxBedDepthMm: 180,
    });
    expect(plan.cols).toBe(8);
    expect(plan.rows).toBe(10);
    expect(plan.usedWidthUnits).toBe(8);
    expect(plan.remainingWidthMm).toBeCloseTo(24, 1);
    expect(plan.remainingDepthMm).toBeCloseTo(30, 1);
    expect(plan.suggestedFillerWidthMm).toBeCloseTo(23.5, 1);

    const gfCols = plan.columns.filter((c) => !c.isFiller);
    const fillerCol = plan.columns.find((c) => c.isFiller);
    expect(gfCols.map((c) => c.widthMode)).toEqual(['2U', '1U', '2U', '1U', '2U']);
    expect(fillerCol).toBeDefined();
    expect(fillerCol!.segments[0].config.baseMode).toBe('flat-bottom');
    // 10U split for 180mm bed -> 4U Front + 4U None + 2U Back
    expect(gfCols[0].segments.map((s) => s.endCaps)).toEqual(['front', 'none', 'back']);
    expect(gfCols[0].segments.every((s) => s.fitsBed)).toBe(true);

    // Sub-0.5U remainder after 0.75U tiling (1 col = 42mm, 0.75U used -> 0.25U left)
    const subHalfPlan = solveDrawerLayout({
      drawerWidthMm: 50, // cols = 1
      drawerDepthMm: 100, // rows = 2
      gridClearance: 0.5,
      preferredWidths: ['0.75U'],
    });
    expect(subHalfPlan.usedWidthUnits).toBeCloseTo(0.75, 2);
    expect(subHalfPlan.remainingWidthMm).toBeCloseTo(50 - 0.75 * 42, 2);
    expect(subHalfPlan.suggestedFillerWidthMm).toBeCloseTo(18.0, 1);

    // Shallow drawer (rows === 0, >= 25 + clearance)
    const shallowPlan = solveDrawerLayout({
      drawerWidthMm: 100,
      drawerDepthMm: 36,
      gridClearance: 0.5,
      preferredWidths: ['1U'],
    });
    expect(shallowPlan.rows).toBe(0);
    expect(shallowPlan.columns.length).toBeGreaterThan(0);
    expect(shallowPlan.columns[0].segments[0].config.lengthMode).toBe('custom');
    expect(shallowPlan.columns[0].segments[0].config.customLengthMm).toBeCloseTo(35.5, 1);
    expect(shallowPlan.note).toContain('Drawer depth <42mm');
  });

  it('estimates positive solid volume and filament mass across infill, stacking lip, and multi-lane modes', () => {
    const baseCfg: GeneratorConfig = { ...DEFAULT_CONFIG, partMode: 'tray', infillPercent: 15 };
    const baseVol = computeVolumeEstimate(baseCfg);
    expect(baseVol.volumeCm3).toBeGreaterThan(0);
    expect(baseVol.massGrams).toBeGreaterThan(0);
    expect(baseVol.dividersVolumeCm3).toBe(0);

    const solidVol = computeVolumeEstimate({ ...baseCfg, infillPercent: 100 });
    expect(solidVol.massGrams).toBeGreaterThan(baseVol.massGrams);

    const lipVol = computeVolumeEstimate({
      ...baseCfg,
      endCaps: 'both',
      enableStackingLip: true,
    });
    const closedNoLipVol = computeVolumeEstimate({
      ...baseCfg,
      endCaps: 'both',
      enableStackingLip: false,
    });
    expect(lipVol.trayVolumeCm3).toBeGreaterThan(closedNoLipVol.trayVolumeCm3);

    const twoLaneVol = computeVolumeEstimate({
      ...baseCfg,
      widthMode: '2U',
      laneCount: 2,
    });
    const oneLaneVol = computeVolumeEstimate({
      ...baseCfg,
      widthMode: '2U',
      laneCount: 1,
    });
    expect(twoLaneVol.trayVolumeCm3).toBeGreaterThan(oneLaneVol.trayVolumeCm3);
  });
});
