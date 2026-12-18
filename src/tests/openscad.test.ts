import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type GeneratorConfig } from '../types/config';
import {
  computeBedFit,
  computeDimensions,
  computeDividerPlateLayout,
} from '../geometry/dimensions';
import { generateOpenSCAD } from '../geometry/openscadGenerator';
import {
  buildPrintContactOverlay,
  buildPrinterBedOverlay,
  buildStackingLipMeshes,
  buildTrayPreviewGroup,
} from '../geometry/previewBuilder';

function stripStringsAndComments(src: string): string {
  return src
    .replace(/\/\/[^\n]*/g, '')
    .replace(/"(?:\\.|[^"\\])*"/g, '""');
}

function assertBalancedDelimiters(src: string): void {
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
      const expected = pairs[ch];
      const top = stack.pop();
      expect(top).toBe(expected);
    }
  }
  expect(stack).toEqual([]);
}

describe('generateOpenSCAD (Phase 2)', () => {
  it('emits valid default single-lane OpenSCAD with Phase 2 parameters and balanced delimiters', () => {
    const scad = generateOpenSCAD(DEFAULT_CONFIG);
    assertBalancedDelimiters(scad);

    expect(scad).toContain('lane_count = 1;');
    expect(scad).toContain('lane_mode = "uniform";');
    expect(scad).toContain('lane_divider_thickness = 2;');
    expect(scad).toContain('enable_stacking_lip = false;');
    expect(scad).toContain('enable_finger_scoop = false;');
    expect(scad).toContain('scoop_radius = 0;');
    expect(scad).toContain('total_height = wall_height + stacking_lip_height;');
    expect(scad).toContain('lanes = [');
    expect(scad).toContain('module slotbit_tray()');
    expect(scad).toContain('module slotbit_divider(label_text = "")');
    expect(scad).toContain('module slotbit_divider_sized(label_text = "", div_w = divider_width, div_r = divider_bottom_radius)');
    expect(scad).toContain('module slotbit_divider_plate(lbls = labels)');
  });

  it('emits uniform and custom multi-lane lanes array entries and per-lane loop', () => {
    const uniformCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      widthMode: '2U',
      laneCount: 3,
      laneMode: 'uniform',
      laneDividerThickness: 2.0,
    };
    const uniformDims = computeDimensions(uniformCfg);
    const uniformScad = generateOpenSCAD(uniformCfg);
    assertBalancedDelimiters(uniformScad);

    expect(uniformScad).toContain('lane_count = 3;');
    expect(uniformScad).toContain('lane_mode = "uniform";');
    expect(uniformScad).toContain('for (ln = lanes)');
    for (const lane of uniformDims.lanes) {
      expect(uniformScad).toContain(lane.centerX.toFixed(3));
      expect(uniformScad).toContain(lane.dividerWidth.toFixed(3));
    }

    const customCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      widthMode: '2U',
      laneCount: 2,
      laneMode: 'custom',
      customLaneWidthsMm: [25, 50],
      laneDividerThickness: 2.4,
    };
    const customDims = computeDimensions(customCfg);
    const customScad = generateOpenSCAD(customCfg);
    assertBalancedDelimiters(customScad);

    expect(customScad).toContain('lane_count = 2;');
    expect(customScad).toContain('lane_mode = "custom";');
    expect(customScad).toContain('lane_divider_thickness = 2.4;');
    expect(customDims.lanes[0].dividerWidth).not.toBeCloseTo(
      customDims.lanes[1].dividerWidth,
      1,
    );
    expect(customScad).toContain(customDims.lanes[0].dividerWidth.toFixed(3));
    expect(customScad).toContain(customDims.lanes[1].dividerWidth.toFixed(3));
  });

  it('emits stacking_lip() module with open-end omission logic and dovetail socket extension', () => {
    const closedLipCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      baseMode: 'gridfinity-standard',
      endCaps: 'both',
      enableStackingLip: true,
      enableInterlocks: true,
      interlockSides: 'both',
    };
    const closedScad = generateOpenSCAD(closedLipCfg);
    assertBalancedDelimiters(closedScad);

    expect(closedScad).toContain('enable_stacking_lip = true;');
    expect(closedScad).toContain('module stacking_lip()');
    expect(closedScad).toContain('if (has_front_lip && has_back_lip)');
    expect(closedScad).toContain('if (has_front_lip)');
    expect(closedScad).toContain('if (has_back_lip)');
    expect(closedScad).toContain('socket_h = max(4, total_height - socket_z + 1.0);');
    expect(closedScad).toContain('stacking_lip();');

    const openFrontCfg: GeneratorConfig = {
      ...closedLipCfg,
      endCaps: 'front',
    };
    const openScad = generateOpenSCAD(openFrontCfg);
    assertBalancedDelimiters(openScad);
    expect(openScad).toContain('end_caps = "front";');
    expect(openScad).toContain('has_back_lip = stacking_lip_enabled && has_back_cap;');
  });

  it('emits finger scoop cutters through total_height on closed end caps', () => {
    const scoopCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      widthMode: '2U',
      laneCount: 2,
      endCaps: 'both',
      enableStackingLip: true,
      enableFingerScoop: true,
      scoopRadius: 11.0,
    };
    const dims = computeDimensions(scoopCfg);
    const scad = generateOpenSCAD(scoopCfg);
    assertBalancedDelimiters(scad);

    expect(scad).toContain('enable_finger_scoop = true;');
    expect(scad).toContain(`scoop_radius = ${dims.scoopRadius};`);
    expect(scad).toContain('if (enable_finger_scoop)');
    expect(scad).toContain('total_height - (wall_height - sr) + 1.0');
  });

  it('emits centered multi-width slotbit_divider_plate using computeDividerPlateLayout', () => {
    const multiPlateCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'divider-plate',
      widthMode: '2U',
      laneCount: 2,
      laneMode: 'custom',
      customLaneWidthsMm: [24, 52],
      labels: ['2.0', '3.0', '4.0'],
      plateColumns: 2,
      plateSpacing: 4.0,
    };
    const dims = computeDimensions(multiPlateCfg);
    const layout = computeDividerPlateLayout(multiPlateCfg, dims);
    const scad = generateOpenSCAD(multiPlateCfg);
    assertBalancedDelimiters(scad);

    expect(layout.items.length).toBe(6); // 2 distinct widths × 3 labels
    expect(scad).toContain('part_mode = "divider-plate";');
    expect(scad).toContain('plate_items = [');
    expect(scad).toContain('linear_extrude(div_w, center = true)');
    expect(scad).toContain('(div_w - 3.0) / (max(1, len(label_text)) * 0.64)');
    for (const item of layout.items) {
      expect(scad).toContain(
        `[${item.x.toFixed(3)}, ${item.y.toFixed(3)}, "${item.label}", ${item.dividerWidth.toFixed(3)}, ${item.dividerBottomRadius.toFixed(3)}]`,
      );
    }
  });
});

describe('previewBuilder Phase 2 geometry & overlays', () => {
  it('builds multi-lane tray with stacking lip, finger scoops, and dovetail gaps up to totalHeight', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'tray',
      widthMode: '2U',
      laneCount: 2,
      laneMode: 'custom',
      customLaneWidthsMm: [24, 48],
      endCaps: 'both',
      enableStackingLip: true,
      enableFingerScoop: true,
      scoopRadius: 10,
      enableInterlocks: true,
      interlockSides: 'both',
    };
    const dims = computeDimensions(cfg);
    const mat = new THREE.MeshStandardMaterial();
    const tray = buildTrayPreviewGroup(cfg, dims, mat, mat);
    const box = new THREE.Box3().setFromObject(tray);

    expect(Number.isFinite(box.min.x)).toBe(true);
    expect(Number.isFinite(box.max.y)).toBe(true);
    expect(box.max.y).toBeCloseTo(dims.totalHeight, 2);

    const openLipCfg: GeneratorConfig = {
      ...cfg,
      endCaps: 'front',
      enableFingerScoop: false,
      enableInterlocks: false,
    };
    const openDims = computeDimensions(openLipCfg);
    const openLipMeshes = buildStackingLipMeshes(openDims, openLipCfg, mat);
    // -X, +X, and -Y front rail only (no +Y back rail)
    expect(openLipMeshes.length).toBe(3);
  });

  it('builds build-plate overlay with fit/rotated/overflow colors and print contact footprints', () => {
    const offBed = buildPrinterBedOverlay(
      computeBedFit(DEFAULT_CONFIG, computeDimensions(DEFAULT_CONFIG)),
    );
    expect(offBed.children.length).toBe(0);

    const fitCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      printerBedPreset: 'bambu-x1-p1',
    };
    const fitOverlay = buildPrinterBedOverlay(
      computeBedFit(fitCfg, computeDimensions(fitCfg)),
    );
    expect(fitOverlay.children.length).toBe(2);
    const fitMat = (fitOverlay.children[0] as THREE.Line)
      .material as THREE.LineDashedMaterial;
    expect(fitMat.color.getHex()).toBe(0x22c55e);

    const rotCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'tray',
      widthMode: '1U',
      lengthUnits: 5,
      printerBedPreset: 'custom',
      bedWidthMm: 220,
      bedDepthMm: 180,
    };
    const rotOverlay = buildPrinterBedOverlay(
      computeBedFit(rotCfg, computeDimensions(rotCfg)),
    );
    const rotMat = (rotOverlay.children[0] as THREE.Line)
      .material as THREE.LineDashedMaterial;
    expect(rotMat.color.getHex()).toBe(0xf59e0b);

    const overCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'tray',
      lengthUnits: 6,
      printerBedPreset: 'bambu-a1-mini',
    };
    const overOverlay = buildPrinterBedOverlay(
      computeBedFit(overCfg, computeDimensions(overCfg)),
    );
    const overMat = (overOverlay.children[0] as THREE.Line)
      .material as THREE.LineDashedMaterial;
    expect(overMat.color.getHex()).toBe(0xef4444);

    // Contact overlays across tray, divider, and divider-plate
    const trayDims = computeDimensions(DEFAULT_CONFIG);
    const trayContact = buildPrintContactOverlay(DEFAULT_CONFIG, trayDims);
    expect(trayContact.children.length).toBe(trayDims.footCells.length * 2);

    const divCfg: GeneratorConfig = { ...DEFAULT_CONFIG, partMode: 'divider' };
    const divContact = buildPrintContactOverlay(divCfg, computeDimensions(divCfg));
    expect(divContact.children.length).toBe(2);

    const plateCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'divider-plate',
      labels: ['1.0', '2.0', '3.0'],
    };
    const plateDims = computeDimensions(plateCfg);
    const plateLayout = computeDividerPlateLayout(plateCfg, plateDims);
    const plateContact = buildPrintContactOverlay(plateCfg, plateDims);
    // 2 children per item (mesh + loop) + 1 outer bounding-box loop
    expect(plateContact.children.length).toBe(plateLayout.items.length * 2 + 1);
  });
});
