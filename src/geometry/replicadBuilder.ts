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

function replaceShape(prev: Shape3D, next: Shape3D): Shape3D {
  if (next !== prev) {
    try {
      prev.delete();
    } catch {
      // ignore already-freed OCCT handle
    }
  }
  return next;
}

function deleteSketch(s: Sketch): void {
  try {
    (s as unknown as { delete?: () => void }).delete?.();
  } catch {
    // ignore
  }
}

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
  deleteSketch(s0);
  deleteSketch(s1);
  deleteSketch(s2);
  deleteSketch(s3);
  return replaceShape(foot, foot.translate(cell.cx, cell.cy, 0) as Shape3D);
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
  const raw = drawRoundedRectangle(w, totalH, safeR)
    .translate(0, centerZ)
    .sketchOnPlane('XZ', -yLength / 2)
    .extrude(yLength) as Shape3D;
  return raw;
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
      body = replaceShape(body, body.fuse(foot));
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
      deleteSketch(s0);
      deleteSketch(s1);

      const upper = drawRoundedRectangle(
        dims.outerWidth,
        dims.outerLength,
        upperCornerR,
      )
        .sketchOnPlane('XY', rBot)
        .extrude(Math.max(1, dims.outerHeight - rBot)) as Shape3D;
      body = replaceShape(upper, upper.fuse(bevel));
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
  if (dims.dovetailEnabled) {
    const tabH = Math.max(3.5, dims.dovetailTabH - 0.2);
    const tabZ = dims.dovetailTabZ + 0.2;

    if (dims.hasXInterlock) {
      for (const sy of dims.dovetailPositionsY) {
        const rawTab = makeDovetailSolid(
          tabH,
          DOVETAIL_DEPTH,
          DOVETAIL_NECK_W,
          DOVETAIL_HEAD_W,
          0,
        );
        const rotTab = replaceShape(
          rawTab,
          rawTab.rotate(-90, [0, 0, 0], [0, 0, 1]) as Shape3D,
        );
        const tab = replaceShape(
          rotTab,
          rotTab.translate(dims.outerWidth / 2, sy, tabZ) as Shape3D,
        );
        body = replaceShape(body, body.fuse(tab));
        tab.delete();
      }
    }
    if (dims.hasYBackInterlock) {
      const rawTab = makeDovetailSolid(
        tabH,
        DOVETAIL_DEPTH,
        DOVETAIL_NECK_W,
        DOVETAIL_HEAD_W,
        0,
      );
      const tab = replaceShape(
        rawTab,
        rawTab.translate(0, dims.outerLength / 2, tabZ) as Shape3D,
      );
      body = replaceShape(body, body.fuse(tab));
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
    const rawTrough = makeUTroughCutter(
      dims.innerWidth,
      dims.troughBottomZ,
      dims.outerHeight + 1.0,
      dims.effectiveInnerBottomRadius,
      cutYLen,
    );
    const troughCut = replaceShape(
      rawTrough,
      rawTrough.translate(0, cutYMid, 0) as Shape3D,
    );
    body = replaceShape(body, body.cut(troughCut));
    troughCut.delete();

    // Cut continuous curved U-grooves for dividers
    if (dims.slotPositionsY.length > 0) {
      const halfSw = dims.slotWidth / 2;
      const slots = dims.slotPositionsY.filter(
        (y) => y - halfSw > dims.cavityYStart + 0.3 && y + halfSw < dims.cavityYEnd - 0.3,
      );
      for (const sy of slots) {
        const rawGroove = makeUTroughCutter(
          dims.innerWidth + 2 * dims.effectiveSlotDepth,
          dims.troughBottomZ - dims.bottomSlotDepth,
          dims.outerHeight + 1.0,
          dims.effectiveInnerBottomRadius + dims.effectiveSlotDepth,
          dims.slotWidth,
        );
        const grooveCut = replaceShape(
          rawGroove,
          rawGroove.translate(0, sy, 0) as Shape3D,
        );
        body = replaceShape(body, body.cut(grooveCut));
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

    const rawPocket = drawRoundedRectangle(
      dims.innerWidth,
      cutYLen,
      pocketR,
    )
      .sketchOnPlane('XY', pocketBaseZ)
      .extrude(dims.outerHeight - pocketBaseZ + 1.0) as Shape3D;
    const mainPocket = replaceShape(
      rawPocket,
      rawPocket.translate(0, cutYMid, 0) as Shape3D,
    );
    body = replaceShape(body, body.cut(mainPocket));
    mainPocket.delete();

    // Cut vertical divider slots into left & right interior walls (starting at slotBottomZ)
    if (dims.slotPositionsY.length > 0) {
      const slotH = dims.outerHeight - dims.slotBottomZ + 1.0;
      const slotCutW = dims.effectiveSlotDepth + 0.5;
      const slotCenterX = dims.innerWidth / 2 + (dims.effectiveSlotDepth - 0.5) / 2;
      for (const sy of dims.slotPositionsY) {
        const rawLeft = drawRoundedRectangle(slotCutW, dims.slotWidth, 0.1)
          .sketchOnPlane('XY', dims.slotBottomZ)
          .extrude(slotH) as Shape3D;
        const leftSlot = replaceShape(
          rawLeft,
          rawLeft.translate(-slotCenterX, sy, 0) as Shape3D,
        );
        body = replaceShape(body, body.cut(leftSlot));
        leftSlot.delete();

        const rawRight = drawRoundedRectangle(slotCutW, dims.slotWidth, 0.1)
          .sketchOnPlane('XY', dims.slotBottomZ)
          .extrude(slotH) as Shape3D;
        const rightSlot = replaceShape(
          rawRight,
          rawRight.translate(slotCenterX, sy, 0) as Shape3D,
        );
        body = replaceShape(body, body.cut(rightSlot));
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
    const r = dims.effectiveMagnetDiameter / 2;
    for (const pos of dims.magnetPositions) {
      const rawMag =
        config.magnetHoleShape === 'star'
          ? makeStarMagnetCutter(
              dims.effectiveMagnetDiameter,
              dims.effectiveMagnetDepth,
              6,
            )
          : (drawCircle(r)
              .sketchOnPlane('XY', -0.2)
              .extrude(dims.effectiveMagnetDepth + 0.2) as Shape3D);
      const magHole = replaceShape(
        rawMag,
        rawMag.translate(pos.x, pos.y, 0) as Shape3D,
      );
      body = replaceShape(body, body.cut(magHole));
      magHole.delete();
    }
  }

  // Cut optional female dovetail interlock sockets (-X / -Y), open at top for vertical slide-in
  if (dims.dovetailEnabled) {
    const tol = config.interlockTolerance;
    const socketZ = dims.dovetailTabZ - tol;
    const socketH = Math.max(4, dims.outerHeight - socketZ + 1.0);

    if (dims.hasXInterlock) {
      for (const sy of dims.dovetailPositionsY) {
        const rawSocket = makeDovetailSolid(
          socketH,
          DOVETAIL_DEPTH,
          DOVETAIL_NECK_W,
          DOVETAIL_HEAD_W,
          tol,
        );
        const rotSocket = replaceShape(
          rawSocket,
          rawSocket.rotate(-90, [0, 0, 0], [0, 0, 1]) as Shape3D,
        );
        const socket = replaceShape(
          rotSocket,
          rotSocket.translate(-dims.outerWidth / 2, sy, socketZ) as Shape3D,
        );
        body = replaceShape(body, body.cut(socket));
        socket.delete();
      }
    }
    if (dims.hasYFrontInterlock) {
      const rawSocket = makeDovetailSolid(
        socketH,
        DOVETAIL_DEPTH,
        DOVETAIL_NECK_W,
        DOVETAIL_HEAD_W,
        tol,
      );
      const socket = replaceShape(
        rawSocket,
        rawSocket.translate(0, -dims.outerLength / 2, socketZ) as Shape3D,
      );
      body = replaceShape(body, body.cut(socket));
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
    div = replaceShape(div, div.cut(topTrim));
    topTrim.delete();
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
    const result = replaceShape(div, div.cut(vCut));
    vCut.delete();
    return result;
  }

  if (config.dividerStyle === 'stepped-label') {
    const tabW = Math.min(config.labelTabWidth, w * 0.6);
    const tabH = Math.min(6.5, h * 0.4);
    const rawTab = drawRoundedRectangle(tabW, t, 0.2)
      .sketchOnPlane('XY', -0.5)
      .extrude(tabH + 0.5) as Shape3D;
    const rotTab = replaceShape(
      rawTab,
      rawTab.rotate(config.labelAngleDeg, [0, 0, 0], [1, 0, 0]) as Shape3D,
    );
    const tab = replaceShape(
      rotTab,
      rotTab.translate(-w / 2 + tabW / 2 + dims.labelTabOffsetX, 0, h) as Shape3D,
    );
    div = replaceShape(div, div.fuse(tab));
    tab.delete();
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
    const raw = buildDividerBrep(config, dims);
    const rot = replaceShape(
      raw,
      raw.rotate(-90, [0, 0, 0], [1, 0, 0]) as Shape3D,
    );
    const div = replaceShape(
      rot,
      rot.translate(0, 0, config.dividerThickness / 2) as Shape3D,
    );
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
      const raw = buildDividerBrep(config, dims);
      const rot = replaceShape(
        raw,
        raw.rotate(-90, [0, 0, 0], [1, 0, 0]) as Shape3D,
      );
      const div = replaceShape(
        rot,
        rot.translate(col * stepX, -row * stepY, config.dividerThickness / 2) as Shape3D,
      );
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
    const raw = buildDividerBrep(config, dims);
    const div = replaceShape(
      raw,
      raw.translate(0, dims.slotPositionsY[i], dims.slotBottomZ) as Shape3D,
    );
    parts.push({ name: `Divider_${i + 1}`, shape: div });
  }
  return parts;
}

export function buildSingleCompoundForStl(parts: NamedBrepShape[]): Shape3D {
  if (parts.length === 1) return parts[0].shape;
  return makeCompound(parts.map((p) => p.shape)) as Shape3D;
}
