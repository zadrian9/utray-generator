import { describe, expect, it } from 'vitest';
import opencascade from 'replicad-opencascadejs';
import { exportSTEP, setOC } from 'replicad';
import { DEFAULT_CONFIG, type GeneratorConfig } from '../types/config';
import {
  computeBedFit,
  computeDimensions,
  computeDividerPlateLayout,
  computeSplitSegments,
  computeVolumeEstimate,
  DOVETAIL_DEPTH,
  solveDrawerLayout,
} from '../geometry/dimensions';
import * as THREE from 'three';
import { generateOpenSCAD } from '../geometry/openscadGenerator';
import { buildStackingLipMeshes } from '../geometry/previewBuilder';
import {
  buildBrepParts,
  buildSingleCompoundForStl,
  type NamedBrepShape,
} from '../geometry/replicadBuilder';
import { export3MFToArrayBuffer } from '../geometry/threemfExporter';

let ocInitPromise: Promise<void> | null = null;
function ensureOc(): Promise<void> {
  if (!ocInitPromise) {
    ocInitPromise = (async () => {
      const initFn = opencascade as unknown as () => Promise<unknown>;
      const OC = await initFn();
      setOC(OC as Parameters<typeof setOC>[0]);
    })();
  }
  return ocInitPromise;
}

async function exportAllBrepFormats(parts: NamedBrepShape[]) {
  const stepBlob = exportSTEP(parts);
  const stepBuf = await stepBlob.arrayBuffer();
  const stepText = new TextDecoder().decode(new Uint8Array(stepBuf).subarray(0, 256));

  // Mesh for 3MF BEFORE buildSingleCompoundForStl, because replicad's makeCompound()
  // calls .delete() on each input shape when parts.length > 1.
  const meshParts = parts.map((p) => {
    const meshed = p.shape.mesh({ tolerance: 0.1, angularTolerance: 0.2 });
    return {
      name: p.name,
      role: p.role,
      vertices: meshed.vertices,
      triangles: meshed.triangles,
    };
  });
  const threeMfBuf = export3MFToArrayBuffer(meshParts);

  let compoundToDelete: { delete?: () => void } | null = null;
  let stlBuf: ArrayBuffer;
  try {
    const compound = buildSingleCompoundForStl(parts);
    if (parts.length !== 1) {
      compoundToDelete = compound;
    }
    const stlBlob = compound.blobSTL({
      tolerance: 0.1,
      angularTolerance: 0.2,
      binary: true,
    });
    stlBuf = await stlBlob.arrayBuffer();
  } finally {
    try {
      compoundToDelete?.delete?.();
    } catch {
      // ignore cleanup error
    }
  }

  return { stepBuf, stepText, stlBuf, threeMfBuf };
}

function safeDeleteParts(parts: NamedBrepShape[]) {
  for (const p of parts) {
    try {
      p.shape.delete();
    } catch {
      // ignore already-deleted shapes (e.g., consumed by makeCompound)
    }
  }
}

function assertValidBinaryStl(buf: ArrayBuffer) {
  expect(buf.byteLength).toBeGreaterThan(84);
  const view = new DataView(buf);
  const triCount = view.getUint32(80, true);
  expect(triCount).toBeGreaterThan(50);
  expect(buf.byteLength).toBe(84 + triCount * 50);
}

function stripStringsAndComments(src: string): string {
  return src
    .replace(/\/\/[^\n]*/g, '')
    .replace(/"(?:\\.|[^"\\])*"/g, '""');
}

function assertBalancedOpenScadSyntax(src: string) {
  const cleaned = stripStringsAndComments(src);
  const stack: string[] = [];
  const pairs: Record<string, string> = {
    ')': '(',
    ']': '[',
    '}': '{',
  };
  for (const ch of cleaned) {
    if (ch === '(' || ch === '[' || ch === '{') {
      stack.push(ch);
    } else if (ch === ')' || ch === ']' || ch === '}') {
      expect(stack.pop()).toBe(pairs[ch]);
    }
  }
  expect(stack).toEqual([]);
}

describe('Phase 2 Gate 2 Empirical B-Rep & OpenSCAD Export Probes', () => {
  it('exports valid STEP, STL, 3MF & OpenSCAD for 3-lane custom tray with stacking lip, both caps & finger scoop', async () => {
    await ensureOc();
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'tray',
      widthMode: '3U',
      lengthMode: 'units',
      lengthUnits: 2,
      wallHeight: 24,
      baseMode: 'gridfinity-standard',
      laneCount: 3,
      laneMode: 'custom',
      customLaneWidthsMm: [25, 45, 35],
      laneDividerThickness: 2.0,
      enableStackingLip: true,
      endCaps: 'both',
      enableFingerScoop: true,
      scoopRadius: 12,
    };

    const dims = computeDimensions(cfg);
    expect(dims.laneCount).toBe(3);
    expect(dims.stackingLipEnabled).toBe(true);
    expect(dims.fingerScoopEnabled).toBe(true);

    const parts = buildBrepParts(cfg);
    try {
      expect(parts).toHaveLength(1);
      const bb = parts[0].shape.boundingBox.bounds;
      expect(bb[0][0]).toBeCloseTo(-dims.outerWidth / 2, 1);
      expect(bb[1][0]).toBeCloseTo(dims.outerWidth / 2, 1);
      expect(bb[0][1]).toBeCloseTo(-dims.outerLength / 2, 1);
      expect(bb[1][1]).toBeCloseTo(dims.outerLength / 2, 1);
      expect(bb[0][2]).toBeCloseTo(0, 2);
      expect(bb[1][2]).toBeCloseTo(dims.totalHeight, 2);

      const { stepBuf, stepText, stlBuf, threeMfBuf } = await exportAllBrepFormats(parts);
      expect(stepBuf.byteLength).toBeGreaterThan(1000);
      expect(stepText).toContain('ISO-10303-21;');
      assertValidBinaryStl(stlBuf);
      expect(threeMfBuf.byteLength).toBeGreaterThan(1000);
      const threeMfText = new TextDecoder().decode(new Uint8Array(threeMfBuf));
      expect(threeMfText).toContain('<basematerials id="1">');
      expect(threeMfText).toContain('name="UTray_Tray_3U"');
    } finally {
      safeDeleteParts(parts);
    }

    const scad = generateOpenSCAD(cfg);
    assertBalancedOpenScadSyntax(scad);
    expect(scad).toContain('lane_count = 3;');
    expect(scad).toContain('lane_mode = "custom";');
    expect(scad).toContain('enable_stacking_lip = true;');
    expect(scad).toContain('enable_finger_scoop = true;');
    expect(scad).toContain('end_caps = "both";');
    for (const lane of dims.lanes) {
      expect(scad).toContain(lane.centerX.toFixed(3));
      expect(scad).toContain(lane.innerWidth.toFixed(3));
    }
  }, 45000);

  it('cuts -X female dovetail socket cleanly through stacking lip on 2-lane front-capped interlocked tray across STEP/STL/3MF/OpenSCAD', async () => {
    await ensureOc();
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'tray',
      widthMode: '2U',
      lengthMode: 'units',
      lengthUnits: 2,
      wallHeight: 22,
      baseMode: 'gridfinity-standard',
      laneCount: 2,
      laneMode: 'uniform',
      enableStackingLip: true,
      endCaps: 'front',
      enableInterlocks: true,
      interlockSides: 'both',
      interlockTolerance: 0.2,
    };

    const dims = computeDimensions(cfg);
    expect(dims.hasXInterlock).toBe(true);
    expect(dims.hasFrontLip).toBe(true);
    expect(dims.hasBackLip).toBe(false);

    const parts = buildBrepParts(cfg);
    try {
      expect(parts).toHaveLength(1);
      const bb = parts[0].shape.boundingBox.bounds;
      expect(bb[0][0]).toBeCloseTo(-dims.outerWidth / 2, 1);
      expect(bb[1][0]).toBeCloseTo(dims.outerWidth / 2 + DOVETAIL_DEPTH, 1);
      expect(bb[0][2]).toBeCloseTo(0, 2);
      expect(bb[1][2]).toBeCloseTo(dims.totalHeight, 2);

      const { stepBuf, stepText, stlBuf, threeMfBuf } = await exportAllBrepFormats(parts);
      expect(stepBuf.byteLength).toBeGreaterThan(1000);
      expect(stepText).toContain('ISO-10303-21;');
      assertValidBinaryStl(stlBuf);
      expect(threeMfBuf.byteLength).toBeGreaterThan(1000);
      const threeMfText = new TextDecoder().decode(new Uint8Array(threeMfBuf));
      expect(threeMfText).toContain('<basematerials id="1">');
    } finally {
      safeDeleteParts(parts);
    }

    const scad = generateOpenSCAD(cfg);
    assertBalancedOpenScadSyntax(scad);
    expect(scad).toContain('lane_count = 2;');
    expect(scad).toContain('enable_stacking_lip = true;');
    expect(scad).toContain('end_caps = "front";');
    expect(scad).toContain('enable_interlocks = true;');
    expect(scad).toContain('socket_h = max(4, total_height - socket_z + 1.0);');
  }, 45000);

  it('builds (0,0)-centered distinct-width divider-plate matching computeDividerPlateLayout with multi-body 3MF basematerials & OpenSCAD parity', async () => {
    await ensureOc();
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'divider-plate',
      widthMode: '2U',
      laneCount: 3,
      laneMode: 'custom',
      customLaneWidthsMm: [16, 30, 22],
      labels: ['2.0', '3.5', '5.0'],
      plateColumns: 2,
      plateSpacing: 4.0,
      dividerStyle: 'stepped-label',
      labelReliefMode: 'flush-inlay',
    };

    const dims = computeDimensions(cfg);
    const layout = computeDividerPlateLayout(cfg, dims);
    expect(layout.distinctLaneIndices).toEqual([0, 1, 2]);
    expect(layout.items).toHaveLength(9);

    const parts = buildBrepParts(cfg);
    try {
      const dividerParts = parts.filter((p) => p.role === 'divider');
      expect(dividerParts).toHaveLength(9);

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let minZ = Infinity;
      for (const p of dividerParts) {
        const bb = p.shape.boundingBox.bounds;
        minX = Math.min(minX, bb[0][0]);
        maxX = Math.max(maxX, bb[1][0]);
        minY = Math.min(minY, bb[0][1]);
        maxY = Math.max(maxY, bb[1][1]);
        minZ = Math.min(minZ, bb[0][2]);
      }

      expect((minX + maxX) / 2).toBeCloseTo(0, 1);
      expect((minY + maxY) / 2).toBeCloseTo(0, 1);
      expect(maxX - minX).toBeCloseTo(layout.widthMm, 1);
      expect(maxY - minY).toBeCloseTo(layout.depthMm, 1);
      expect(minZ).toBeCloseTo(0, 2);

      const { stepBuf, stepText, stlBuf, threeMfBuf } = await exportAllBrepFormats(parts);
      expect(stepBuf.byteLength).toBeGreaterThan(1000);
      expect(stepText).toContain('ISO-10303-21;');
      assertValidBinaryStl(stlBuf);

      const threeMfText = new TextDecoder().decode(new Uint8Array(threeMfBuf));
      expect(threeMfText).toContain('<basematerials id="1">');
      expect(threeMfText).toContain('<base name="Tray" displaycolor="#3B82F6FF"/>');
      expect(threeMfText).toContain('<base name="Dividers" displaycolor="#EAB308FF"/>');
      expect(threeMfText).toContain('<base name="Labels" displaycolor="#F8FAFCFF"/>');
      expect(threeMfText).toContain('pindex="1"'); // divider material
      expect(threeMfText).toContain('name="Divider_L1_2.0"');
      expect(threeMfText).toContain('name="Divider_L2_3.5"');
      expect(threeMfText).toContain('name="Divider_L3_5.0"');
      expect(threeMfText).toContain('<item objectid="10"/>'); // 9 divider bodies -> objectid 2..10
    } finally {
      safeDeleteParts(parts);
    }

    const scad = generateOpenSCAD(cfg);
    assertBalancedOpenScadSyntax(scad);
    expect(scad).toContain('part_mode = "divider-plate";');
    for (const item of layout.items) {
      expect(scad).toContain(
        `[${item.x.toFixed(3)}, ${item.y.toFixed(3)}, "${item.label}", ${item.dividerWidth.toFixed(3)}, ${item.dividerBottomRadius.toFixed(3)}]`,
      );
    }
  }, 45000);
});

describe('Phase 2 Gate 2 Boundary & Edge-Case Probes', () => {
  it('clamps laneCount symmetrically inside outer walls on extreme narrow 0.5U (20.5mm) tray with no out-of-bounds X offsets', () => {
    for (const enableInterlocks of [false, true]) {
      const cfg: GeneratorConfig = {
        ...DEFAULT_CONFIG,
        widthMode: '0.5U',
        laneCount: 6,
        laneDividerThickness: 2.0,
        enableInterlocks,
        interlockSides: 'x',
      };
      const dims = computeDimensions(cfg);
      expect(dims.outerWidth).toBe(20.5);
      expect(dims.laneCount).toBeLessThan(6);
      expect(dims.laneCount).toBeGreaterThanOrEqual(1);

      const leftLimit = -dims.outerWidth / 2 + dims.effectiveWallX;
      const rightLimit = dims.outerWidth / 2 - dims.effectiveWallX;
      for (let i = 0; i < dims.lanes.length; i++) {
        const lane = dims.lanes[i];
        const mirror = dims.lanes[dims.lanes.length - 1 - i];
        expect(lane.innerWidth).toBeGreaterThanOrEqual(4.0 - 1e-6);
        expect(lane.centerX - lane.innerWidth / 2).toBeGreaterThanOrEqual(leftLimit - 0.01);
        expect(lane.centerX + lane.innerWidth / 2).toBeLessThanOrEqual(rightLimit + 0.01);
        expect(lane.centerX + mirror.centerX).toBeCloseTo(0, 2);
      }

      const sumLaneW = dims.lanes.reduce((acc, l) => acc + l.innerWidth, 0);
      const partitions = (dims.lanes.length - 1) * dims.effectiveLaneDividerThickness;
      expect(sumLaneW + partitions + 2 * dims.effectiveWallX).toBeCloseTo(dims.outerWidth, 1);
    }
  });

  it('safely suppresses finger scoop on shallow flat-bottom tray (wallHeight=10, floor=6) without breaching floor', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      baseMode: 'flat-bottom',
      wallHeight: 10,
      floorThickness: 6,
      endCaps: 'both',
      enableFingerScoop: true,
      scoopRadius: 12,
    };
    const dims = computeDimensions(cfg);
    expect(dims.fingerScoopEnabled).toBe(false);
    expect(dims.scoopRadius).toBe(0);
    expect(dims.lanes.every((l) => l.scoopRadius === 0)).toBe(true);
    expect(dims.warnings.some((w) => w.includes('too shallow'))).toBe(true);

    const scad = generateOpenSCAD(cfg);
    assertBalancedOpenScadSyntax(scad);
    expect(scad).toContain('enable_finger_scoop = false;');
    expect(scad).toContain('scoop_radius = 0;');

    const noScoopVol = computeVolumeEstimate({ ...cfg, enableFingerScoop: false });
    const suppressedVol = computeVolumeEstimate(cfg);
    expect(suppressedVol.trayVolumeCm3).toBe(noScoopVol.trayVolumeCm3);
  });

  it('handles combined X + Y computeSplitSegments on wide/long multi-lane trays against bambu-a1-mini (180x180mm)', () => {
    // 4U (167.5mm) x 6U (251.5mm) with 4 lanes: fits X directly (<= 180mm), splits Y (4U + 2U)
    const tray4x6: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'tray',
      widthMode: 'custom',
      customWidthMm: 167.5,
      lengthMode: 'units',
      lengthUnits: 6,
      laneCount: 4,
      endCaps: 'both',
      printerBedPreset: 'bambu-a1-mini',
    };
    const segs4x6 = computeSplitSegments(tray4x6, 180, 180);
    expect(segs4x6).toHaveLength(2);
    expect(segs4x6.every((s) => s.fitsBed)).toBe(true);
    expect(segs4x6.reduce((acc, s) => acc + (s.lengthUnits ?? 0), 0)).toBe(6);

    // 5U (209.5mm) x 6U (251.5mm) with 4 lanes: overflows BOTH X and Y -> combined X x Y split
    const tray5x6: GeneratorConfig = {
      ...tray4x6,
      customWidthMm: 209.5,
    };
    const segs5x6 = computeSplitSegments(tray5x6, 180, 180);
    expect(segs5x6.length).toBeGreaterThanOrEqual(4);
    expect(segs5x6.every((s) => s.fitsBed)).toBe(true);
    expect(segs5x6.every((s) => s.laneSlice !== undefined)).toBe(true);

    // Verify all 4 lanes [0..3] are covered without gaps or overlaps
    const uniqueSlices = Array.from(
      new Set(segs5x6.map((s) => `${s.laneSlice!.startLane}-${s.laneSlice!.endLane}`)),
    );
    expect(uniqueSlices).toEqual(['0-2', '3-3']);
    for (const sliceKey of uniqueSlices) {
      const colSegs = segs5x6.filter(
        (s) => `${s.laneSlice!.startLane}-${s.laneSlice!.endLane}` === sliceKey,
      );
      expect(colSegs.reduce((acc, s) => acc + (s.lengthUnits ?? 0), 0)).toBe(6);
      expect(colSegs[0].endCaps).toBe('front');
      expect(colSegs[colSegs.length - 1].endCaps).toBe('back');
    }
  });

  it('PROBES interlock overshoot edge case in computeSplitSegments when outerWidth is within DOVETAIL_DEPTH of bed limit', () => {
    // 179mm tray + 2.2mm male +X dovetail = 181.2mm > 180mm bambu-a1-mini bed
    const nearEdgeInterlockCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'tray',
      widthMode: 'custom',
      customWidthMm: 179.0,
      lengthMode: 'units',
      lengthUnits: 6,
      laneCount: 4,
      endCaps: 'both',
      enableInterlocks: true,
      interlockSides: 'both',
      printerBedPreset: 'bambu-a1-mini',
    };
    const fit = computeBedFit(
      nearEdgeInterlockCfg,
      computeDimensions(nearEdgeInterlockCfg),
    );
    expect(fit.needsSplit).toBe(true);
    const segs = computeSplitSegments(nearEdgeInterlockCfg, 180, 180);
    expect(segs.every((s) => s.fitsBed)).toBe(true);
  });

  it('handles solveDrawerLayout boundary inputs (30x30 too small, 38mm shallow custom fallback, 0.75U remainder + filler)', () => {
    const tiny = solveDrawerLayout({
      drawerWidthMm: 30,
      drawerDepthMm: 30,
      gridClearance: 0.5,
      preferredWidths: ['1U'],
    });
    expect(tiny.cols).toBe(0);
    expect(tiny.rows).toBe(0);
    expect(tiny.columns).toHaveLength(0);
    expect(tiny.suggestedFillerWidthMm).toBeNull();
    expect(tiny.note).toContain('too small');

    const shallowMin = solveDrawerLayout({
      drawerWidthMm: 100,
      drawerDepthMm: 30,
      gridClearance: 0.5,
      preferredWidths: ['1U'],
      maxBedWidthMm: 180,
      maxBedDepthMm: 180,
    });
    expect(shallowMin.cols).toBe(2);
    expect(shallowMin.rows).toBe(0);
    expect(shallowMin.columns.length).toBeGreaterThan(0);
    expect(shallowMin.columns[0].segments[0].config.customLengthMm).toBeCloseTo(29.5, 1);
    expect(shallowMin.note).toContain('Drawer depth <42mm');

    const shallow38 = solveDrawerLayout({
      drawerWidthMm: 100,
      drawerDepthMm: 38,
      gridClearance: 0.5,
      preferredWidths: ['1U'],
      maxBedWidthMm: 180,
      maxBedDepthMm: 180,
    });
    expect(shallow38.cols).toBe(2);
    expect(shallow38.rows).toBe(0);
    expect(shallow38.columns[0].segments[0].config.lengthMode).toBe('custom');
    expect(shallow38.columns[0].segments[0].config.customLengthMm).toBeCloseTo(37.5, 1);
    expect(shallow38.columns.every((c) => c.segments.every((s) => s.fitsBed))).toBe(true);

    // 0.75U mix leaving 0.25U grid remainder + custom filler tray
    const mix075 = solveDrawerLayout({
      drawerWidthMm: 50, // 1U grid (42mm), 0.75U used -> 0.25U grid left + 8mm = 18.5mm remainder
      drawerDepthMm: 100,
      gridClearance: 0.5,
      preferredWidths: ['0.75U'],
    });
    expect(mix075.cols).toBe(1);
    expect(mix075.usedWidthUnits).toBeCloseTo(0.75, 2);
    expect(mix075.remainingWidthMm).toBeCloseTo(18.5, 2);
    expect(mix075.suggestedFillerWidthMm).toBeCloseTo(18.0, 1);
    const filler = mix075.columns.find((c) => c.isFiller);
    expect(filler).toBeDefined();
    expect(filler!.widthMm).toBeCloseTo(18.0, 1);
    expect(filler!.segments[0].config.baseMode).toBe('flat-bottom');
  });

  it('maintains strict monotonicity for computeVolumeEstimate across infill, density, height, lanes, stacking lip & finger scoop', () => {
    const base: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'tray',
      widthMode: '3U',
      lengthUnits: 3,
      wallHeight: 22,
      endCaps: 'both',
      infillPercent: 15,
      materialDensity: 1.24,
    };

    // 1. Infill monotonicity (volume constant, mass strictly increasing)
    const inf5 = computeVolumeEstimate({ ...base, infillPercent: 5 });
    const inf15 = computeVolumeEstimate({ ...base, infillPercent: 15 });
    const inf50 = computeVolumeEstimate({ ...base, infillPercent: 50 });
    const inf100 = computeVolumeEstimate({ ...base, infillPercent: 100 });
    expect(inf5.volumeCm3).toBe(inf100.volumeCm3);
    expect(inf5.massGrams).toBeLessThan(inf15.massGrams);
    expect(inf15.massGrams).toBeLessThan(inf50.massGrams);
    expect(inf50.massGrams).toBeLessThan(inf100.massGrams);

    // 2. Material density monotonicity
    const abs = computeVolumeEstimate({ ...base, materialDensity: 1.04 });
    const pla = computeVolumeEstimate({ ...base, materialDensity: 1.24 });
    const petg = computeVolumeEstimate({ ...base, materialDensity: 1.27 });
    expect(abs.massGrams).toBeLessThan(pla.massGrams);
    expect(pla.massGrams).toBeLessThan(petg.massGrams);

    // 3. Wall height monotonicity
    const h14 = computeVolumeEstimate({ ...base, wallHeight: 14 });
    const h22 = computeVolumeEstimate({ ...base, wallHeight: 22 });
    const h34 = computeVolumeEstimate({ ...base, wallHeight: 34 });
    expect(h14.volumeCm3).toBeLessThan(h22.volumeCm3);
    expect(h22.volumeCm3).toBeLessThan(h34.volumeCm3);

    // 4. Lane count monotonicity (additional partition walls)
    const l1 = computeVolumeEstimate({ ...base, laneCount: 1 });
    const l2 = computeVolumeEstimate({ ...base, laneCount: 2 });
    const l3 = computeVolumeEstimate({ ...base, laneCount: 3 });
    const l4 = computeVolumeEstimate({ ...base, laneCount: 4 });
    expect(l1.trayVolumeCm3).toBeLessThan(l2.trayVolumeCm3);
    expect(l2.trayVolumeCm3).toBeLessThan(l3.trayVolumeCm3);
    expect(l3.trayVolumeCm3).toBeLessThan(l4.trayVolumeCm3);

    // 5. Stacking lip adds material; finger scoop removes material
    const withLip = computeVolumeEstimate({ ...base, enableStackingLip: true });
    expect(withLip.trayVolumeCm3).toBeGreaterThan(inf15.trayVolumeCm3);

    const withScoop = computeVolumeEstimate({
      ...base,
      enableFingerScoop: true,
      scoopRadius: 12,
    });
    expect(withScoop.trayVolumeCm3).toBeLessThan(inf15.trayVolumeCm3);
  });

  it('builds finite non-twisted stacking lip ring geometry for closed-end trays without finger scoops', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      baseMode: 'gridfinity-standard',
      endCaps: 'both',
      enableStackingLip: true,
      enableFingerScoop: false,
      enableInterlocks: false,
    };
    const dims = computeDimensions(cfg);
    const mat = new THREE.MeshStandardMaterial();
    const meshes = buildStackingLipMeshes(dims, cfg, mat);
    expect(meshes).toHaveLength(1);
    const pos = meshes[0].geometry.getAttribute('position');
    const norm = meshes[0].geometry.getAttribute('normal');
    expect(pos.count).toBeGreaterThan(100);
    expect(norm.count).toBe(pos.count);
    for (let i = 0; i < pos.array.length; i++) {
      expect(Number.isFinite(pos.array[i])).toBe(true);
    }
    meshes[0].geometry.dispose();
    mat.dispose();
  });
});
