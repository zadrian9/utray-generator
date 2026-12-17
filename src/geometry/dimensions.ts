import type { GeneratorConfig, WidthMode } from '../types/config';

export const GRIDFINITY_UNIT = 42.0;
export const GRIDFINITY_FOOT_HEIGHT = 4.75; // 0.8 + 1.8 + 2.15
export const GRIDFINITY_FOOT_CHAMFER_BOT = 0.8;
export const GRIDFINITY_FOOT_VERTICAL = 1.8;
export const GRIDFINITY_FOOT_CHAMFER_TOP = 2.15;
export const GRIDFINITY_FOOT_INSET = 2.95; // 0.8 + 2.15 per side

export const DOVETAIL_DEPTH = 2.2;
export const DOVETAIL_NECK_W = 3.8;
export const DOVETAIL_HEAD_W = 5.6;
export const DOVETAIL_WALL_ALLOWANCE = DOVETAIL_DEPTH + 0.8; // 3.0mm extra wall thickness

export interface FootCell {
  cx: number;
  cy: number;
  width: number;
  length: number;
  cornerRadius: number;
}

export interface ComputedDimensions {
  outerWidth: number;
  outerLength: number;
  outerHeight: number;
  innerWidth: number;
  innerLength: number;
  innerCornerRadius: number;
  outerCornerRadius: number;
  effectiveOuterCornerRadius: number;
  effectiveWallX: number;
  dovetailPositionsY: number[];
  dovetailEnabled: boolean;
  hasXInterlock: boolean;
  hasYFrontInterlock: boolean;
  hasYBackInterlock: boolean;
  dovetailTabZ: number;
  dovetailTabH: number;

  // End caps & cavity span
  hasFrontCap: boolean;
  hasBackCap: boolean;
  cavityYStart: number;
  cavityYEnd: number;
  cavityLength: number;
  cavityCenterY: number;

  // Base / recessed floor metrics
  footHeight: number;
  floorZ: number;
  troughBottomZ: number;
  effectiveInnerBottomRadius: number;
  bottomSlotDepth: number;
  slotBottomZ: number;
  effectiveBottomRounding: number;
  recessedFloorClearanceSaved: number;
  effectiveToolDepth: number;

  // Slot & divider metrics
  effectiveSlotDepth: number;
  slotWidth: number;
  slotCount: number;
  slotPositionsY: number[];
  dividerWidth: number;
  dividerHeight: number;
  dividerBottomRadius: number;
  labelTabOffsetX: number;

  // Foot tiling & magnets
  footCells: FootCell[];
  magnetPositions: Array<{ x: number; y: number }>;
  effectiveMagnetDepth: number;
  effectiveMagnetDiameter: number;

  // Warnings
  warnings: string[];
}

const WIDTH_MODE_UNITS: Record<Exclude<WidthMode, 'custom'>, number> = {
  '0.5U': 0.5,
  '0.75U': 0.75,
  '1U': 1.0,
  '1.5U': 1.5,
  '2U': 2.0,
  '3U': 3.0,
};

export function getWidthUnits(config: GeneratorConfig): number | null {
  if (config.widthMode === 'custom') return null;
  return WIDTH_MODE_UNITS[config.widthMode];
}

export function computeOuterWidth(config: GeneratorConfig): number {
  if (config.widthMode === 'custom') {
    return Math.max(15, Math.min(250, config.customWidthMm));
  }
  const units = WIDTH_MODE_UNITS[config.widthMode];
  return Math.max(15, units * GRIDFINITY_UNIT - config.gridClearance);
}

export function computeOuterLength(config: GeneratorConfig): number {
  if (config.lengthMode === 'custom') {
    return Math.max(25, Math.min(400, config.customLengthMm));
  }
  return Math.max(
    25,
    config.lengthUnits * GRIDFINITY_UNIT - config.gridClearance,
  );
}

/**
 * Computes Gridfinity foot cells in tray-local coordinates (centered at 0,0).
 * - Whole units (1U, 2U, 3U) tile 42mm cells.
 * - Half units (0.5U, 1.5U) tile 21mm half-cells along X.
 * - 0.75U or custom widths use a single full-width foot strip per Y cell.
 */
export function computeFootCells(
  config: GeneratorConfig,
  outerWidth: number,
  outerLength: number,
  outerCornerRadius: number,
): FootCell[] {
  if (config.baseMode === 'flat-bottom') return [];

  // Y tiling
  const yCount =
    config.lengthMode === 'units'
      ? Math.max(1, Math.round(config.lengthUnits))
      : Math.max(1, Math.round(outerLength / GRIDFINITY_UNIT));

  const yCellLen =
    config.lengthMode === 'units'
      ? GRIDFINITY_UNIT - config.gridClearance
      : outerLength / yCount - config.gridClearance * (yCount > 1 ? 0.5 : 0);

  const ySpan =
    config.lengthMode === 'units'
      ? GRIDFINITY_UNIT
      : outerLength / yCount;

  // X tiling
  let xWidths: number[] = [];
  let xSpans: number[] = [];

  if (config.widthMode === '1U' || config.widthMode === '2U' || config.widthMode === '3U') {
    const n = WIDTH_MODE_UNITS[config.widthMode];
    for (let i = 0; i < n; i++) {
      xWidths.push(GRIDFINITY_UNIT - config.gridClearance);
      xSpans.push(GRIDFINITY_UNIT);
    }
  } else if (config.widthMode === '0.5U') {
    xWidths = [21 - config.gridClearance];
    xSpans = [21];
  } else if (config.widthMode === '1.5U') {
    // Three 21mm half-cells or one 42mm + one 21mm cell
    xWidths = [
      GRIDFINITY_UNIT - config.gridClearance,
      21 - config.gridClearance,
    ];
    xSpans = [GRIDFINITY_UNIT, 21];
  } else {
    // 0.75U or custom: single continuous foot width per Y cell
    xWidths = [outerWidth];
    xSpans = [outerWidth + config.gridClearance];
  }

  const totalXSpan = xSpans.reduce((a, b) => a + b, 0);
  const cells: FootCell[] = [];

  for (let iy = 0; iy < yCount; iy++) {
    const cy = -((yCount - 1) * ySpan) / 2 + iy * ySpan;
    let cursorX = -totalXSpan / 2;
    for (let ix = 0; ix < xWidths.length; ix++) {
      const span = xSpans[ix];
      const w = xWidths[ix];
      const cx = cursorX + span / 2;
      cursorX += span;
      cells.push({
        cx,
        cy,
        width: w,
        length: Math.min(yCellLen, outerLength),
        cornerRadius: Math.min(outerCornerRadius, w * 0.4, yCellLen * 0.4),
      });
    }
  }

  return cells;
}

export function computeDimensions(config: GeneratorConfig): ComputedDimensions {
  const warnings: string[] = [];

  const outerWidth = computeOuterWidth(config);
  const outerLength = computeOuterLength(config);
  const outerHeight = Math.max(10, config.wallHeight);
  const wallT = Math.max(1.2, config.wallThickness);
  const floorT = Math.max(2.0, config.floorThickness);

  const outerCornerRadius = Math.min(
    config.outerCornerRadius,
    outerWidth * 0.35,
    outerLength * 0.35,
  );

  const hasXInterlock =
    config.enableInterlocks &&
    (config.interlockSides === 'x' || config.interlockSides === 'both');
  const hasYInterlock =
    config.enableInterlocks &&
    (config.interlockSides === 'y' || config.interlockSides === 'both');

  const effectiveWallX = Number(
    (wallT + (hasXInterlock ? DOVETAIL_WALL_ALLOWANCE : 0)).toFixed(3),
  );
  const effectiveWallY = wallT + (hasYInterlock ? DOVETAIL_WALL_ALLOWANCE : 0);

  const innerWidth = Math.max(6, outerWidth - 2 * effectiveWallX);
  const innerLength = Math.max(10, outerLength - 2 * effectiveWallY);
  const innerCornerRadius = Math.max(0.5, outerCornerRadius - effectiveWallX);

  const endCaps = config.endCaps ?? 'both';
  const hasFrontCap = endCaps === 'both' || endCaps === 'front';
  const hasBackCap = endCaps === 'both' || endCaps === 'back';
  const cavityYStart = Number((-outerLength / 2 + (hasFrontCap ? effectiveWallY : 0)).toFixed(3));
  const cavityYEnd = Number((outerLength / 2 - (hasBackCap ? effectiveWallY : 0)).toFixed(3));
  const cavityLength = Number(Math.max(4, cavityYEnd - cavityYStart).toFixed(3));
  const cavityCenterY = Number(((cavityYStart + cavityYEnd) / 2).toFixed(3));

  const dovetailPositionsY =
    outerLength >= 70
      ? [Number((-outerLength * 0.25).toFixed(3)), Number((outerLength * 0.25).toFixed(3))]
      : [0];

  const isGridfinity = config.baseMode !== 'flat-bottom';
  const footHeight = isGridfinity ? GRIDFINITY_FOOT_HEIGHT : 0;
  const floorZ = isGridfinity ? GRIDFINITY_FOOT_HEIGHT + floorT : floorT;

  // Slot geometry — always leave >= 1.0mm of solid outer wall behind every slot
  const maxSafeSlotDepth = Math.max(0.4, wallT - 1.0);
  const effectiveSlotDepth = Math.min(config.slotDepth, maxSafeSlotDepth);
  if (config.slotDepth > maxSafeSlotDepth + 0.01) {
    warnings.push(
      `Slot depth clamped to ${effectiveSlotDepth.toFixed(2)}mm to preserve ≥1.0mm outer wall.`,
    );
  }

  const requestedInnerR = Math.max(0, config.innerBottomRadius ?? 0);
  const troughBottomZ = floorZ;

  const maxInnerR = Math.max(
    0,
    Math.min(innerWidth / 2 - 0.1, outerHeight - troughBottomZ - 1.5),
  );
  const effectiveInnerBottomRadius = Number(
    Math.max(0, Math.min(requestedInnerR, maxInnerR)).toFixed(3),
  );

  // Continuous groove depth across the curved U-trough floor (preserves >= 0.8mm solid floor)
  const bottomSlotDepth =
    effectiveInnerBottomRadius > 0.2
      ? Number(
          Math.min(effectiveSlotDepth, Math.max(0.4, floorT - 0.8)).toFixed(3),
        )
      : 0;

  const slotBottomZ =
    effectiveInnerBottomRadius > 0.2
      ? troughBottomZ - bottomSlotDepth
      : floorZ;

  const effectiveBottomRounding =
    config.baseMode === 'flat-bottom'
      ? Number(
          Math.max(
            0,
            Math.min(config.bottomRounding ?? 0, floorT * 0.85, outerCornerRadius),
          ).toFixed(3),
        )
      : 0;

  const effectiveOuterCornerRadius =
    effectiveInnerBottomRadius > 0.2 || !hasFrontCap || !hasBackCap
      ? 0.6
      : outerCornerRadius;

  const recessedFloorClearanceSaved = 0;

  const effectiveToolDepth = Math.max(2, outerHeight - floorZ);
  if (outerHeight - floorZ < 5.0) {
    warnings.push(
      'Usable channel depth is very shallow (<5mm); increase Total Height or reduce Floor Thickness.',
    );
  }

  // Dovetail height & open-end guards
  const dovetailTabZ = Number((footHeight + 1.0).toFixed(3));
  const dovetailTabH = Number(
    Math.max(0, outerHeight - dovetailTabZ - 0.6).toFixed(3),
  );
  const dovetailEnabled = config.enableInterlocks && dovetailTabH >= 4.0;
  if (config.enableInterlocks && dovetailTabH < 4.0) {
    warnings.push(
      'Tray height is too low for dovetail interlocks (need ≥4mm above base); interlocks suppressed.',
    );
  }
  if (hasYInterlock && (!hasFrontCap || !hasBackCap)) {
    warnings.push(
      'Y-axis dovetail interlocks require closed end caps and are omitted on open ends.',
    );
  }
  const activeXInterlock = hasXInterlock && dovetailEnabled;
  const activeYFrontInterlock = hasYInterlock && hasFrontCap && dovetailEnabled;
  const activeYBackInterlock = hasYInterlock && hasBackCap && dovetailEnabled;

  const slotWidth = config.dividerThickness + config.slotClearance * 2;
  const pitch = Math.max(4, config.slotPitch);

  // Leave clear margin from closed end walls (smaller margin at open ends)
  const marginFront = hasFrontCap ? 5 : 3;
  const marginBack = hasBackCap ? 5 : 3;
  const spanStart = cavityYStart + marginFront;
  const spanEnd = cavityYEnd - marginBack;
  const usableSpanY = Math.max(0, spanEnd - spanStart);
  const slotPositionsY: number[] = [];
  if (usableSpanY >= slotWidth) {
    const count = Math.floor(usableSpanY / pitch) + 1;
    const totalSpan = (count - 1) * pitch;
    const spanCenter = (spanStart + spanEnd) / 2;
    const startY = spanCenter - totalSpan / 2;
    for (let i = 0; i < count; i++) {
      slotPositionsY.push(Number((startY + i * pitch).toFixed(3)));
    }
  }

  const dividerWidth = Number(
    (innerWidth + 2 * effectiveSlotDepth - 2 * config.slotClearance).toFixed(3),
  );
  const dividerHeight = Math.max(
    4,
    Number((outerHeight - slotBottomZ + config.dividerHeightOffset).toFixed(3)),
  );
  const dividerBottomRadius =
    effectiveInnerBottomRadius > 0.2
      ? Number(
          Math.max(
            0,
            effectiveInnerBottomRadius + effectiveSlotDepth - config.slotClearance,
          ).toFixed(3),
        )
      : 0;
  const clampedTabW = Math.min(config.labelTabWidth, dividerWidth * 0.6);
  const labelTabOffsetX = Number(
    Math.min(1.5, Math.max(0, (dividerWidth - clampedTabW) / 2)).toFixed(3),
  );

  // Foot cells & magnet pockets
  const footCells = computeFootCells(
    config,
    outerWidth,
    outerLength,
    outerCornerRadius,
  );

  const minEdgeRadius =
    footCells.length > 0
      ? Math.min(
          ...footCells.map((c) => {
            const dx = c.width < 28 ? 0 : c.width >= 30 ? 13 : Math.max(4, c.width / 2 - 5.5);
            const dy = c.length >= 30 ? 13 : Math.max(4, c.length / 2 - 5.5);
            const rx = c.width / 2 - GRIDFINITY_FOOT_INSET - dx;
            const ry = c.length / 2 - GRIDFINITY_FOOT_INSET - dy;
            return Math.min(rx, ry);
          }),
        )
      : 7.0;
  const starAllowance = config.magnetHoleShape === 'star' ? 0.9 : 0;
  const maxSafeMagDia = Math.max(
    3.0,
    Math.min(12.0, (minEdgeRadius - 0.8) * 2 - starAllowance),
  );
  const effectiveMagnetDiameter = Number(
    Math.min(config.magnetDiameter, maxSafeMagDia).toFixed(2),
  );
  if (config.enableMagnets && isGridfinity && config.magnetDiameter > maxSafeMagDia + 0.05) {
    warnings.push(
      `Magnet diameter clamped to ${effectiveMagnetDiameter.toFixed(1)}mm to stay safely inside foot bevel.`,
    );
  }

  const magnetPositions: Array<{ x: number; y: number }> = [];
  let effectiveMagnetDepth = 0;

  if (config.enableMagnets && isGridfinity) {
    const availableForMagnet = floorZ;
    effectiveMagnetDepth = Math.min(
      config.magnetDepth,
      Math.max(0.8, availableForMagnet - 0.5),
    );
    if (availableForMagnet < config.magnetDepth + 0.6) {
      warnings.push(
        `Floor height (${availableForMagnet.toFixed(1)}mm) is thin for ${config.magnetDepth.toFixed(1)}mm magnets; pocket clamped to ${effectiveMagnetDepth.toFixed(1)}mm.`,
      );
    }

    for (const cell of footCells) {
      const dx = cell.width >= 30 ? 13 : Math.max(4, cell.width / 2 - 5.5);
      const dy = cell.length >= 30 ? 13 : Math.max(4, cell.length / 2 - 5.5);
      if (cell.width >= 18 && cell.length >= 18) {
        if (cell.width < 28) {
          // Half-width cell: 2 centered magnets along Y
          magnetPositions.push({ x: cell.cx, y: cell.cy - dy });
          magnetPositions.push({ x: cell.cx, y: cell.cy + dy });
        } else {
          magnetPositions.push({ x: cell.cx - dx, y: cell.cy - dy });
          magnetPositions.push({ x: cell.cx + dx, y: cell.cy - dy });
          magnetPositions.push({ x: cell.cx - dx, y: cell.cy + dy });
          magnetPositions.push({ x: cell.cx + dx, y: cell.cy + dy });
        }
      }
    }
  } else if (config.enableMagnets && config.baseMode === 'flat-bottom') {
    warnings.push('Magnet holes are only generated in Gridfinity modes.');
  }

  if (outerWidth < 20 && config.dividerStyle === 'stepped-label') {
    warnings.push(
      'Narrow tray (<20mm): consider shorter labels or smaller label tab width.',
    );
  }

  return {
    outerWidth: Number(outerWidth.toFixed(3)),
    outerLength: Number(outerLength.toFixed(3)),
    outerHeight: Number(outerHeight.toFixed(3)),
    innerWidth: Number(innerWidth.toFixed(3)),
    innerLength: Number(innerLength.toFixed(3)),
    innerCornerRadius: Number(innerCornerRadius.toFixed(3)),
    outerCornerRadius: Number(outerCornerRadius.toFixed(3)),
    effectiveOuterCornerRadius: Number(effectiveOuterCornerRadius.toFixed(3)),
    effectiveWallX,
    dovetailPositionsY,
    dovetailEnabled,
    hasXInterlock: activeXInterlock,
    hasYFrontInterlock: activeYFrontInterlock,
    hasYBackInterlock: activeYBackInterlock,
    dovetailTabZ,
    dovetailTabH,
    hasFrontCap,
    hasBackCap,
    cavityYStart,
    cavityYEnd,
    cavityLength,
    cavityCenterY,
    footHeight,
    floorZ: Number(floorZ.toFixed(3)),
    troughBottomZ: Number(troughBottomZ.toFixed(3)),
    effectiveInnerBottomRadius,
    bottomSlotDepth,
    slotBottomZ: Number(slotBottomZ.toFixed(3)),
    effectiveBottomRounding,
    recessedFloorClearanceSaved,
    effectiveToolDepth: Number(effectiveToolDepth.toFixed(3)),
    effectiveSlotDepth: Number(effectiveSlotDepth.toFixed(3)),
    slotWidth: Number(slotWidth.toFixed(3)),
    slotCount: slotPositionsY.length,
    slotPositionsY,
    dividerWidth,
    dividerHeight,
    dividerBottomRadius,
    labelTabOffsetX,
    footCells,
    magnetPositions,
    effectiveMagnetDepth,
    effectiveMagnetDiameter,
    warnings,
  };
}
