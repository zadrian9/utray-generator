import {
  draw,
  drawCircle,
  drawRoundedRectangle,
  drawText,
  makeCompound,
  type Shape3D,
  type Sketch,
} from 'replicad';
import type { GeneratorConfig } from '../types/config';
import {
  computeAutoFitFontSize,
  computeDimensions,
  computeDividerPlateLayout,
  DOVETAIL_DEPTH,
  DOVETAIL_HEAD_W,
  DOVETAIL_NECK_W,
  DOVETAIL_WALL_ALLOWANCE,
  GRIDFINITY_FOOT_CHAMFER_BOT,
  GRIDFINITY_FOOT_HEIGHT,
  GRIDFINITY_FOOT_INSET,
  GRIDFINITY_FOOT_VERTICAL,
  STACKING_LIP_HEIGHT,
  STACKING_LIP_INSET_BOT,
  STACKING_LIP_INSET_MID,
  STACKING_LIP_INSET_TOP,
  STACKING_LIP_TIER1_H,
  STACKING_LIP_TIER2_H,
  type ComputedDimensions,
  type FootCell,
  type LaneSpec,
} from './dimensions';

function deleteSafely(...handles: Array<{ delete?: () => void } | undefined | null>) {
  for (const h of handles) {
    try {
      h?.delete?.();
    } catch {
      // ignore already-freed OCCT handle
    }
  }
}

function replaceShape(prev: Shape3D, next: Shape3D): Shape3D {
  if (next !== prev) {
    deleteSafely(prev);
  }
  return next;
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

  let foot: Shape3D;
  try {
    foot = s0.loftWith([s1, s2, s3], { ruled: true });
  } finally {
    deleteSafely(s0, s1, s2, s3);
  }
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
      let bevel: Shape3D;
      try {
        bevel = s0.loftWith(s1, { ruled: true });
      } finally {
        deleteSafely(s0, s1);
      }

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

  const cutYStart = dims.hasFrontCap ? dims.cavityYStart : dims.cavityYStart - 1.0;
  const cutYEnd = dims.hasBackCap ? dims.cavityYEnd : dims.cavityYEnd + 1.0;
  const cutYLen = cutYEnd - cutYStart;
  const cutYMid = (cutYStart + cutYEnd) / 2;

  const halfSw = dims.slotWidth / 2;
  const uGrooveSlots = dims.slotPositionsY.filter(
    (y) => y - halfSw > dims.cavityYStart + 0.3 && y + halfSw < dims.cavityYEnd - 0.3,
  );

  // Cut each lane's U-trough (or flat pocket + wall slots) and divider grooves
  for (const lane of dims.lanes) {
    const cx = lane.centerX;
    const laneW = lane.innerWidth;
    const laneR = lane.effectiveInnerBottomRadius;
    const laneSlotDepth = lane.effectiveSlotDepth;
    const useUTrough = laneR > 0.2;

    if (useUTrough) {
      // Cut curved U-trough interior cavity
      const rawTrough = makeUTroughCutter(
        laneW,
        dims.troughBottomZ,
        dims.outerHeight + 1.0,
        laneR,
        cutYLen,
      );
      const troughCut = replaceShape(
        rawTrough,
        rawTrough.translate(cx, cutYMid, 0) as Shape3D,
      );
      body = replaceShape(body, body.cut(troughCut));
      troughCut.delete();

      // Cut continuous curved U-grooves for dividers
      for (const sy of uGrooveSlots) {
        const rawGroove = makeUTroughCutter(
          laneW + 2 * laneSlotDepth,
          dims.troughBottomZ - dims.bottomSlotDepth,
          dims.outerHeight + 1.0,
          laneR + laneSlotDepth,
          dims.slotWidth,
        );
        const grooveCut = replaceShape(
          rawGroove,
          rawGroove.translate(cx, sy, 0) as Shape3D,
        );
        body = replaceShape(body, body.cut(grooveCut));
        grooveCut.delete();
      }
    } else {
      // Cut main interior pocket (oversized +1mm at top and any open ends)
      const pocketBaseZ = isGridfinity
        ? Math.max(dims.floorZ, GRIDFINITY_FOOT_HEIGHT)
        : dims.floorZ;
      const pocketR =
        dims.hasFrontCap && dims.hasBackCap
          ? Math.max(
              0.1,
              Math.min(dims.innerCornerRadius, laneW / 2 - 0.1, cutYLen / 2 - 0.1),
            )
          : 0.1;

      const rawPocket = drawRoundedRectangle(laneW, cutYLen, pocketR)
        .sketchOnPlane('XY', pocketBaseZ)
        .extrude(dims.outerHeight - pocketBaseZ + 1.0) as Shape3D;
      const mainPocket = replaceShape(
        rawPocket,
        rawPocket.translate(cx, cutYMid, 0) as Shape3D,
      );
      body = replaceShape(body, body.cut(mainPocket));
      mainPocket.delete();

      // Cut vertical divider slots into left & right interior walls (starting at slotBottomZ)
      if (dims.slotPositionsY.length > 0) {
        const slotH = dims.outerHeight - dims.slotBottomZ + 1.0;
        const slotCutW = laneSlotDepth + 0.5;
        const slotCenterOffset = laneW / 2 + (laneSlotDepth - 0.5) / 2;
        for (const sy of dims.slotPositionsY) {
          const rawLeft = drawRoundedRectangle(slotCutW, dims.slotWidth, 0.1)
            .sketchOnPlane('XY', dims.slotBottomZ)
            .extrude(slotH) as Shape3D;
          const leftSlot = replaceShape(
            rawLeft,
            rawLeft.translate(cx - slotCenterOffset, sy, 0) as Shape3D,
          );
          body = replaceShape(body, body.cut(leftSlot));
          leftSlot.delete();

          const rawRight = drawRoundedRectangle(slotCutW, dims.slotWidth, 0.1)
            .sketchOnPlane('XY', dims.slotBottomZ)
            .extrude(slotH) as Shape3D;
          const rightSlot = replaceShape(
            rawRight,
            rawRight.translate(cx + slotCenterOffset, sy, 0) as Shape3D,
          );
          body = replaceShape(body, body.cut(rightSlot));
          rightSlot.delete();
        }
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

  // Optional Gridfinity 4.4mm stepped stacking lip (omitted on open ends)
  if (dims.stackingLipEnabled) {
    const endCaps = config.endCaps ?? 'both';
    const zBase = dims.outerHeight - 0.05;
    const z0 = dims.outerHeight;
    const z1 = dims.outerHeight + STACKING_LIP_TIER1_H;
    const z2 = z1 + STACKING_LIP_TIER2_H;
    const z3 = dims.totalHeight;

    if (endCaps === 'both') {
      const rim = drawRoundedRectangle(
        dims.outerWidth,
        dims.outerLength,
        upperCornerR,
      )
        .sketchOnPlane('XY', zBase)
        .extrude(STACKING_LIP_HEIGHT + 0.05) as Shape3D;
      body = replaceShape(body, body.fuse(rim));
      rim.delete();

      const makeLipCavSketch = (inset: number, z: number) =>
        drawRoundedRectangle(
          Math.max(2, dims.outerWidth - 2 * inset),
          Math.max(2, dims.outerLength - 2 * inset),
          Math.max(0.3, upperCornerR - inset),
        ).sketchOnPlane('XY', z) as Sketch;

      const sBot = makeLipCavSketch(
        STACKING_LIP_INSET_BOT,
        dims.outerHeight - 0.15,
      );
      const s0 = makeLipCavSketch(STACKING_LIP_INSET_BOT, z0);
      const s1 = makeLipCavSketch(STACKING_LIP_INSET_MID, z1);
      const s2 = makeLipCavSketch(STACKING_LIP_INSET_MID, z2);
      const s3 = makeLipCavSketch(STACKING_LIP_INSET_TOP, z3);
      const sTop = makeLipCavSketch(
        STACKING_LIP_INSET_TOP,
        dims.totalHeight + 0.3,
      );

      let lipCavity: Shape3D;
      try {
        lipCavity = sBot.loftWith([s0, s1, s2, s3, sTop], { ruled: true });
      } finally {
        deleteSafely(sBot, s0, s1, s2, s3, sTop);
      }
      body = replaceShape(body, body.cut(lipCavity));
      lipCavity.delete();
    } else {
      const hw = dims.outerWidth / 2;
      const hl = dims.outerLength / 2;
      const iBot = STACKING_LIP_INSET_BOT;
      const iMid = STACKING_LIP_INSET_MID;
      const iTop = STACKING_LIP_INSET_TOP;

      const leftRail = draw([-hw, zBase])
        .lineTo([-hw + iBot, zBase])
        .lineTo([-hw + iBot, z0])
        .lineTo([-hw + iMid, z1])
        .lineTo([-hw + iMid, z2])
        .lineTo([-hw + iTop, z3])
        .lineTo([-hw, z3])
        .close()
        .sketchOnPlane('XZ', -hl)
        .extrude(dims.outerLength) as Shape3D;
      body = replaceShape(body, body.fuse(leftRail));
      leftRail.delete();

      const rightRail = draw([hw - iBot, zBase])
        .lineTo([hw, zBase])
        .lineTo([hw, z3])
        .lineTo([hw - iTop, z3])
        .lineTo([hw - iMid, z2])
        .lineTo([hw - iMid, z1])
        .lineTo([hw - iBot, z0])
        .close()
        .sketchOnPlane('XZ', -hl)
        .extrude(dims.outerLength) as Shape3D;
      body = replaceShape(body, body.fuse(rightRail));
      rightRail.delete();

      if (dims.hasFrontLip) {
        const frontRail = draw([-hl, zBase])
          .lineTo([-hl + iBot, zBase])
          .lineTo([-hl + iBot, z0])
          .lineTo([-hl + iMid, z1])
          .lineTo([-hl + iMid, z2])
          .lineTo([-hl + iTop, z3])
          .lineTo([-hl, z3])
          .close()
          .sketchOnPlane('YZ', -hw)
          .extrude(dims.outerWidth) as Shape3D;
        body = replaceShape(body, body.fuse(frontRail));
        frontRail.delete();
      }

      if (dims.hasBackLip) {
        const backRail = draw([hl - iBot, zBase])
          .lineTo([hl, zBase])
          .lineTo([hl, z3])
          .lineTo([hl - iTop, z3])
          .lineTo([hl - iMid, z2])
          .lineTo([hl - iMid, z1])
          .lineTo([hl - iBot, z0])
          .close()
          .sketchOnPlane('YZ', -hw)
          .extrude(dims.outerWidth) as Shape3D;
        body = replaceShape(body, body.fuse(backRail));
        backRail.delete();
      }
    }
  }

  // Optional curved thumb finger scoop on closed end walls (cut after stacking lip)
  if (dims.fingerScoopEnabled) {
    const hasYInterlock =
      config.enableInterlocks &&
      (config.interlockSides === 'y' || config.interlockSides === 'both');
    const effectiveWallY =
      Math.max(1.2, config.wallThickness) +
      (hasYInterlock ? DOVETAIL_WALL_ALLOWANCE : 0);
    const scoopCutLen = dims.stackingLipEnabled
      ? Math.max(effectiveWallY + 1.5, 2 * (3.2 - effectiveWallY / 2))
      : effectiveWallY + 1.5;
    const frontCapMidY = (-dims.outerLength / 2 + dims.cavityYStart) / 2;
    const backCapMidY = (dims.cavityYEnd + dims.outerLength / 2) / 2;

    for (const lane of dims.lanes) {
      if (lane.scoopRadius <= 0) continue;
      const r = lane.scoopRadius;
      if (dims.hasFrontCap) {
        const rawScoop = makeUTroughCutter(
          2 * r,
          dims.outerHeight - r,
          dims.totalHeight + 1.0,
          r,
          scoopCutLen,
        );
        const scoopCut = replaceShape(
          rawScoop,
          rawScoop.translate(lane.centerX, frontCapMidY, 0) as Shape3D,
        );
        body = replaceShape(body, body.cut(scoopCut));
        scoopCut.delete();
      }
      if (dims.hasBackCap) {
        const rawScoop = makeUTroughCutter(
          2 * r,
          dims.outerHeight - r,
          dims.totalHeight + 1.0,
          r,
          scoopCutLen,
        );
        const scoopCut = replaceShape(
          rawScoop,
          rawScoop.translate(lane.centerX, backCapMidY, 0) as Shape3D,
        );
        body = replaceShape(body, body.cut(scoopCut));
        scoopCut.delete();
      }
    }
  }

  // Cut optional female dovetail interlock sockets (-X / -Y), open at top through stacking lip
  if (dims.dovetailEnabled) {
    const tol = config.interlockTolerance;
    const socketZ = dims.dovetailTabZ - tol;
    const socketH = Math.max(4, dims.totalHeight - socketZ + 1.0);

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

interface DividerWithLabel {
  divider: Shape3D;
  label?: Shape3D;
}

function transformTextToLabelFace(
  raw: Shape3D,
  angleDeg: number,
  midY: number,
  midZ: number,
): Shape3D {
  const flipped = replaceShape(raw, raw.rotate(180, [0, 0, 0], [0, 0, 1]) as Shape3D);
  const tilted = replaceShape(
    flipped,
    flipped.rotate(-(90 - angleDeg), [0, 0, 0], [1, 0, 0]) as Shape3D,
  );
  return replaceShape(tilted, tilted.translate(0, midY, midZ) as Shape3D);
}

export function buildDividerBrep(
  config: GeneratorConfig,
  dims: ComputedDimensions = computeDimensions(config),
  labelText?: string,
  laneOverride?: LaneSpec,
): DividerWithLabel {
  const w = laneOverride?.dividerWidth ?? dims.dividerWidth;
  const h = dims.dividerHeight;
  const t = config.dividerThickness;
  const isStepped = config.dividerStyle === 'stepped-label';
  const stemH = isStepped ? dims.labelBendZ : h;
  const divBotR = laneOverride?.dividerBottomRadius ?? dims.dividerBottomRadius;
  const faceWidth = laneOverride?.labelFaceWidth ?? dims.labelFaceWidth;
  const rBot = Math.min(divBotR, w / 2 - 0.1, stemH - 0.5);

  let div: Shape3D;
  if (rBot > 0.2) {
    const extra = rBot + 1.0;
    const tallH = stemH + extra;
    div = drawRoundedRectangle(w, tallH, rBot)
      .translate(0, tallH / 2)
      .sketchOnPlane('XZ', -t / 2)
      .extrude(t) as Shape3D;

    const topTrim = drawRoundedRectangle(w + 2.0, t + 2.0, 0.1)
      .sketchOnPlane('XY', stemH)
      .extrude(extra + 1.0) as Shape3D;
    div = replaceShape(div, div.cut(topTrim));
    topTrim.delete();
  } else {
    div = drawRoundedRectangle(w, t, 0.2)
      .sketchOnPlane('XY', 0)
      .extrude(stemH) as Shape3D;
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
    return { divider: result };
  }

  let labelShape: Shape3D | undefined;
  if (isStepped) {
    const bendZ = dims.labelBendZ;
    const rise = Math.max(1.5, h - bendZ);
    const angleDeg = Math.max(10, Math.min(65, config.labelAngleDeg));
    const angleRad = (angleDeg * Math.PI) / 180;
    const yRun = rise * Math.tan(angleRad);

    // Full-width angled top plate flush with dividerHeight (top at Z = h)
    const angledPlate = draw([-t / 2, bendZ - 0.1])
      .lineTo([-t / 2 - yRun, h])
      .lineTo([t / 2 - yRun, h])
      .lineTo([t / 2, bendZ - 0.1])
      .close()
      .sketchOnPlane('YZ', -w / 2)
      .extrude(w) as Shape3D;
    div = replaceShape(div, div.fuse(angledPlate));
    angledPlate.delete();

    const trimmed = labelText?.trim() ?? '';
    if (trimmed.length > 0) {
      try {
        const fontSize = computeAutoFitFontSize(
          trimmed,
          faceWidth,
          dims.labelFaceSlantH,
        );
        const drawing = drawText(trimmed, {
          fontSize,
          fontFamily: 'UTrayBold',
        });
        const bb = drawing.boundingBox;
        const cx = (bb.bounds[0][0] + bb.bounds[1][0]) / 2;
        const cy = (bb.bounds[0][1] + bb.bounds[1][1]) / 2;
        const centered = drawing.translate(-cx, -cy);

        const reliefDepth = 0.6;
        const midY = t / 2 - yRun / 2;
        const midZ = (bendZ + h) / 2;

        if (config.labelReliefMode === 'embossed') {
          const raw = centered
            .sketchOnPlane('XY', -0.2)
            .extrude(reliefDepth + 0.2) as Shape3D;
          const solid = transformTextToLabelFace(raw, angleDeg, midY, midZ);
          div = replaceShape(div, div.fuse(solid));
          solid.delete();
        } else {
          const rawCut = centered
            .sketchOnPlane('XY', -reliefDepth)
            .extrude(reliefDepth + 0.2) as Shape3D;
          const cutter = transformTextToLabelFace(rawCut, angleDeg, midY, midZ);
          div = replaceShape(div, div.cut(cutter));
          cutter.delete();

          if (config.labelReliefMode === 'flush-inlay') {
            const rawInlay = centered
              .sketchOnPlane('XY', -reliefDepth)
              .extrude(reliefDepth) as Shape3D;
            labelShape = transformTextToLabelFace(rawInlay, angleDeg, midY, midZ);
          }
        }
      } catch {
        // Degrade gracefully to a blank angled face if font/glyph fails
      }
    }
  }

  return { divider: div, label: labelShape };
}

export interface NamedBrepShape {
  name: string;
  role?: 'tray' | 'divider' | 'label';
  shape: Shape3D;
}

export function buildBrepParts(config: GeneratorConfig): NamedBrepShape[] {
  const dims = computeDimensions(config);

  if (config.partMode === 'tray') {
    return [
      {
        name: `UTray_Tray_${config.widthMode}`,
        role: 'tray',
        shape: buildTrayBrep(config, dims),
      },
    ];
  }

  if (config.partMode === 'divider') {
    const firstLabel = config.labels[0] ?? '1.0';
    const { divider, label } = buildDividerBrep(
      config,
      dims,
      firstLabel,
      dims.lanes[0],
    );
    const rotDiv = replaceShape(
      divider,
      divider.rotate(-90, [0, 0, 0], [1, 0, 0]) as Shape3D,
    );
    const finalDiv = replaceShape(
      rotDiv,
      rotDiv.translate(0, 0, config.dividerThickness / 2) as Shape3D,
    );
    const parts: NamedBrepShape[] = [
      { name: 'UTray_Divider', role: 'divider', shape: finalDiv },
    ];
    if (label) {
      const rotLbl = replaceShape(
        label,
        label.rotate(-90, [0, 0, 0], [1, 0, 0]) as Shape3D,
      );
      const finalLbl = replaceShape(
        rotLbl,
        rotLbl.translate(0, 0, config.dividerThickness / 2) as Shape3D,
      );
      parts.push({ name: 'UTray_Divider_Label', role: 'label', shape: finalLbl });
    }
    return parts;
  }

  if (config.partMode === 'divider-plate') {
    const plate = computeDividerPlateLayout(config, dims);
    const parts: NamedBrepShape[] = [];
    plate.items.forEach((item, idx) => {
      const { divider, label } = buildDividerBrep(
        config,
        dims,
        item.label,
        item.lane,
      );
      const rotDiv = replaceShape(
        divider,
        divider.rotate(-90, [0, 0, 0], [1, 0, 0]) as Shape3D,
      );
      const finalDiv = replaceShape(
        rotDiv,
        rotDiv.translate(
          item.x,
          item.y - dims.dividerHeight / 2,
          config.dividerThickness / 2,
        ) as Shape3D,
      );
      const safeName =
        item.label.replace(/[^a-zA-Z0-9._-]/g, '_') || `div_${idx + 1}`;
      const lanePrefix = item.laneLabel ? `${item.laneLabel}_` : '';
      parts.push({
        name: `Divider_${lanePrefix}${safeName}`,
        role: 'divider',
        shape: finalDiv,
      });

      if (label) {
        const rotLbl = replaceShape(
          label,
          label.rotate(-90, [0, 0, 0], [1, 0, 0]) as Shape3D,
        );
        const finalLbl = replaceShape(
          rotLbl,
          rotLbl.translate(
            item.x,
            item.y - dims.dividerHeight / 2,
            config.dividerThickness / 2,
          ) as Shape3D,
        );
        parts.push({
          name: `Label_${lanePrefix}${safeName}`,
          role: 'label',
          shape: finalLbl,
        });
      }
    });
    return parts;
  }

  // Assembly: tray + preview dividers across all lanes
  const parts: NamedBrepShape[] = [
    {
      name: `UTray_Tray_${config.widthMode}`,
      role: 'tray',
      shape: buildTrayBrep(config, dims),
    },
  ];
  const count = Math.min(config.previewDividerCount, dims.slotPositionsY.length);
  for (const lane of dims.lanes) {
    const lanePrefix = dims.lanes.length > 1 ? `L${lane.index + 1}_` : '';
    for (let i = 0; i < count; i++) {
      const lbl = config.labels[i] ?? `${i + 1}`;
      const { divider, label } = buildDividerBrep(config, dims, lbl, lane);
      const finalDiv = replaceShape(
        divider,
        divider.translate(
          lane.centerX,
          dims.slotPositionsY[i],
          dims.slotBottomZ,
        ) as Shape3D,
      );
      parts.push({
        name: `Divider_${lanePrefix}${i + 1}`,
        role: 'divider',
        shape: finalDiv,
      });

      if (label) {
        const finalLbl = replaceShape(
          label,
          label.translate(
            lane.centerX,
            dims.slotPositionsY[i],
            dims.slotBottomZ,
          ) as Shape3D,
        );
        parts.push({
          name: `Label_${lanePrefix}${i + 1}`,
          role: 'label',
          shape: finalLbl,
        });
      }
    }
  }
  return parts;
}

export function buildSingleCompoundForStl(parts: NamedBrepShape[]): Shape3D {
  if (parts.length === 1) return parts[0].shape;
  return makeCompound(parts.map((p) => p.shape)) as Shape3D;
}
