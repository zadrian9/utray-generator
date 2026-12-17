import {
  draw,
  drawCircle,
  drawRoundedRectangle,
  makeCompound,
  type Shape3D,
  type Sketch,
} from 'replicad';
import type { GeneratorConfig } from '../types/config';
import {
  computeDimensions,
  DOVETAIL_DEPTH,
  DOVETAIL_HEAD_W,
  DOVETAIL_NECK_W,
  GRIDFINITY_FOOT_CHAMFER_BOT,
  GRIDFINITY_FOOT_HEIGHT,
  GRIDFINITY_FOOT_INSET,
  GRIDFINITY_FOOT_VERTICAL,
  type ComputedDimensions,
  type FootCell,
} from './dimensions';

function buildFootCellBrep(cell: FootCell): Shape3D {
  const wBot = Math.max(2, cell.width - 2 * GRIDFINITY_FOOT_INSET);
  const lBot = Math.max(2, cell.length - 2 * GRIDFINITY_FOOT_INSET);
  const rBot = Math.max(0.4, cell.cornerRadius - GRIDFINITY_FOOT_INSET);

  const midInset = GRIDFINITY_FOOT_INSET - GRIDFINITY_FOOT_CHAMFER_BOT; // 2.15mm
  const wMid = Math.max(2, cell.width - 2 * midInset);
  const lMid = Math.max(2, cell.length - 2 * midInset);
  const rMid = Math.max(0.4, cell.cornerRadius - midInset);

  const z1 = GRIDFINITY_FOOT_CHAMFER_BOT; // 0.8
  const z2 = z1 + GRIDFINITY_FOOT_VERTICAL; // 2.6
  const z3 = GRIDFINITY_FOOT_HEIGHT; // 4.75

  const s0 = drawRoundedRectangle(wBot, lBot, rBot).sketchOnPlane('XY', 0) as Sketch;
  const s1 = drawRoundedRectangle(wMid, lMid, rMid).sketchOnPlane('XY', z1) as Sketch;
  const s2 = drawRoundedRectangle(wMid, lMid, rMid).sketchOnPlane('XY', z2) as Sketch;
  // Slightly overlap +0.05 into upper body for clean fuse
  const s3 = drawRoundedRectangle(cell.width, cell.length, cell.cornerRadius).sketchOnPlane(
    'XY',
    z3 + 0.05,
  ) as Sketch;

  const foot = s0.loftWith([s1, s2, s3], { ruled: true });
  return foot.translate(cell.cx, cell.cy, 0) as Shape3D;
}

function makeDovetailSolid(
  height: number,
  depth: number,
  neckW: number,
  headW: number,
  tol = 0,
): Shape3D {
  const d = depth + tol;
  const nw = neckW + tol * 2;
  const hw = headW + tol * 2;
  return draw([-nw / 2, -0.3])
    .lineTo([nw / 2, -0.3])
    .lineTo([hw / 2, d])
    .lineTo([-hw / 2, d])
    .close()
    .sketchOnPlane('XY', 0)
    .extrude(height) as Shape3D;
}

function makeUTroughCutter(
  w: number,
  zBottom: number,
  zTop: number,
  r: number,
  yLength: number,
): Shape3D {
  const safeR = Math.max(0.2, Math.min(r, w / 2 - 0.05));
  const totalH = Math.max(safeR * 2 + 0.5, zTop - zBottom + safeR + 2.0);
  const centerZ = zBottom + totalH / 2;
  return drawRoundedRectangle(w, totalH, safeR)
    .translate(0, centerZ)
    .sketchOnPlane('XZ', -yLength / 2)
    .extrude(yLength) as Shape3D;
}

function makeStarMagnetCutter(
  diameter: number,
  depth: number,
  points = 6,
): Shape3D {
  const rIn = diameter / 2;
  const rOut = rIn + 0.45;
  const total = points * 2;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < total; i++) {
    const a = (i * Math.PI) / points;
    const r = i % 2 === 0 ? rOut : rIn;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const pen = draw(pts[0]);
  for (let i = 1; i < pts.length; i++) {
    pen.lineTo(pts[i]);
  }
  return pen
    .close()
    .sketchOnPlane('XY', -0.2)
    .extrude(depth + 0.2) as Shape3D;
}

export function buildTrayBrep(
  config: GeneratorConfig,
  dims: ComputedDimensions = computeDimensions(config),
): Shape3D {
  const isGridfinity = config.baseMode !== 'flat-bottom';
  const upperCornerR = dims.effectiveOuterCornerRadius;
  let body: Shape3D;

  if (isGridfinity) {
    // Upper tray body from Z = 4.75mm to outerHeight
    const upperH = Math.max(2, dims.outerHeight - GRIDFINITY_FOOT_HEIGHT);
    body = drawRoundedRectangle(
      dims.outerWidth,
      dims.outerLength,
      upperCornerR,
    )
      .sketchOnPlane('XY', GRIDFINITY_FOOT_HEIGHT)
      .extrude(upperH) as Shape3D;

    // Fuse each Gridfinity foot cell (keeps standard 3.75mm Gridfinity foot radius)
    for (const cell of dims.footCells) {
      const foot = buildFootCellBrep(cell);
      body = body.fuse(foot);
      foot.delete();
    }
  } else {
    // Flat-bottom body with optional bottom edge rounding
    const rBot = dims.effectiveBottomRounding;
    if (rBot > 0.05) {
      const s0 = drawRoundedRectangle(
        Math.max(4, dims.outerWidth - 2 * rBot),
        Math.max(4, dims.outerLength - 2 * rBot),
        Math.max(0.4, upperCornerR - rBot),
      ).sketchOnPlane('XY', 0) as Sketch;
      const s1 = drawRoundedRectangle(
        dims.outerWidth,
        dims.outerLength,
        upperCornerR,
      ).sketchOnPlane('XY', rBot + 0.05) as Sketch;
      const bevel = s0.loftWith(s1, { ruled: true });

      const upper = drawRoundedRectangle(
        dims.outerWidth,
        dims.outerLength,
        upperCornerR,
      )
        .sketchOnPlane('XY', rBot)
        .extrude(Math.max(1, dims.outerHeight - rBot)) as Shape3D;
      body = upper.fuse(bevel);
      bevel.delete();
    } else {
      body = drawRoundedRectangle(
        dims.outerWidth,
        dims.outerLength,
        upperCornerR,
      )
        .sketchOnPlane('XY', 0)
        .extrude(dims.outerHeight) as Shape3D;
    }
  }

  // Optional male dovetail interlock tabs (+X / +Y)
  if (config.enableInterlocks) {
    const tabH = Math.max(6, dims.outerHeight - dims.footHeight - 3.0);
    const tabZ = dims.footHeight + 1.0;

    if (config.interlockSides === 'x' || config.interlockSides === 'both') {
      for (const sy of dims.dovetailPositionsY) {
        const tab = makeDovetailSolid(
          tabH,
          DOVETAIL_DEPTH,
          DOVETAIL_NECK_W,
          DOVETAIL_HEAD_W,
          0,
        )
          .rotate(-90, [0, 0, 0], [0, 0, 1])
          .translate(dims.outerWidth / 2, sy, tabZ) as Shape3D;
        body = body.fuse(tab);
        tab.delete();
      }
    }
    if (config.interlockSides === 'y' || config.interlockSides === 'both') {
      const tab = makeDovetailSolid(
        tabH,
        DOVETAIL_DEPTH,
        DOVETAIL_NECK_W,
        DOVETAIL_HEAD_W,
        0,
      ).translate(0, dims.outerLength / 2, tabZ) as Shape3D;
      body = body.fuse(tab);
      tab.delete();
    }
  }

  const useUTrough = dims.effectiveInnerBottomRadius > 0.2;
  const cutYStart = dims.hasFrontCap ? dims.cavityYStart : dims.cavityYStart - 1.0;
  const cutYEnd = dims.hasBackCap ? dims.cavityYEnd : dims.cavityYEnd + 1.0;
  const cutYLen = cutYEnd - cutYStart;
  const cutYMid = (cutYStart + cutYEnd) / 2;

  if (useUTrough) {
    // Cut curved U-trough interior cavity
    const troughCut = makeUTroughCutter(
      dims.innerWidth,
      dims.troughBottomZ,
      dims.outerHeight + 1.0,
      dims.effectiveInnerBottomRadius,
      cutYLen,
    ).translate(0, cutYMid, 0) as Shape3D;
    body = body.cut(troughCut);
    troughCut.delete();

    // Cut continuous curved U-grooves for dividers
    if (dims.slotPositionsY.length > 0) {
      const halfSw = dims.slotWidth / 2;
      const slots = dims.slotPositionsY.filter(
        (y) => y - halfSw > dims.cavityYStart + 0.3 && y + halfSw < dims.cavityYEnd - 0.3,
      );
      for (const sy of slots) {
        const grooveCut = makeUTroughCutter(
          dims.innerWidth + 2 * dims.effectiveSlotDepth,
          dims.troughBottomZ - dims.bottomSlotDepth,
          dims.outerHeight + 1.0,
          dims.effectiveInnerBottomRadius + dims.effectiveSlotDepth,
          dims.slotWidth,
        ).translate(0, sy, 0) as Shape3D;
        body = body.cut(grooveCut);
        grooveCut.delete();
      }
    }
  } else {
    // Cut main interior pocket (oversized +1mm at top and any open ends)
    const pocketBaseZ = isGridfinity
      ? Math.max(dims.floorZ, GRIDFINITY_FOOT_HEIGHT)
      : dims.floorZ;
    const pocketR =
      dims.hasFrontCap && dims.hasBackCap ? dims.innerCornerRadius : 0.1;

    const mainPocket = drawRoundedRectangle(
      dims.innerWidth,
      cutYLen,
      pocketR,
    )
      .sketchOnPlane('XY', pocketBaseZ)
      .extrude(dims.outerHeight - pocketBaseZ + 1.0)
      .translate(0, cutYMid, 0) as Shape3D;
    body = body.cut(mainPocket);
    mainPocket.delete();

    // Cut vertical divider slots into left & right interior walls (starting at slotBottomZ)
    if (dims.slotPositionsY.length > 0) {
      const slotH = dims.outerHeight - dims.slotBottomZ + 1.0;
      const slotCutW = dims.effectiveSlotDepth + 0.5;
      const slotCenterX = dims.innerWidth / 2 + (dims.effectiveSlotDepth - 0.5) / 2;
      for (const sy of dims.slotPositionsY) {
        const leftSlot = drawRoundedRectangle(slotCutW, dims.slotWidth, 0.1)
          .sketchOnPlane('XY', dims.slotBottomZ)
          .extrude(slotH)
          .translate(-slotCenterX, sy, 0) as Shape3D;
        body = body.cut(leftSlot);
        leftSlot.delete();

        const rightSlot = drawRoundedRectangle(slotCutW, dims.slotWidth, 0.1)
          .sketchOnPlane('XY', dims.slotBottomZ)
          .extrude(slotH)
          .translate(slotCenterX, sy, 0) as Shape3D;
        body = body.cut(rightSlot);
        rightSlot.delete();
      }
    }
  }

  // Cut optional magnet holes from Z = -0.2 upward (circle or star press-fit)
  if (
    config.enableMagnets &&
    isGridfinity &&
    dims.magnetPositions.length > 0 &&
    dims.effectiveMagnetDepth > 0
  ) {
    const r = config.magnetDiameter / 2;
    for (const pos of dims.magnetPositions) {
      const magHole =
        config.magnetHoleShape === 'star'
          ? (makeStarMagnetCutter(
              config.magnetDiameter,
              dims.effectiveMagnetDepth,
              6,
            ).translate(pos.x, pos.y, 0) as Shape3D)
          : (drawCircle(r)
              .sketchOnPlane('XY', -0.2)
              .extrude(dims.effectiveMagnetDepth + 0.2)
              .translate(pos.x, pos.y, 0) as Shape3D);
      body = body.cut(magHole);
      magHole.delete();
    }
  }

  // Cut optional female dovetail interlock sockets (-X / -Y)
  if (config.enableInterlocks) {
    const tol = config.interlockTolerance;
    const tabH = Math.max(6, dims.outerHeight - dims.footHeight - 3.0) + tol * 2;
    const tabZ = dims.footHeight + 1.0 - tol;

    if (config.interlockSides === 'x' || config.interlockSides === 'both') {
      for (const sy of dims.dovetailPositionsY) {
        const socket = makeDovetailSolid(
          tabH,
          DOVETAIL_DEPTH,
          DOVETAIL_NECK_W,
          DOVETAIL_HEAD_W,
          tol,
        )
          .rotate(-90, [0, 0, 0], [0, 0, 1])
          .translate(-dims.outerWidth / 2, sy, tabZ) as Shape3D;
        body = body.cut(socket);
        socket.delete();
      }
    }
    if (config.interlockSides === 'y' || config.interlockSides === 'both') {
      const socket = makeDovetailSolid(
        tabH,
        DOVETAIL_DEPTH,
        DOVETAIL_NECK_W,
        DOVETAIL_HEAD_W,
        tol,
      ).translate(0, -dims.outerLength / 2, tabZ) as Shape3D;
      body = body.cut(socket);
      socket.delete();
    }
  }

  return body;
}

export function buildDividerBrep(
  config: GeneratorConfig,
  dims: ComputedDimensions = computeDimensions(config),
): Shape3D {
  const w = dims.dividerWidth;
  const h = dims.dividerHeight;
  const t = config.dividerThickness;
  const rBot = Math.min(dims.dividerBottomRadius, w / 2 - 0.1, h - 1.0);

  let div: Shape3D;
  if (rBot > 0.2) {
    const extra = rBot + 1.0;
    const tallH = h + extra;
    div = drawRoundedRectangle(w, tallH, rBot)
      .translate(0, tallH / 2)
      .sketchOnPlane('XZ', -t / 2)
      .extrude(t) as Shape3D;

    const topTrim = drawRoundedRectangle(w + 2.0, t + 2.0, 0.1)
      .sketchOnPlane('XY', h)
      .extrude(extra + 1.0) as Shape3D;
    div = div.cut(topTrim);
  } else {
    div = drawRoundedRectangle(w, t, 0.2)
      .sketchOnPlane('XY', 0)
      .extrude(h) as Shape3D;
  }

  if (config.dividerStyle === 'cradle-v') {
    const notchW = Math.max(4, w * 0.65);
    const notchD = Math.min(7, h * 0.42);
    const vCut = draw([-notchW / 2, h + 0.5])
      .lineTo([notchW / 2, h + 0.5])
      .lineTo([0, h - notchD])
      .close()
      .sketchOnPlane('XZ', -(t + 2.0) / 2)
      .extrude(t + 2.0) as Shape3D;
    return div.cut(vCut);
  }

  if (config.dividerStyle === 'stepped-label') {
    const tabW = Math.min(config.labelTabWidth, w * 0.6);
    const tabH = Math.min(6.5, h * 0.4);
    const tab = drawRoundedRectangle(tabW, t, 0.2)
      .sketchOnPlane('XY', -0.5)
      .extrude(tabH + 0.5)
      .rotate(config.labelAngleDeg, [0, 0, 0], [1, 0, 0])
      .translate(-w / 2 + tabW / 2 + 1.5, 0, h) as Shape3D;
    div = div.fuse(tab);
  }

  return div;
}

export interface NamedBrepShape {
  name: string;
  shape: Shape3D;
}

export function buildBrepParts(config: GeneratorConfig): NamedBrepShape[] {
  const dims = computeDimensions(config);

  if (config.partMode === 'tray') {
    return [{ name: `SlotBit_Tray_${config.widthMode}`, shape: buildTrayBrep(config, dims) }];
  }

  if (config.partMode === 'divider') {
    const div = buildDividerBrep(config, dims)
      .rotate(90, [0, 0, 0], [1, 0, 0])
      .translate(0, 0, config.dividerThickness / 2) as Shape3D;
    return [{ name: 'SlotBit_Divider', shape: div }];
  }

  if (config.partMode === 'divider-plate') {
    const cols = Math.max(1, config.plateColumns);
    const stepX = dims.dividerWidth + config.plateSpacing;
    const stepY = dims.dividerHeight + 8 + config.plateSpacing;
    const labels = config.labels.length > 0 ? config.labels : ['1.0'];

    return labels.map((lbl, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const div = buildDividerBrep(config, dims)
        .rotate(90, [0, 0, 0], [1, 0, 0])
        .translate(col * stepX, -row * stepY, config.dividerThickness / 2) as Shape3D;
      const safeName = lbl.replace(/[^a-zA-Z0-9._-]/g, '_') || `div_${idx + 1}`;
      return { name: `Divider_${safeName}`, shape: div };
    });
  }

  // Assembly: tray + preview dividers
  const parts: NamedBrepShape[] = [
    { name: `SlotBit_Tray_${config.widthMode}`, shape: buildTrayBrep(config, dims) },
  ];
  const count = Math.min(config.previewDividerCount, dims.slotPositionsY.length);
  for (let i = 0; i < count; i++) {
    const div = buildDividerBrep(config, dims).translate(
      0,
      dims.slotPositionsY[i],
      dims.slotBottomZ,
    ) as Shape3D;
    parts.push({ name: `Divider_${i + 1}`, shape: div });
  }
  return parts;
}

export function buildSingleCompoundForStl(parts: NamedBrepShape[]): Shape3D {
  if (parts.length === 1) return parts[0].shape;
  return makeCompound(parts.map((p) => p.shape)) as Shape3D;
}
