import {
  DEFAULT_CONFIG,
  PRINTER_BED_PRESETS,
  type EndCapMode,
  type GeneratorConfig,
  type PrinterBedPreset,
  type WidthMode,
} from '../types/config';

export const GRIDFINITY_UNIT = 42.0;
export const GRIDFINITY_FOOT_HEIGHT = 4.75; // 0.8 + 1.8 + 2.15
export const GRIDFINITY_FOOT_CHAMFER_BOT = 0.8;
export const GRIDFINITY_FOOT_VERTICAL = 1.8;
export const GRIDFINITY_FOOT_CHAMFER_TOP = 2.15;
export const GRIDFINITY_FOOT_INSET = 2.95; // 0.8 + 2.15 per side

export const STACKING_LIP_HEIGHT = 4.4; // 0.7 + 1.8 + 1.9
export const STACKING_LIP_TIER1_H = 0.7;
export const STACKING_LIP_TIER2_H = 1.8;
export const STACKING_LIP_TIER3_H = 1.9;
export const STACKING_LIP_INSET_BOT = 2.6;
export const STACKING_LIP_INSET_MID = 1.9;
export const STACKING_LIP_INSET_TOP = 0.25; // printable non-zero rim tip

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

export interface LaneSpec {
  index: number;
  centerX: number;
  innerWidth: number;
  effectiveInnerBottomRadius: number;
  effectiveSlotDepth: number;
  dividerWidth: number;
  dividerBottomRadius: number;
  labelFaceWidth: number;
  labelTabOffsetX: number;
  scoopRadius: number;
}

export interface DividerPlateItem {
  index: number;
  label: string;
  x: number;
  y: number;
  laneIndex: number;
  laneLabel?: string;
  dividerWidth: number;
  dividerBottomRadius: number;
  lane: LaneSpec;
}

export interface DividerPlateLayout {
  items: DividerPlateItem[];
  distinctLaneIndices: number[];
  widthMm: number;
  depthMm: number;
}

export interface BedSize {
  preset: PrinterBedPreset;
  widthMm: number;
  depthMm: number;
}

export interface BedFitResult {
  enabled: boolean;
  bedWidthMm: number;
  bedDepthMm: number;
  partWidthMm: number;
  partDepthMm: number;
  fitsDirect: boolean;
  fitsRotated: boolean;
  overflowsBed: boolean;
  needsSplit: boolean;
  marginXMm: number;
  marginYMm: number;
}

export interface SplitTraySegment {
  index: number;
  label: string;
  role: 'front' | 'middle' | 'back' | 'single';
  lengthUnits: number | null;
  lengthMm: number;
  endCaps: EndCapMode;
  laneSlice?: { startLane: number; endLane: number };
  config: GeneratorConfig;
  fitsBed: boolean;
}

export interface DrawerLayoutInput {
  drawerWidthMm: number;
  drawerDepthMm: number;
  gridClearance: number;
  preferredWidths: Array<Exclude<WidthMode, 'custom'>>;
  maxBedWidthMm?: number | null;
  maxBedDepthMm?: number | null;
}

export interface DrawerColumnPlan {
  index: number;
  widthMode: WidthMode;
  widthUnits: number | null;
  widthMm: number;
  isFiller: boolean;
  segments: SplitTraySegment[];
}

export interface DrawerLayoutPlan {
  cols: number;
  rows: number;
  usedWidthUnits: number;
  remainingWidthMm: number;
  remainingDepthMm: number;
  suggestedFillerWidthMm: number | null;
  columns: DrawerColumnPlan[];
  note?: string;
}

export interface VolumeEstimate {
  volumeCm3: number;
  massGrams: number;
  trayVolumeCm3: number;
  dividersVolumeCm3: number;
}

export interface ComputedDimensions {
  outerWidth: number;
  outerLength: number;
  outerHeight: number;
  totalHeight: number;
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

  // Multi-lane metrics (Phase 2A)
  laneCount: number;
  effectiveLaneDividerThickness: number;
  lanes: LaneSpec[];
  hasDistinctLaneWidths: boolean;

  // Stacking lip & finger scoop (Phase 2B)
  stackingLipEnabled: boolean;
  stackingLipHeight: number;
  hasFrontLip: boolean;
  hasBackLip: boolean;
  hasSideLips: boolean;
  fingerScoopEnabled: boolean;
  scoopRadius: number;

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
  labelFaceWidth: number;
  labelFaceSlantH: number;
  labelBendZ: number;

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
  const rawEffectiveSlotDepth = Math.min(config.slotDepth, maxSafeSlotDepth);
  if (config.slotDepth > maxSafeSlotDepth + 0.01) {
    warnings.push(
      `Slot depth clamped to ${rawEffectiveSlotDepth.toFixed(2)}mm to preserve ≥1.0mm outer wall.`,
    );
  }

  // Stacking lip (Phase 2B)
  const stackingLipEnabled = Boolean(config.enableStackingLip) && isGridfinity;
  const stackingLipHeight = stackingLipEnabled ? STACKING_LIP_HEIGHT : 0;
  const totalHeight = Number((outerHeight + stackingLipHeight).toFixed(3));
  const hasFrontLip = stackingLipEnabled && hasFrontCap;
  const hasBackLip = stackingLipEnabled && hasBackCap;
  const hasSideLips = stackingLipEnabled;

  if (config.enableStackingLip && !isGridfinity) {
    warnings.push('Stacking lip is only available in Gridfinity Standard mode.');
  }
  if (stackingLipEnabled && endCaps !== 'both') {
    warnings.push(
      "Stacking lip omitted on open ends; select 'Both' end caps for a full Gridfinity stacking rim.",
    );
  }

  // Finger scoop (Phase 2B)
  const maxScoopDepth = outerHeight - floorZ - 1.5;
  let fingerScoopEnabled = Boolean(config.enableFingerScoop) && (hasFrontCap || hasBackCap);
  if (config.enableFingerScoop && !hasFrontCap && !hasBackCap) {
    warnings.push(
      'Finger scoop requires at least one closed end wall (Front, Back, or Both).',
    );
  }
  if (fingerScoopEnabled && maxScoopDepth < 3.0) {
    fingerScoopEnabled = false;
    warnings.push(
      'Tray channel depth is too shallow (<4.5mm above floor) for finger scoop; scoop suppressed.',
    );
  }

  const requestedInnerR = Math.max(0, config.innerBottomRadius ?? 0);
  const troughBottomZ = floorZ;

  // Multi-lane parallel U-channels (Phase 2A)
  const requestedLaneCount = Math.max(1, Math.min(6, Math.round(config.laneCount || 1)));
  const effectiveLaneDividerThickness = Number(
    Math.max(1.2, config.laneDividerThickness ?? 2.0).toFixed(3),
  );
  const rawAvailableInnerW = outerWidth - 2 * effectiveWallX;
  const maxFittingLanes = Math.max(
    1,
    Math.floor(
      (rawAvailableInnerW + effectiveLaneDividerThickness) /
        (4.0 + effectiveLaneDividerThickness),
    ),
  );
  const effectiveLaneCount = Math.min(requestedLaneCount, maxFittingLanes);
  if (effectiveLaneCount < requestedLaneCount) {
    warnings.push(
      `Tray width (${outerWidth.toFixed(1)}mm) fits at most ${effectiveLaneCount} parallel lane(s) (≥4mm each); clamped from ${requestedLaneCount}.`,
    );
  }

  let effectiveSlotDepth = rawEffectiveSlotDepth;
  let effectiveInnerBottomRadius: number;
  let bottomSlotDepth: number;
  let slotBottomZ: number;
  let dividerWidth: number;
  let dividerHeight: number;
  let dividerBottomRadius: number;
  let labelTabOffsetX: number;
  let labelFaceWidth: number;
  let labelFaceSlantH: number;
  let labelBendZ: number;
  let lanes: LaneSpec[];

  const verticalRiseFn = (divH: number) =>
    Math.max(2.5, Math.min(8.0, divH * 0.42));

  if (effectiveLaneCount === 1) {
    const maxInnerR = Math.max(
      0,
      Math.min(innerWidth / 2 - 0.1, outerHeight - troughBottomZ - 1.5),
    );
    effectiveInnerBottomRadius = Number(
      Math.max(0, Math.min(requestedInnerR, maxInnerR)).toFixed(3),
    );

    // Continuous groove depth across the curved U-trough floor (preserves >= 0.8mm solid floor)
    bottomSlotDepth =
      effectiveInnerBottomRadius > 0.2
        ? Number(
            Math.min(effectiveSlotDepth, Math.max(0.4, floorT - 0.8)).toFixed(3),
          )
        : 0;

    slotBottomZ =
      effectiveInnerBottomRadius > 0.2
        ? troughBottomZ - bottomSlotDepth
        : floorZ;

    dividerWidth = Number(
      (innerWidth + 2 * effectiveSlotDepth - 2 * config.slotClearance).toFixed(3),
    );
    dividerHeight = Math.max(
      4,
      Number((outerHeight - slotBottomZ + config.dividerHeightOffset).toFixed(3)),
    );
    dividerBottomRadius =
      effectiveInnerBottomRadius > 0.2
        ? Number(
            Math.max(
              0,
              effectiveInnerBottomRadius + effectiveSlotDepth - config.slotClearance,
            ).toFixed(3),
          )
        : 0;
    const clampedTabW = Math.min(config.labelTabWidth, dividerWidth * 0.6);
    labelTabOffsetX = Number(
      Math.min(1.5, Math.max(0, (dividerWidth - clampedTabW) / 2)).toFixed(3),
    );
    const verticalRise = verticalRiseFn(dividerHeight);
    labelBendZ = Number(Math.max(1.5, dividerHeight - verticalRise).toFixed(3));
    const actualRise = Math.max(1.5, dividerHeight - labelBendZ);
    const labelAngleRad =
      (Math.max(10, Math.min(65, config.labelAngleDeg)) * Math.PI) / 180;
    labelFaceSlantH = Number((actualRise / Math.cos(labelAngleRad)).toFixed(3));
    labelFaceWidth = dividerWidth;

    const singleScoopR = fingerScoopEnabled
      ? Number(
          Math.max(
            3.0,
            Math.min(config.scoopRadius ?? 12, innerWidth * 0.42, maxScoopDepth),
          ).toFixed(3),
        )
      : 0;

    lanes = [
      {
        index: 0,
        centerX: 0,
        innerWidth: Number(innerWidth.toFixed(3)),
        effectiveInnerBottomRadius,
        effectiveSlotDepth: Number(effectiveSlotDepth.toFixed(3)),
        dividerWidth,
        dividerBottomRadius,
        labelFaceWidth,
        labelTabOffsetX,
        scoopRadius: singleScoopR,
      },
    ];
  } else {
    const totalPartitionT = (effectiveLaneCount - 1) * effectiveLaneDividerThickness;
    const totalAvailableInnerW = Math.max(4.0, rawAvailableInnerW - totalPartitionT);
    if (totalAvailableInnerW < effectiveLaneCount * 6) {
      warnings.push(
        `Outer width is tight for ${effectiveLaneCount} parallel lanes; increase tray width or reduce lane/partition count.`,
      );
    }

    let laneInnerWidths: number[];
    if (config.laneMode === 'custom') {
      const raw = Array.from({ length: effectiveLaneCount }, (_, i) =>
        Math.max(
          4,
          config.customLaneWidthsMm?.[i] ?? totalAvailableInnerW / effectiveLaneCount,
        ),
      );
      const rawSum = raw.reduce((a, b) => a + b, 0);
      laneInnerWidths = raw.map((w) => (w / rawSum) * totalAvailableInnerW);
      if (Math.abs(rawSum - totalAvailableInnerW) > 0.5) {
        warnings.push(
          `Custom lane widths scaled proportionally to fit ${outerWidth.toFixed(1)}mm tray width.`,
        );
      }
    } else {
      laneInnerWidths = Array.from(
        { length: effectiveLaneCount },
        () => totalAvailableInnerW / effectiveLaneCount,
      );
    }

    // Internal partition slot-depth guard: preserve >= 0.6mm web between back-to-back grooves
    const maxPartitionSlotDepth = Math.max(
      0.3,
      (effectiveLaneDividerThickness - 0.6) / 2,
    );
    const effectiveMultiLaneSlotDepth = Number(
      Math.min(rawEffectiveSlotDepth, maxPartitionSlotDepth).toFixed(3),
    );
    if (rawEffectiveSlotDepth > maxPartitionSlotDepth + 0.01) {
      warnings.push(
        `Internal divider groove depth clamped to ${effectiveMultiLaneSlotDepth.toFixed(2)}mm to preserve ≥0.6mm partition wall.`,
      );
    }
    effectiveSlotDepth = effectiveMultiLaneSlotDepth;

    const laneInnerRs = laneInnerWidths.map((laneW) =>
      Number(
        Math.max(
          0,
          Math.min(requestedInnerR, laneW / 2 - 0.1, outerHeight - troughBottomZ - 1.5),
        ).toFixed(3),
      ),
    );
    effectiveInnerBottomRadius = Math.max(...laneInnerRs);

    bottomSlotDepth =
      effectiveInnerBottomRadius > 0.2
        ? Number(
            Math.min(effectiveMultiLaneSlotDepth, Math.max(0.4, floorT - 0.8)).toFixed(3),
          )
        : 0;
    slotBottomZ =
      effectiveInnerBottomRadius > 0.2
        ? troughBottomZ - bottomSlotDepth
        : floorZ;

    dividerHeight = Math.max(
      4,
      Number((outerHeight - slotBottomZ + config.dividerHeightOffset).toFixed(3)),
    );
    const verticalRise = verticalRiseFn(dividerHeight);
    labelBendZ = Number(Math.max(1.5, dividerHeight - verticalRise).toFixed(3));
    const actualRise = Math.max(1.5, dividerHeight - labelBendZ);
    const labelAngleRad =
      (Math.max(10, Math.min(65, config.labelAngleDeg)) * Math.PI) / 180;
    labelFaceSlantH = Number((actualRise / Math.cos(labelAngleRad)).toFixed(3));

    lanes = [];
    let cursorX = -outerWidth / 2 + effectiveWallX;
    for (let i = 0; i < effectiveLaneCount; i++) {
      const laneW = laneInnerWidths[i];
      const laneInnerR = laneInnerRs[i];
      const centerX = Number((cursorX + laneW / 2).toFixed(3));
      cursorX += laneW + effectiveLaneDividerThickness;

      const laneDivWidth = Number(
        (laneW + 2 * effectiveMultiLaneSlotDepth - 2 * config.slotClearance).toFixed(3),
      );
      const laneDivBotR =
        laneInnerR > 0.2
          ? Number(
              Math.max(
                0,
                laneInnerR + effectiveMultiLaneSlotDepth - config.slotClearance,
              ).toFixed(3),
            )
          : 0;
      const laneClampedTabW = Math.min(config.labelTabWidth, laneDivWidth * 0.6);
      const laneLabelTabOffsetX = Number(
        Math.min(1.5, Math.max(0, (laneDivWidth - laneClampedTabW) / 2)).toFixed(3),
      );
      const laneScoopR = fingerScoopEnabled
        ? Number(
            Math.max(
              3.0,
              Math.min(config.scoopRadius ?? 12, laneW * 0.42, maxScoopDepth),
            ).toFixed(3),
          )
        : 0;

      lanes.push({
        index: i,
        centerX,
        innerWidth: Number(laneW.toFixed(3)),
        effectiveInnerBottomRadius: laneInnerR,
        effectiveSlotDepth: effectiveMultiLaneSlotDepth,
        dividerWidth: laneDivWidth,
        dividerBottomRadius: laneDivBotR,
        labelFaceWidth: laneDivWidth,
        labelTabOffsetX: laneLabelTabOffsetX,
        scoopRadius: laneScoopR,
      });
    }

    dividerWidth = lanes[0].dividerWidth;
    dividerBottomRadius = lanes[0].dividerBottomRadius;
    labelTabOffsetX = lanes[0].labelTabOffsetX;
    labelFaceWidth = lanes[0].labelFaceWidth;
  }

  const hasDistinctLaneWidths =
    new Set(lanes.map((l) => Math.round(l.dividerWidth * 10))).size > 1;
  const scoopRadius = fingerScoopEnabled ? lanes[0].scoopRadius : 0;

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
    effectiveInnerBottomRadius > 0.2 ||
    !hasFrontCap ||
    !hasBackCap ||
    effectiveLaneCount > 1 ||
    fingerScoopEnabled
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
  let activeYFrontInterlock = hasYInterlock && hasFrontCap && dovetailEnabled;
  let activeYBackInterlock = hasYInterlock && hasBackCap && dovetailEnabled;

  // Y-interlock + Finger Scoop collision guard
  if (
    fingerScoopEnabled &&
    (activeYFrontInterlock || activeYBackInterlock) &&
    lanes.some(
      (lane) =>
        Math.abs(lane.centerX) <
        lane.scoopRadius + DOVETAIL_HEAD_W / 2 + config.interlockTolerance,
    )
  ) {
    activeYFrontInterlock = false;
    activeYBackInterlock = false;
    warnings.push(
      'Y-axis dovetail interlocks suppressed on scooped end walls to avoid colliding with center finger scoop.',
    );
  }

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

  const dims: ComputedDimensions = {
    outerWidth: Number(outerWidth.toFixed(3)),
    outerLength: Number(outerLength.toFixed(3)),
    outerHeight: Number(outerHeight.toFixed(3)),
    totalHeight,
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
    laneCount: effectiveLaneCount,
    effectiveLaneDividerThickness,
    lanes,
    hasDistinctLaneWidths,
    stackingLipEnabled,
    stackingLipHeight,
    hasFrontLip,
    hasBackLip,
    hasSideLips,
    fingerScoopEnabled,
    scoopRadius,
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
    labelFaceWidth,
    labelFaceSlantH,
    labelBendZ,
    footCells,
    magnetPositions,
    effectiveMagnetDepth,
    effectiveMagnetDiameter,
    warnings,
  };

  // Pure build-plate check appended during construction (no downstream side effects)
  const bedFit = computeBedFit(config, dims);
  if (bedFit.enabled && bedFit.overflowsBed) {
    if (bedFit.fitsRotated) {
      warnings.push(
        `Part (${bedFit.partWidthMm.toFixed(1)}×${bedFit.partDepthMm.toFixed(1)}mm) exceeds ${bedFit.bedWidthMm}×${bedFit.bedDepthMm}mm bed orientation — rotate 90° on build plate to fit.`,
      );
    } else {
      warnings.push(
        `Part (${bedFit.partWidthMm.toFixed(1)}×${bedFit.partDepthMm.toFixed(1)}mm) exceeds ${bedFit.bedWidthMm}×${bedFit.bedDepthMm}mm build plate — use Split for Build Plate.`,
      );
    }
  }

  return dims;
}

/**
 * Computes a centered (0, 0) batch divider plate layout, grouping distinct lane
 * widths into separate blocks when multi-lane custom widths differ.
 */
export function computeDividerPlateLayout(
  config: GeneratorConfig,
  dims: ComputedDimensions,
): DividerPlateLayout {
  const labels = config.labels.length > 0 ? config.labels : ['1.0'];
  const cols = Math.max(1, config.plateColumns);
  const plateSpacing = Math.max(0, config.plateSpacing);
  const dividerHeight = dims.dividerHeight;

  const angleRad =
    (Math.max(10, Math.min(65, config.labelAngleDeg)) * Math.PI) / 180;
  const yRun =
    config.dividerStyle === 'stepped-label'
      ? Math.max(1.5, dividerHeight - dims.labelBendZ) * Math.tan(angleRad)
      : 0;
  const stepY = dividerHeight + Math.max(8, yRun) + plateSpacing;

  // Deduplicate distinct lane specs by 0.1mm dividerWidth
  const seenKeys = new Set<number>();
  const distinctLanes: LaneSpec[] = [];
  for (const lane of dims.lanes) {
    const key = Math.round(lane.dividerWidth * 10);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      distinctLanes.push(lane);
    }
  }
  if (distinctLanes.length === 0) {
    distinctLanes.push({
      index: 0,
      centerX: 0,
      innerWidth: dims.innerWidth,
      effectiveInnerBottomRadius: dims.effectiveInnerBottomRadius,
      effectiveSlotDepth: dims.effectiveSlotDepth,
      dividerWidth: dims.dividerWidth,
      dividerBottomRadius: dims.dividerBottomRadius,
      labelFaceWidth: dims.labelFaceWidth,
      labelTabOffsetX: dims.labelTabOffsetX,
      scoopRadius: dims.scoopRadius,
    });
  }

  const rawItems: DividerPlateItem[] = [];
  const multipleLanes = distinctLanes.length > 1;
  let cursorTopY = 0;

  for (let g = 0; g < distinctLanes.length; g++) {
    const lane = distinctLanes[g];
    const stepX = lane.dividerWidth + plateSpacing;
    const rowsInGroup = Math.ceil(labels.length / cols);
    const groupRow0Y = cursorTopY - dividerHeight / 2;

    for (let i = 0; i < labels.length; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      rawItems.push({
        index: rawItems.length,
        label: labels[i],
        x: col * stepX,
        y: groupRow0Y - row * stepY,
        laneIndex: lane.index,
        laneLabel: multipleLanes ? `L${lane.index + 1}` : undefined,
        dividerWidth: lane.dividerWidth,
        dividerBottomRadius: lane.dividerBottomRadius,
        lane,
      });
    }

    const groupBottomY = groupRow0Y - (rowsInGroup - 1) * stepY - dividerHeight / 2;
    cursorTopY = groupBottomY - plateSpacing;
  }

  if (rawItems.length === 0) {
    return {
      items: [],
      distinctLaneIndices: distinctLanes.map((l) => l.index),
      widthMm: 0,
      depthMm: 0,
    };
  }

  const minX = Math.min(...rawItems.map((it) => it.x - it.dividerWidth / 2));
  const maxX = Math.max(...rawItems.map((it) => it.x + it.dividerWidth / 2));
  const minY = Math.min(...rawItems.map((it) => it.y - dividerHeight / 2));
  const maxY = Math.max(...rawItems.map((it) => it.y + dividerHeight / 2));

  const widthMm = Number((maxX - minX).toFixed(3));
  const depthMm = Number((maxY - minY).toFixed(3));
  const shiftX = -(minX + maxX) / 2;
  const shiftY = -(minY + maxY) / 2;

  const items = rawItems.map((it) => ({
    ...it,
    x: Number((it.x + shiftX).toFixed(3)),
    y: Number((it.y + shiftY).toFixed(3)),
  }));

  return {
    items,
    distinctLaneIndices: distinctLanes.map((l) => l.index),
    widthMm,
    depthMm,
  };
}

export function getEffectiveBedSize(config: GeneratorConfig): BedSize | null {
  const preset = config.printerBedPreset ?? 'none';
  if (preset === 'none') return null;
  if (preset === 'custom') {
    const spec = PRINTER_BED_PRESETS.custom;
    return {
      preset: 'custom',
      widthMm: Math.max(20, config.bedWidthMm || spec.widthMm),
      depthMm: Math.max(20, config.bedDepthMm || spec.depthMm),
    };
  }
  const spec = PRINTER_BED_PRESETS[preset];
  return {
    preset,
    widthMm: spec.widthMm,
    depthMm: spec.depthMm,
  };
}

/**
 * Pure build-plate fit check; never mutates `dims.warnings`.
 */
export function computeBedFit(
  config: GeneratorConfig,
  dims: ComputedDimensions,
): BedFitResult {
  let partWidthMm: number;
  let partDepthMm: number;

  if (config.partMode === 'divider') {
    const rise = Math.max(1.5, dims.dividerHeight - dims.labelBendZ);
    const angleRad =
      (Math.max(10, Math.min(65, config.labelAngleDeg)) * Math.PI) / 180;
    const yRun =
      config.dividerStyle === 'stepped-label' ? rise * Math.tan(angleRad) : 0;
    partWidthMm = dims.dividerWidth;
    partDepthMm = dims.dividerHeight + yRun;
  } else if (config.partMode === 'divider-plate') {
    const plate = computeDividerPlateLayout(config, dims);
    partWidthMm = plate.widthMm;
    partDepthMm = plate.depthMm;
  } else {
    partWidthMm =
      dims.outerWidth + (dims.hasXInterlock ? DOVETAIL_DEPTH : 0);
    partDepthMm =
      dims.outerLength + (dims.hasYBackInterlock ? DOVETAIL_DEPTH : 0);
  }

  partWidthMm = Number(partWidthMm.toFixed(3));
  partDepthMm = Number(partDepthMm.toFixed(3));

  const bed = getEffectiveBedSize(config);
  if (!bed) {
    return {
      enabled: false,
      bedWidthMm: 0,
      bedDepthMm: 0,
      partWidthMm,
      partDepthMm,
      fitsDirect: true,
      fitsRotated: false,
      overflowsBed: false,
      needsSplit: false,
      marginXMm: 0,
      marginYMm: 0,
    };
  }

  const fitsDirect =
    partWidthMm <= bed.widthMm + 1e-6 && partDepthMm <= bed.depthMm + 1e-6;
  const fitsRotated =
    !fitsDirect &&
    partWidthMm <= bed.depthMm + 1e-6 &&
    partDepthMm <= bed.widthMm + 1e-6;
  const overflowsBed = !fitsDirect;
  const needsSplit = !fitsDirect && !fitsRotated;

  return {
    enabled: true,
    bedWidthMm: bed.widthMm,
    bedDepthMm: bed.depthMm,
    partWidthMm,
    partDepthMm,
    fitsDirect,
    fitsRotated,
    overflowsBed,
    needsSplit,
    marginXMm: Number((bed.widthMm - partWidthMm).toFixed(2)),
    marginYMm: Number((bed.depthMm - partDepthMm).toFixed(2)),
  };
}

const STANDARD_WIDTH_ENTRIES = Object.entries(WIDTH_MODE_UNITS) as Array<
  [Exclude<WidthMode, 'custom'>, number]
>;

export function computeSplitSegments(
  config: GeneratorConfig,
  maxBedWidthMm: number,
  maxBedDepthMm: number,
): SplitTraySegment[] {
  const dims = computeDimensions(config);
  const bedW =
    Number.isFinite(maxBedWidthMm) && maxBedWidthMm > 0
      ? maxBedWidthMm
      : Infinity;
  const bedD =
    Number.isFinite(maxBedDepthMm) && maxBedDepthMm > 0
      ? maxBedDepthMm
      : Infinity;

  const xDovetailAllowance = dims.hasXInterlock ? DOVETAIL_DEPTH : 0;
  const yDovetailAllowance = dims.hasYBackInterlock ? DOVETAIL_DEPTH : 0;

  // 1. Y-slices along tray length
  interface YSlice {
    lengthMode: 'units' | 'custom';
    lengthUnits: number | null;
    lengthMm: number;
    endCaps: EndCapMode;
    role: 'front' | 'middle' | 'back' | 'single';
  }

  const ySlices: YSlice[] = [];
  if (dims.outerLength + yDovetailAllowance > bedD && Number.isFinite(bedD)) {
    const effectiveBedD = Math.max(25, bedD - yDovetailAllowance);
    const chunkLengths: Array<{ units: number | null; mm: number }> = [];
    if (config.lengthMode === 'units') {
      const maxUnitsPerSeg = Math.max(
        1,
        Math.floor((effectiveBedD + config.gridClearance) / GRIDFINITY_UNIT),
      );
      let rem = Math.max(1, Math.round(config.lengthUnits));
      while (rem > 0) {
        const take = Math.min(rem, maxUnitsPerSeg);
        chunkLengths.push({
          units: take,
          mm: Number(
            Math.max(25, take * GRIDFINITY_UNIT - config.gridClearance).toFixed(2),
          ),
        });
        rem -= take;
      }
    } else {
      const segCount = Math.max(
        1,
        Math.ceil(dims.outerLength / Math.max(25, effectiveBedD - 2)),
      );
      const chunkMm = Number((dims.outerLength / segCount).toFixed(2));
      for (let i = 0; i < segCount; i++) {
        chunkLengths.push({ units: null, mm: chunkMm });
      }
    }

    const n = chunkLengths.length;
    for (let i = 0; i < n; i++) {
      let endCaps: EndCapMode;
      if (config.endCaps === 'both') {
        endCaps =
          n === 1 ? 'both' : i === 0 ? 'front' : i === n - 1 ? 'back' : 'none';
      } else if (config.endCaps === 'front') {
        endCaps = i === 0 ? 'front' : 'none';
      } else if (config.endCaps === 'back') {
        endCaps = i === n - 1 ? 'back' : 'none';
      } else {
        endCaps = 'none';
      }

      const role: YSlice['role'] =
        n === 1 ? 'single' : i === 0 ? 'front' : i === n - 1 ? 'back' : 'middle';

      ySlices.push({
        lengthMode: config.lengthMode,
        lengthUnits: chunkLengths[i].units,
        lengthMm: chunkLengths[i].mm,
        endCaps,
        role,
      });
    }
  } else {
    ySlices.push({
      lengthMode: config.lengthMode,
      lengthUnits: config.lengthMode === 'units' ? config.lengthUnits : null,
      lengthMm: dims.outerLength,
      endCaps: config.endCaps,
      role: 'single',
    });
  }

  // 2. X-slices across multi-lane groups (only when overflowing width and not fitting rotated)
  interface XSlice {
    startLane: number;
    endLane: number;
    widthMode: WidthMode;
    customWidthMm: number;
    laneCount: number;
    laneMode: 'uniform' | 'custom';
    customLaneWidthsMm: number[];
  }

  const fitsRotatedFull =
    dims.outerWidth + xDovetailAllowance <= bedD + 1e-6 &&
    dims.outerLength + yDovetailAllowance <= bedW + 1e-6;
  const xSlices: XSlice[] = [];

  if (
    dims.outerWidth + xDovetailAllowance > bedW &&
    dims.lanes.length > 1 &&
    Number.isFinite(bedW) &&
    !fitsRotatedFull
  ) {
    let cursor = 0;
    while (cursor < dims.lanes.length) {
      let endIdx = cursor;
      while (endIdx + 1 < dims.lanes.length) {
        const nextK = endIdx + 1 - cursor + 1;
        const nextSum = dims.lanes
          .slice(cursor, endIdx + 2)
          .reduce((acc, l) => acc + l.innerWidth, 0);
        const nextW =
          2 * dims.effectiveWallX +
          nextSum +
          (nextK - 1) * dims.effectiveLaneDividerThickness;
        if (nextW + xDovetailAllowance <= bedW + 1e-6) {
          endIdx++;
        } else {
          break;
        }
      }

      const sliceLanes = dims.lanes.slice(cursor, endIdx + 1);
      const k = sliceLanes.length;
      const sumLaneW = sliceLanes.reduce((acc, l) => acc + l.innerWidth, 0);
      const sliceW = Number(
        (
          2 * dims.effectiveWallX +
          sumLaneW +
          (k - 1) * dims.effectiveLaneDividerThickness
        ).toFixed(2),
      );

      let matchedMode: WidthMode = 'custom';
      for (const [mode, u] of STANDARD_WIDTH_ENTRIES) {
        const stdW = u * GRIDFINITY_UNIT - config.gridClearance;
        if (Math.abs(sliceW - stdW) <= 0.15) {
          matchedMode = mode;
          break;
        }
      }

      xSlices.push({
        startLane: cursor,
        endLane: endIdx,
        widthMode: matchedMode,
        customWidthMm: sliceW,
        laneCount: k,
        laneMode: k > 1 ? 'custom' : 'uniform',
        customLaneWidthsMm:
          k > 1 ? sliceLanes.map((l) => Number(l.innerWidth.toFixed(2))) : [],
      });
      cursor = endIdx + 1;
    }
  } else {
    xSlices.push({
      startLane: 0,
      endLane: dims.lanes.length - 1,
      widthMode: config.widthMode,
      customWidthMm: config.customWidthMm,
      laneCount: config.laneCount,
      laneMode: config.laneMode,
      customLaneWidthsMm: [...config.customLaneWidthsMm],
    });
  }

  // 3. Cartesian composition (X × Y)
  const endCapTag = (ec: EndCapMode): string =>
    ec === 'both'
      ? 'Closed'
      : ec === 'front'
        ? 'Front'
        : ec === 'back'
          ? 'Back'
          : 'Open';

  const segments: SplitTraySegment[] = [];
  for (let xi = 0; xi < xSlices.length; xi++) {
    const xs = xSlices[xi];
    for (let yi = 0; yi < ySlices.length; yi++) {
      const ys = ySlices[yi];
      const idx = segments.length;
      const segConfig: GeneratorConfig = {
        ...config,
        widthMode: xs.widthMode,
        customWidthMm: xs.customWidthMm,
        laneCount: xs.laneCount,
        laneMode: xs.laneMode,
        customLaneWidthsMm: xs.customLaneWidthsMm,
        lengthMode: ys.lengthMode,
        lengthUnits: ys.lengthUnits ?? config.lengthUnits,
        customLengthMm: ys.lengthMm,
        endCaps: ys.endCaps,
      };

      const segDims = computeDimensions(segConfig);
      const segW =
        segDims.outerWidth + (segDims.hasXInterlock ? DOVETAIL_DEPTH : 0);
      const segL =
        segDims.outerLength + (segDims.hasYBackInterlock ? DOVETAIL_DEPTH : 0);
      const fitsBed =
        !Number.isFinite(bedW) || !Number.isFinite(bedD)
          ? true
          : (segW <= bedW + 1e-6 && segL <= bedD + 1e-6) ||
            (segW <= bedD + 1e-6 && segL <= bedW + 1e-6);

      const yTag = endCapTag(ys.endCaps);
      const label =
        xSlices.length === 1
          ? `Seg ${idx + 1} (${yTag})`
          : `Col ${xi + 1} · Seg ${yi + 1} (${yTag})`;

      segments.push({
        index: idx,
        label,
        role: ys.role,
        lengthUnits: ys.lengthUnits,
        lengthMm: ys.lengthMm,
        endCaps: ys.endCaps,
        laneSlice:
          xSlices.length > 1
            ? { startLane: xs.startLane, endLane: xs.endLane }
            : undefined,
        config: segConfig,
        fitsBed,
      });
    }
  }

  return segments;
}

export function solveDrawerLayout(
  input: DrawerLayoutInput,
  baseConfig: GeneratorConfig = DEFAULT_CONFIG,
): DrawerLayoutPlan {
  const clearance = Math.max(0, input.gridClearance ?? 0.5);
  const cols = Math.max(0, Math.floor(input.drawerWidthMm / GRIDFINITY_UNIT));
  const rows = Math.max(0, Math.floor(input.drawerDepthMm / GRIDFINITY_UNIT));

  if (cols === 0 || (rows === 0 && input.drawerDepthMm < 25 + clearance)) {
    return {
      cols,
      rows,
      usedWidthUnits: 0,
      remainingWidthMm: Number(input.drawerWidthMm.toFixed(2)),
      remainingDepthMm: Number(input.drawerDepthMm.toFixed(2)),
      suggestedFillerWidthMm: null,
      columns: [],
      note: 'Drawer interior is too small (<42mm width or <25mm depth) for a tray.',
    };
  }

  const prefs: Array<Exclude<WidthMode, 'custom'>> =
    input.preferredWidths.length > 0 ? input.preferredWidths : ['1U'];
  const fallbackOrder: Array<Exclude<WidthMode, 'custom'>> = [
    '1U',
    '0.75U',
    '0.5U',
  ];

  let remUnits = cols;
  let prefCursor = 0;
  const chosenModes: Array<Exclude<WidthMode, 'custom'>> = [];

  while (remUnits >= 0.5 - 1e-6) {
    let picked: Exclude<WidthMode, 'custom'> | null = null;
    for (let attempt = 0; attempt < prefs.length; attempt++) {
      const cand = prefs[(prefCursor + attempt) % prefs.length];
      const u = WIDTH_MODE_UNITS[cand];
      if (u <= remUnits + 1e-6) {
        picked = cand;
        prefCursor = (prefCursor + attempt + 1) % prefs.length;
        break;
      }
    }
    if (!picked) {
      for (const fb of fallbackOrder) {
        if (WIDTH_MODE_UNITS[fb] <= remUnits + 1e-6) {
          picked = fb;
          break;
        }
      }
    }
    if (!picked) break;
    chosenModes.push(picked);
    remUnits = Number((remUnits - WIDTH_MODE_UNITS[picked]).toFixed(6));
  }

  const usedWidthUnits = Number((cols - remUnits).toFixed(4));
  const remainingWidthMm = Number(
    (input.drawerWidthMm - usedWidthUnits * GRIDFINITY_UNIT).toFixed(2),
  );
  const customLen = Number((input.drawerDepthMm - clearance).toFixed(1));
  const remainingDepthMm =
    rows > 0
      ? Number((input.drawerDepthMm - rows * GRIDFINITY_UNIT).toFixed(2))
      : Number(
          (
            input.drawerDepthMm -
            (input.drawerDepthMm >= 25 + clearance ? input.drawerDepthMm : 0)
          ).toFixed(2),
        );
  const suggestedFillerWidthMm =
    remainingWidthMm - clearance >= 15
      ? Number((remainingWidthMm - clearance).toFixed(1))
      : null;

  const bedW = input.maxBedWidthMm ?? Infinity;
  const bedD = input.maxBedDepthMm ?? Infinity;

  const columns: DrawerColumnPlan[] = chosenModes.map((widthMode, idx) => {
    const units = WIDTH_MODE_UNITS[widthMode];
    const widthMm = Number(
      Math.max(15, units * GRIDFINITY_UNIT - clearance).toFixed(2),
    );
    const baseColConfig: GeneratorConfig = {
      ...baseConfig,
      partMode: 'tray',
      widthMode,
      lengthMode: rows > 0 ? 'units' : 'custom',
      lengthUnits: Math.max(1, rows),
      customLengthMm: rows > 0 ? baseConfig.customLengthMm : customLen,
      endCaps: 'both',
      gridClearance: clearance,
      laneCount: 1,
      laneMode: 'uniform',
      customLaneWidthsMm: [],
    };
    return {
      index: idx,
      widthMode,
      widthUnits: units,
      widthMm,
      isFiller: false,
      segments: computeSplitSegments(baseColConfig, bedW, bedD),
    };
  });

  if (suggestedFillerWidthMm !== null) {
    const fillerWidthMm = Math.min(250, suggestedFillerWidthMm);
    const fillerConfig: GeneratorConfig = {
      ...baseConfig,
      partMode: 'tray',
      widthMode: 'custom',
      customWidthMm: fillerWidthMm,
      baseMode: 'flat-bottom',
      enableStackingLip: false,
      lengthMode: rows > 0 ? 'units' : 'custom',
      lengthUnits: Math.max(1, rows),
      customLengthMm: rows > 0 ? baseConfig.customLengthMm : customLen,
      endCaps: 'both',
      gridClearance: clearance,
      laneCount: 1,
      laneMode: 'uniform',
      customLaneWidthsMm: [],
    };
    columns.push({
      index: columns.length,
      widthMode: 'custom',
      widthUnits: null,
      widthMm: fillerWidthMm,
      isFiller: true,
      segments: computeSplitSegments(fillerConfig, bedW, bedD),
    });
  }

  const note =
    rows === 0
      ? `Drawer depth <42mm: using custom-length tray (${customLen}mm).`
      : undefined;

  return {
    cols,
    rows,
    usedWidthUnits,
    remainingWidthMm,
    remainingDepthMm,
    suggestedFillerWidthMm,
    columns,
    note,
  };
}

function roundedRectArea(w: number, l: number, r: number): number {
  const safeR = Math.max(0, Math.min(r, w / 2, l / 2));
  return Math.max(0, w * l - (4 - Math.PI) * safeR * safeR);
}

/**
 * Analytical solid volume (cm³) and estimated filament mass (g) for the
 * current partMode, multi-lane configuration, stacking lip, and infill/density.
 */
export function computeVolumeEstimate(
  config: GeneratorConfig,
  dims: ComputedDimensions = computeDimensions(config),
): VolumeEstimate {
  const isGridfinity = config.baseMode !== 'flat-bottom';
  let trayVolMm3 = 0;

  if (isGridfinity) {
    for (const cell of dims.footCells) {
      const aBot = roundedRectArea(
        Math.max(2, cell.width - 2 * GRIDFINITY_FOOT_INSET),
        Math.max(2, cell.length - 2 * GRIDFINITY_FOOT_INSET),
        Math.max(0.4, cell.cornerRadius - GRIDFINITY_FOOT_INSET),
      );
      const midInset = GRIDFINITY_FOOT_INSET - GRIDFINITY_FOOT_CHAMFER_BOT;
      const aMid = roundedRectArea(
        Math.max(2, cell.width - 2 * midInset),
        Math.max(2, cell.length - 2 * midInset),
        Math.max(0.4, cell.cornerRadius - midInset),
      );
      const aTop = roundedRectArea(cell.width, cell.length, cell.cornerRadius);

      trayVolMm3 +=
        (GRIDFINITY_FOOT_CHAMFER_BOT * (aBot + aMid + Math.sqrt(aBot * aMid))) /
          3 +
        GRIDFINITY_FOOT_VERTICAL * aMid +
        (GRIDFINITY_FOOT_CHAMFER_TOP * (aMid + aTop + Math.sqrt(aMid * aTop))) /
          3;
    }

    if (config.enableMagnets && dims.effectiveMagnetDepth > 0) {
      const magR = dims.effectiveMagnetDiameter / 2;
      trayVolMm3 -=
        dims.magnetPositions.length *
        Math.PI *
        magR *
        magR *
        dims.effectiveMagnetDepth;
    }

    trayVolMm3 +=
      Math.max(0, dims.outerHeight - GRIDFINITY_FOOT_HEIGHT) *
      roundedRectArea(
        dims.outerWidth,
        dims.outerLength,
        dims.effectiveOuterCornerRadius,
      );
  } else {
    const rBot = dims.effectiveBottomRounding;
    if (rBot > 0.05) {
      const aBot = roundedRectArea(
        Math.max(4, dims.outerWidth - 2 * rBot),
        Math.max(4, dims.outerLength - 2 * rBot),
        Math.max(0.4, dims.effectiveOuterCornerRadius - rBot),
      );
      const aTop = roundedRectArea(
        dims.outerWidth,
        dims.outerLength,
        dims.effectiveOuterCornerRadius,
      );
      trayVolMm3 +=
        (rBot * (aBot + aTop + Math.sqrt(aBot * aTop))) / 3 +
        Math.max(0, dims.outerHeight - rBot) * aTop;
    } else {
      trayVolMm3 +=
        dims.outerHeight *
        roundedRectArea(
          dims.outerWidth,
          dims.outerLength,
          dims.effectiveOuterCornerRadius,
        );
    }
  }

  // Subtract each lane's channel cavity and divider slot grooves
  const hasYInterlock = dims.hasYFrontInterlock || dims.hasYBackInterlock;
  const effectiveWallY =
    Math.max(1.2, config.wallThickness) +
    (hasYInterlock ? DOVETAIL_WALL_ALLOWANCE : 0);

  for (const lane of dims.lanes) {
    const r = lane.effectiveInnerBottomRadius;
    const troughDepth = Math.max(0, dims.outerHeight - dims.troughBottomZ);
    const laneSectionArea = Math.max(
      0,
      lane.innerWidth * troughDepth - (2 - Math.PI / 2) * r * r,
    );
    trayVolMm3 -= dims.cavityLength * laneSectionArea;

    if (dims.slotCount > 0) {
      if (r > 0.2) {
        const grooveW = lane.innerWidth + 2 * lane.effectiveSlotDepth;
        const grooveDepth = Math.max(0, dims.outerHeight - dims.slotBottomZ);
        const grooveR = r + lane.effectiveSlotDepth;
        const grooveArea = Math.max(
          0,
          grooveW * grooveDepth - (2 - Math.PI / 2) * grooveR * grooveR,
        );
        const extraArea = Math.max(0, grooveArea - laneSectionArea);
        trayVolMm3 -= dims.slotCount * dims.slotWidth * extraArea;
      } else {
        trayVolMm3 -=
          dims.slotCount *
          2 *
          lane.effectiveSlotDepth *
          dims.slotWidth *
          Math.max(0, dims.outerHeight - dims.slotBottomZ);
      }
    }

    if (dims.fingerScoopEnabled && lane.scoopRadius > 0) {
      const scoopedEnds =
        (dims.hasFrontCap ? 1 : 0) + (dims.hasBackCap ? 1 : 0);
      trayVolMm3 -=
        scoopedEnds *
        0.5 *
        Math.PI *
        lane.scoopRadius *
        lane.scoopRadius *
        effectiveWallY;
    }
  }

  // Add active stacking lip volume (cross-section area = 7.0375 mm²)
  if (dims.stackingLipEnabled) {
    const activeLipLength =
      (dims.hasSideLips ? 2 * dims.outerLength : 0) +
      (dims.hasFrontLip ? Math.max(0, dims.outerWidth - 5.2) : 0) +
      (dims.hasBackLip ? Math.max(0, dims.outerWidth - 5.2) : 0);
    trayVolMm3 += activeLipLength * 7.0375;
  }

  const singleDividerVolMm3 = (lane: LaneSpec): number => {
    const t = Math.max(0.8, config.dividerThickness);
    const stemH =
      config.dividerStyle === 'stepped-label'
        ? dims.labelBendZ
        : dims.dividerHeight;
    const rBot = Math.min(
      lane.dividerBottomRadius,
      lane.dividerWidth / 2 - 0.1,
      stemH - 0.5,
    );
    const stemArea =
      lane.dividerWidth * stemH -
      (rBot > 0.2 ? (2 - Math.PI / 2) * rBot * rBot : 0);
    let divVol = stemArea * t;

    if (config.dividerStyle === 'stepped-label') {
      const rise = Math.max(1.5, dims.dividerHeight - dims.labelBendZ);
      divVol += t * rise * lane.dividerWidth;
    } else if (config.dividerStyle === 'cradle-v') {
      const notchW = Math.max(4, lane.dividerWidth * 0.65);
      const notchD = Math.min(7, dims.dividerHeight * 0.42);
      divVol -= 0.5 * notchW * notchD * t;
    }
    return Math.max(0, divVol);
  };

  const trayVolumeCm3 = Number((Math.max(0, trayVolMm3) / 1000).toFixed(2));
  let dividersVolMm3 = 0;
  if (config.partMode === 'assembly') {
    const nShow = Math.min(config.previewDividerCount, dims.slotCount);
    const perRowVol = dims.lanes.reduce(
      (acc, lane) => acc + singleDividerVolMm3(lane),
      0,
    );
    dividersVolMm3 = nShow * perRowVol;
  } else if (config.partMode === 'divider') {
    dividersVolMm3 = singleDividerVolMm3(dims.lanes[0]);
  } else if (config.partMode === 'divider-plate') {
    const plate = computeDividerPlateLayout(config, dims);
    dividersVolMm3 = plate.items.reduce(
      (acc, item) => acc + singleDividerVolMm3(item.lane),
      0,
    );
  }

  const dividersVolumeCm3 = Number((dividersVolMm3 / 1000).toFixed(2));
  const volumeCm3 =
    config.partMode === 'tray'
      ? trayVolumeCm3
      : config.partMode === 'assembly'
        ? Number((trayVolumeCm3 + dividersVolumeCm3).toFixed(2))
        : dividersVolumeCm3;

  const infill = Math.max(5, Math.min(100, config.infillPercent ?? 15));
  const density = Math.max(0.1, config.materialDensity ?? 1.24);
  const effectiveFill = 0.65 + 0.35 * (infill / 100);
  const massGrams = Number((volumeCm3 * effectiveFill * density).toFixed(1));

  return {
    volumeCm3,
    massGrams,
    trayVolumeCm3,
    dividersVolumeCm3,
  };
}

/**
 * Compute an auto-fitted font size (mm) so labels of varying lengths fit
 * within the angled divider face without overflowing horizontally or vertically.
 */
export function computeAutoFitFontSize(
  label: string,
  faceWidth: number,
  faceSlantH: number,
  maxFontMm = 4.2,
): number {
  const trimmed = label.trim();
  const len = Math.max(1, trimmed.length);
  const availW = Math.max(3.5, faceWidth - 3.0);
  const availH = Math.max(2.0, faceSlantH * 0.65);
  const maxByWidth = availW / (len * 0.64);
  return Number(Math.max(1.6, Math.min(maxFontMm, maxByWidth, availH)).toFixed(2));
}
