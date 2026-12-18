import * as THREE from 'three';
import type { GeneratorConfig } from '../types/config';
import {
  computeAutoFitFontSize,
  computeDimensions,
  computeDividerPlateLayout,
  DOVETAIL_DEPTH,
  DOVETAIL_HEAD_W,
  DOVETAIL_NECK_W,
  GRIDFINITY_FOOT_CHAMFER_BOT,
  GRIDFINITY_FOOT_CHAMFER_TOP,
  GRIDFINITY_FOOT_HEIGHT,
  GRIDFINITY_FOOT_INSET,
  GRIDFINITY_FOOT_VERTICAL,
  GRIDFINITY_UNIT,
  STACKING_LIP_INSET_BOT,
  STACKING_LIP_INSET_MID,
  STACKING_LIP_INSET_TOP,
  STACKING_LIP_TIER1_H,
  STACKING_LIP_TIER2_H,
  STACKING_LIP_TIER3_H,
  type BedFitResult,
  type ComputedDimensions,
  type FootCell,
  type LaneSpec,
} from './dimensions';

function createRoundedRectPath(
  w: number,
  l: number,
  r: number,
  cx = 0,
  cy = 0,
): THREE.Path {
  const path = new THREE.Path();
  const hw = w / 2;
  const hl = l / 2;
  const rr = Math.max(0.1, Math.min(r, hw - 0.05, hl - 0.05));

  path.moveTo(cx - hw + rr, cy - hl);
  path.lineTo(cx + hw - rr, cy - hl);
  path.quadraticCurveTo(cx + hw, cy - hl, cx + hw, cy - hl + rr);
  path.lineTo(cx + hw, cy + hl - rr);
  path.quadraticCurveTo(cx + hw, cy + hl, cx + hw - rr, cy + hl);
  path.lineTo(cx - hw + rr, cy + hl);
  path.quadraticCurveTo(cx - hw, cy + hl, cx - hw, cy + hl - rr);
  path.lineTo(cx - hw, cy - hl + rr);
  path.quadraticCurveTo(cx - hw, cy - hl, cx - hw + rr, cy - hl);
  return path;
}

function createRoundedRectShape(
  w: number,
  l: number,
  r: number,
  cx = 0,
  cy = 0,
): THREE.Shape {
  const shape = new THREE.Shape();
  const path = createRoundedRectPath(w, l, r, cx, cy);
  shape.curves = path.curves;
  shape.currentPoint = path.currentPoint;
  return shape;
}

/**
 * Creates the inner pocket contour with rectangular divider slot notches
 * indented into the left (-X) and right (+X) inner walls.
 */
function createSlottedInnerHole(dims: ComputedDimensions): THREE.Path {
  const path = new THREE.Path();
  const hw = dims.innerWidth / 2;
  const hl = dims.innerLength / 2;
  const rr = Math.max(0.3, Math.min(dims.innerCornerRadius, hw - 0.2, hl - 0.2));
  const sd = dims.effectiveSlotDepth;
  const halfSw = dims.slotWidth / 2;

  // Filter slots that fit cleanly inside the straight side wall region
  const slots = dims.slotPositionsY
    .filter((y) => y - halfSw > -hl + rr + 0.5 && y + halfSw < hl - rr - 0.5)
    .sort((a, b) => a - b);

  // Start bottom-left after corner radius, go counter-clockwise
  path.moveTo(-hw + rr, -hl);
  path.lineTo(hw - rr, -hl);
  path.quadraticCurveTo(hw, -hl, hw, -hl + rr);

  // Right wall (+X) going up (+Y) with slot notches
  for (const sy of slots) {
    path.lineTo(hw, sy - halfSw);
    path.lineTo(hw + sd, sy - halfSw);
    path.lineTo(hw + sd, sy + halfSw);
    path.lineTo(hw, sy + halfSw);
  }
  path.lineTo(hw, hl - rr);
  path.quadraticCurveTo(hw, hl, hw - rr, hl);

  // Top wall (+Y) going left (-X)
  path.lineTo(-hw + rr, hl);
  path.quadraticCurveTo(-hw, hl, -hw, hl - rr);

  // Left wall (-X) going down (-Y) with slot notches (reversed order)
  for (let i = slots.length - 1; i >= 0; i--) {
    const sy = slots[i];
    path.lineTo(-hw, sy + halfSw);
    path.lineTo(-hw - sd, sy + halfSw);
    path.lineTo(-hw - sd, sy - halfSw);
    path.lineTo(-hw, sy - halfSw);
  }
  path.lineTo(-hw, -hl + rr);
  path.quadraticCurveTo(-hw, -hl, -hw + rr, -hl);

  return path;
}

function buildRoundedRectLoft(
  width: number,
  length: number,
  cornerRadius: number,
  cx: number,
  cy: number,
  zBottom: number,
  height: number,
  insetBottom: number,
  insetTop: number,
  includeBottomCap = true,
  includeTopCap = true,
): THREE.BufferGeometry {
  const wBot = Math.max(2, width - 2 * insetBottom);
  const lBot = Math.max(2, length - 2 * insetBottom);
  const rBot = Math.max(0.3, cornerRadius - insetBottom);

  const wTop = Math.max(2, width - 2 * insetTop);
  const lTop = Math.max(2, length - 2 * insetTop);
  const rTop = Math.max(0.3, cornerRadius - insetTop);

  // Build lofted rounded rectangle between bottom and top profiles
  const segs = 40;
  const botShape = createRoundedRectShape(wBot, lBot, rBot, cx, cy);
  const topShape = createRoundedRectShape(wTop, lTop, rTop, cx, cy);
  const botPts = botShape.getSpacedPoints(segs);
  const topPts = topShape.getSpacedPoints(segs);

  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const bp = botPts[i];
    const tp = topPts[i];
    positions.push(bp.x, zBottom, -bp.y);
    positions.push(tp.x, zBottom + height, -tp.y);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b);
    indices.push(b, c, d);
  }

  if (includeBottomCap) {
    const centerIdx = positions.length / 3;
    positions.push(cx, zBottom, -cy);
    for (let i = 0; i < segs; i++) {
      indices.push(centerIdx, (i + 1) * 2, i * 2);
    }
  }

  if (includeTopCap) {
    const topCenterIdx = positions.length / 3;
    positions.push(cx, zBottom + height, -cy);
    for (let i = 0; i < segs; i++) {
      indices.push(topCenterIdx, i * 2 + 1, (i + 1) * 2 + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildFootTierGeometry(
  cell: FootCell,
  zBottom: number,
  height: number,
  insetBottom: number,
  insetTop: number,
  includeBottomCap = true,
  includeTopCap = true,
): THREE.BufferGeometry {
  return buildRoundedRectLoft(
    cell.width,
    cell.length,
    cell.cornerRadius,
    cell.cx,
    cell.cy,
    zBottom,
    height,
    insetBottom,
    insetTop,
    includeBottomCap,
    includeTopCap,
  );
}

function extrudeXYToThreeUp(
  shape: THREE.Shape,
  depth: number,
  zStart: number,
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 16,
  });
  // ExtrudeGeometry extrudes along +Z in XY plane.
  // Rotate -90 deg around X so shape X->X, shape Y->-Z, extrude Z->+Y (up)
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, zStart, 0);
  return geo;
}

function createLabelTexture(
  text: string,
  faceWidth: number,
  faceSlantH: number,
  reliefMode: GeneratorConfig['labelReliefMode'],
): THREE.CanvasTexture {
  const aspect = Math.max(1.2, faceWidth / Math.max(3, faceSlantH));
  const canvas = document.createElement('canvas');
  canvas.height = 128;
  canvas.width = Math.min(512, Math.max(160, Math.round(128 * aspect)));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = reliefMode === 'debossed' ? '#1e293b' : '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle =
      reliefMode === 'flush-inlay'
        ? '#f8fafc'
        : reliefMode === 'debossed'
          ? '#64748b'
          : '#38bdf8';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
    const fontMm = computeAutoFitFontSize(text, faceWidth, faceSlantH);
    const px = Math.max(24, Math.min(82, Math.round(fontMm * (canvas.height / Math.max(4, faceSlantH)) * 1.15)));
    ctx.fillStyle = reliefMode === 'debossed' ? '#94a3b8' : '#f8fafc';
    ctx.font = `bold ${px}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 20);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDovetail2DShape(
  depth: number,
  neckW: number,
  headW: number,
  tol = 0,
): THREE.Shape {
  const d = depth + tol;
  const nw = neckW + tol * 2;
  const hw = headW + tol * 2;
  const s = new THREE.Shape();
  s.moveTo(-nw / 2, 0);
  s.lineTo(nw / 2, 0);
  s.lineTo(hw / 2, d);
  s.lineTo(-hw / 2, d);
  s.closePath();
  return s;
}

function createStar2DShape(diameter: number, points = 6): THREE.Shape {
  const rIn = diameter / 2;
  const rOut = rIn + 0.45;
  const s = new THREE.Shape();
  const total = points * 2;
  for (let i = 0; i < total; i++) {
    const a = (i * Math.PI) / points;
    const r = i % 2 === 0 ? rOut : rIn;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

function createMultiLaneCrossSectionShape(
  dims: ComputedDimensions,
  zBottom: number,
  zTop: number,
  isGroove: boolean,
  leftOuterX = -dims.outerWidth / 2,
): THREE.Shape {
  const shape = new THREE.Shape();
  const hwOut = dims.outerWidth / 2;

  shape.moveTo(leftOuterX, zBottom);
  shape.lineTo(hwOut, zBottom);
  shape.lineTo(hwOut, zTop);

  // Trace lanes right-to-left so internal partitions remain between adjacent lanes
  for (let i = dims.lanes.length - 1; i >= 0; i--) {
    const lane = dims.lanes[i];
    const halfW = lane.innerWidth / 2 + (isGroove ? lane.effectiveSlotDepth : 0);
    const xLeft = lane.centerX - halfW;
    const xRight = lane.centerX + halfW;
    const laneUseUTrough = lane.effectiveInnerBottomRadius > 0.2;
    const chanBottomZ = laneUseUTrough ? dims.troughBottomZ : dims.slotBottomZ;
    const grooveDrop = isGroove && laneUseUTrough ? dims.bottomSlotDepth : 0;
    const troughZ = chanBottomZ - grooveDrop;
    const innerR = laneUseUTrough
      ? lane.effectiveInnerBottomRadius + (isGroove ? lane.effectiveSlotDepth : 0)
      : 0;
    const r = Math.max(0.1, Math.min(innerR, halfW - 0.05, zTop - troughZ - 0.1));

    shape.lineTo(xRight, zTop);
    if (innerR > 0.15) {
      shape.lineTo(xRight, troughZ + r);
      shape.absarc(xRight - r, troughZ + r, r, 0, -Math.PI / 2, true);
      shape.lineTo(xLeft + r, troughZ);
      shape.absarc(xLeft + r, troughZ + r, r, -Math.PI / 2, Math.PI, true);
    } else {
      shape.lineTo(xRight, troughZ);
      shape.lineTo(xLeft, troughZ);
    }
    shape.lineTo(xLeft, zTop);
  }

  shape.lineTo(leftOuterX, zTop);
  shape.closePath();
  return shape;
}

function createEndCapWithScoopsShape(
  dims: ComputedDimensions,
  zBottom: number,
  zTop: number,
): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = dims.outerWidth / 2;
  shape.moveTo(-hw, zBottom);
  shape.lineTo(hw, zBottom);
  shape.lineTo(hw, zTop);

  for (let i = dims.lanes.length - 1; i >= 0; i--) {
    const lane = dims.lanes[i];
    const r = lane.scoopRadius;
    if (r > 0.2 && zTop - r > zBottom + 0.1) {
      shape.lineTo(lane.centerX + r, zTop);
      shape.absarc(lane.centerX, zTop, r, 0, Math.PI, true);
    }
  }

  shape.lineTo(-hw, zTop);
  shape.closePath();
  return shape;
}

function extrudeCrossSectionAlongY(
  shape: THREE.Shape,
  yStart: number,
  yEnd: number,
  mat: THREE.Material,
): THREE.Mesh {
  const len = Math.max(0.05, yEnd - yStart);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: len,
    bevelEnabled: false,
    curveSegments: 24,
  });
  geo.translate(0, 0, -yEnd);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function extrudeYZProfileAlongX(
  shape: THREE.Shape,
  xStart: number,
  xEnd: number,
  mat: THREE.Material,
): THREE.Mesh {
  const len = Math.max(0.05, xEnd - xStart);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: len,
    bevelEnabled: false,
    curveSegments: 12,
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(xStart, 0, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function subtractIntervals(
  start: number,
  end: number,
  gaps: Array<[number, number]>,
): Array<[number, number]> {
  let spans: Array<[number, number]> = [[start, end]];
  for (const [g0, g1] of gaps) {
    if (g1 <= g0) continue;
    const next: Array<[number, number]> = [];
    for (const [s0, s1] of spans) {
      if (g1 <= s0 || g0 >= s1) {
        next.push([s0, s1]);
      } else {
        if (g0 > s0 + 0.05) next.push([s0, g0]);
        if (g1 < s1 - 0.05) next.push([g1, s1]);
      }
    }
    spans = next;
  }
  return spans.filter(([a, b]) => b - a > 0.1);
}

function sampleSyncedRoundedRect(
  width: number,
  length: number,
  cornerRadius: number,
  cornerSegs = 8,
): Array<{ x: number; y: number }> {
  const hw = width / 2;
  const hl = length / 2;
  const rr = Math.max(0.25, Math.min(cornerRadius, hw - 0.05, hl - 0.05));
  const pts: Array<{ x: number; y: number }> = [];

  const corners: Array<{ cx: number; cy: number; a0: number; a1: number }> = [
    { cx: -hw + rr, cy: -hl + rr, a0: Math.PI, a1: Math.PI * 1.5 }, // BL
    { cx: hw - rr, cy: -hl + rr, a0: -Math.PI * 0.5, a1: 0 }, // BR
    { cx: hw - rr, cy: hl - rr, a0: 0, a1: Math.PI * 0.5 }, // TR
    { cx: -hw + rr, cy: hl - rr, a0: Math.PI * 0.5, a1: Math.PI }, // TL
  ];

  for (const c of corners) {
    for (let s = 0; s <= cornerSegs; s++) {
      const a = c.a0 + ((c.a1 - c.a0) * s) / cornerSegs;
      pts.push({
        x: c.cx + Math.cos(a) * rr,
        y: c.cy + Math.sin(a) * rr,
      });
    }
  }
  pts.push({ ...pts[0] });
  return pts;
}

function buildRoundedRectLipRingGeometry(
  width: number,
  length: number,
  cornerRadius: number,
  z0: number,
): THREE.BufferGeometry {
  const z1 = z0 + STACKING_LIP_TIER1_H;
  const z2 = z1 + STACKING_LIP_TIER2_H;
  const z3 = z2 + STACKING_LIP_TIER3_H;

  const sampleProfile = (inset: number) =>
    sampleSyncedRoundedRect(
      Math.max(2, width - 2 * inset),
      Math.max(2, length - 2 * inset),
      Math.max(0.25, cornerRadius - inset),
    );

  const pOut = sampleProfile(0);
  const pBot = sampleProfile(STACKING_LIP_INSET_BOT);
  const pMid = sampleProfile(STACKING_LIP_INSET_MID);
  const pTop = sampleProfile(STACKING_LIP_INSET_TOP);

  const ringPts: Array<Array<[number, number, number]>> = [];
  for (let i = 0; i < pOut.length; i++) {
    const o = pOut[i];
    const b = pBot[i];
    const m = pMid[i];
    const t = pTop[i];
    // Cross-section loop: outer@z0 -> outer@z3 -> top@z3 -> mid@z2 -> mid@z1 -> bot@z0
    ringPts.push([
      [o.x, z0 - 0.02, -o.y],
      [o.x, z3, -o.y],
      [t.x, z3, -t.y],
      [m.x, z2, -m.y],
      [m.x, z1, -m.y],
      [b.x, z0 - 0.02, -b.y],
    ]);
  }

  // Non-indexed quads so 90° and 45° bevel edges have crisp normals without diagonal twisting
  const positions: number[] = [];
  const ringCount = 6;
  const segs = ringPts.length - 1;
  for (let i = 0; i < segs; i++) {
    const r0 = ringPts[i];
    const r1 = ringPts[i + 1];
    for (let k = 0; k < ringCount; k++) {
      const kNext = (k + 1) % ringCount;
      const a = r0[k];
      const b = r0[kNext];
      const c = r1[k];
      const d = r1[kNext];
      positions.push(
        a[0], a[1], a[2],
        c[0], c[1], c[2],
        b[0], b[1], b[2],
        b[0], b[1], b[2],
        c[0], c[1], c[2],
        d[0], d[1], d[2],
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export function buildStackingLipMeshes(
  dims: ComputedDimensions,
  config: GeneratorConfig,
  trayMat: THREE.Material,
): THREE.Mesh[] {
  if (!dims.stackingLipEnabled) return [];

  const z0 = dims.outerHeight;
  const z1 = z0 + STACKING_LIP_TIER1_H;
  const z2 = z1 + STACKING_LIP_TIER2_H;
  const z3 = z2 + STACKING_LIP_TIER3_H;
  const inBot = STACKING_LIP_INSET_BOT;
  const inMid = STACKING_LIP_INSET_MID;
  const inTop = STACKING_LIP_INSET_TOP;

  const hasXSocketGaps = dims.dovetailEnabled && dims.hasXInterlock;
  const hasYSocketGaps = dims.dovetailEnabled && dims.hasYFrontInterlock;
  const hasScoopGaps = dims.fingerScoopEnabled && (dims.hasFrontLip || dims.hasBackLip);

  if (
    dims.hasFrontLip &&
    dims.hasBackLip &&
    !hasXSocketGaps &&
    !hasYSocketGaps &&
    !hasScoopGaps
  ) {
    const useChannelMode =
      dims.effectiveInnerBottomRadius > 0.2 ||
      !dims.hasFrontCap ||
      !dims.hasBackCap ||
      dims.lanes.length > 1 ||
      dims.fingerScoopEnabled;
    const cornerR = useChannelMode
      ? dims.effectiveOuterCornerRadius
      : dims.outerCornerRadius;
    const mesh = new THREE.Mesh(
      buildRoundedRectLipRingGeometry(dims.outerWidth, dims.outerLength, cornerR, z0),
      trayMat,
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return [mesh];
  }

  const meshes: THREE.Mesh[] = [];
  const hw = dims.outerWidth / 2;
  const hl = dims.outerLength / 2;

  // -X rail (split around female dovetail sockets if X-interlock is active)
  if (dims.hasSideLips) {
    const leftProfile = new THREE.Shape();
    leftProfile.moveTo(-hw, z0 - 0.02);
    leftProfile.lineTo(-hw + inBot, z0 - 0.02);
    leftProfile.lineTo(-hw + inMid, z1);
    leftProfile.lineTo(-hw + inMid, z2);
    leftProfile.lineTo(-hw + inTop, z3);
    leftProfile.lineTo(-hw, z3);
    leftProfile.closePath();

    const yGaps: Array<[number, number]> = hasXSocketGaps
      ? dims.dovetailPositionsY.map((sy) => [
          sy - (DOVETAIL_NECK_W / 2 + config.interlockTolerance),
          sy + (DOVETAIL_NECK_W / 2 + config.interlockTolerance),
        ])
      : [];

    for (const [y0, y1] of subtractIntervals(-hl, hl, yGaps)) {
      meshes.push(extrudeCrossSectionAlongY(leftProfile, y0, y1, trayMat));
    }

    // +X rail
    const rightProfile = new THREE.Shape();
    rightProfile.moveTo(hw - inBot, z0 - 0.02);
    rightProfile.lineTo(hw, z0 - 0.02);
    rightProfile.lineTo(hw, z3);
    rightProfile.lineTo(hw - inTop, z3);
    rightProfile.lineTo(hw - inMid, z2);
    rightProfile.lineTo(hw - inMid, z1);
    rightProfile.closePath();
    meshes.push(extrudeCrossSectionAlongY(rightProfile, -hl, hl, trayMat));
  }

  const scoopGaps: Array<[number, number]> = dims.fingerScoopEnabled
    ? dims.lanes
        .filter((l) => l.scoopRadius > 0.2)
        .map((l) => [l.centerX - l.scoopRadius, l.centerX + l.scoopRadius])
    : [];

  // -Y front rail (when front cap is closed)
  if (dims.hasFrontLip) {
    const frontProfile = new THREE.Shape();
    frontProfile.moveTo(-hl, z0 - 0.02);
    frontProfile.lineTo(-hl + inBot, z0 - 0.02);
    frontProfile.lineTo(-hl + inMid, z1);
    frontProfile.lineTo(-hl + inMid, z2);
    frontProfile.lineTo(-hl + inTop, z3);
    frontProfile.lineTo(-hl, z3);
    frontProfile.closePath();

    const frontGaps: Array<[number, number]> = [...scoopGaps];
    if (hasYSocketGaps) {
      const halfNeck = DOVETAIL_NECK_W / 2 + config.interlockTolerance;
      frontGaps.push([-halfNeck, halfNeck]);
    }
    for (const [x0, x1] of subtractIntervals(-hw, hw, frontGaps)) {
      meshes.push(extrudeYZProfileAlongX(frontProfile, x0, x1, trayMat));
    }
  }

  // +Y back rail (when back cap is closed)
  if (dims.hasBackLip) {
    const backProfile = new THREE.Shape();
    backProfile.moveTo(hl - inBot, z0 - 0.02);
    backProfile.lineTo(hl, z0 - 0.02);
    backProfile.lineTo(hl, z3);
    backProfile.lineTo(hl - inTop, z3);
    backProfile.lineTo(hl - inMid, z2);
    backProfile.lineTo(hl - inMid, z1);
    backProfile.closePath();

    for (const [x0, x1] of subtractIntervals(-hw, hw, scoopGaps)) {
      meshes.push(extrudeYZProfileAlongX(backProfile, x0, x1, trayMat));
    }
  }

  return meshes;
}

export function buildTrayPreviewGroup(
  config: GeneratorConfig,
  dims: ComputedDimensions,
  trayMat: THREE.Material,
  accentMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();
  const isGridfinity = config.baseMode !== 'flat-bottom';
  const useUTrough = dims.effectiveInnerBottomRadius > 0.2;
  const useChannelMode =
    useUTrough ||
    !dims.hasFrontCap ||
    !dims.hasBackCap ||
    dims.lanes.length > 1 ||
    dims.fingerScoopEnabled;
  const bodyCornerR = useChannelMode
    ? dims.effectiveOuterCornerRadius
    : dims.outerCornerRadius;
  const hasXInterlock = dims.hasXInterlock;
  const leftSkinThickness = DOVETAIL_DEPTH + 0.4;
  const leftChannelOuterX = hasXInterlock
    ? -dims.outerWidth / 2 + leftSkinThickness
    : -dims.outerWidth / 2;

  // 1. Upper tray walls & trough
  if (!useChannelMode) {
    const upperWallHeight = Math.max(1, dims.outerHeight - dims.slotBottomZ);
    const upperShape = createRoundedRectShape(
      dims.outerWidth,
      dims.outerLength,
      dims.outerCornerRadius,
    );
    if (hasXInterlock && dims.dovetailPositionsY.length > 0) {
      // Replace outer boundary with -X female dovetail cutouts for closed-bin preview parity
      const hw = dims.outerWidth / 2;
      const hl = dims.outerLength / 2;
      const rr = Math.max(0.1, Math.min(dims.outerCornerRadius, hw - 0.05, hl - 0.05));
      const tol = config.interlockTolerance;
      const d = DOVETAIL_DEPTH + tol;
      const nw = DOVETAIL_NECK_W + tol * 2;
      const hwDt = DOVETAIL_HEAD_W + tol * 2;
      const slottedOuter = new THREE.Shape();
      slottedOuter.moveTo(-hw + rr, -hl);
      slottedOuter.lineTo(hw - rr, -hl);
      slottedOuter.quadraticCurveTo(hw, -hl, hw, -hl + rr);
      slottedOuter.lineTo(hw, hl - rr);
      slottedOuter.quadraticCurveTo(hw, hl, hw - rr, hl);
      slottedOuter.lineTo(-hw + rr, hl);
      slottedOuter.quadraticCurveTo(-hw, hl, -hw, hl - rr);
      for (const sy of [...dims.dovetailPositionsY].sort((a, b) => b - a)) {
        if (sy + nw / 2 < hl - rr && sy - nw / 2 > -hl + rr) {
          slottedOuter.lineTo(-hw, sy + nw / 2);
          slottedOuter.lineTo(-hw + d, sy + hwDt / 2);
          slottedOuter.lineTo(-hw + d, sy - hwDt / 2);
          slottedOuter.lineTo(-hw, sy - nw / 2);
        }
      }
      slottedOuter.lineTo(-hw, -hl + rr);
      slottedOuter.quadraticCurveTo(-hw, -hl, -hw + rr, -hl);
      slottedOuter.holes.push(createSlottedInnerHole(dims));

      const upperMesh = new THREE.Mesh(
        extrudeXYToThreeUp(slottedOuter, upperWallHeight, dims.slotBottomZ),
        trayMat,
      );
      upperMesh.castShadow = true;
      upperMesh.receiveShadow = true;
      group.add(upperMesh);
    } else {
      upperShape.holes.push(createSlottedInnerHole(dims));

      const upperMesh = new THREE.Mesh(
        extrudeXYToThreeUp(upperShape, upperWallHeight, dims.slotBottomZ),
        trayMat,
      );
      upperMesh.castShadow = true;
      upperMesh.receiveShadow = true;
      group.add(upperMesh);
    }
  } else {
    // Channel / multi-lane U-trough interior with configurable front/back end caps
    const wallStartZ = dims.slotBottomZ;

    const endWallH = Math.max(1, dims.outerHeight - wallStartZ);
    const yInStart = dims.cavityYStart;
    const yInEnd = dims.cavityYEnd;
    const capThickness = Math.max(0.5, (dims.outerLength - dims.innerLength) / 2);

    if (dims.hasFrontCap) {
      if (dims.fingerScoopEnabled) {
        const capShape = createEndCapWithScoopsShape(
          dims,
          wallStartZ,
          dims.outerHeight,
        );
        group.add(
          extrudeCrossSectionAlongY(
            capShape,
            -dims.outerLength / 2,
            yInStart,
            trayMat,
          ),
        );
      } else {
        const frontCap = new THREE.Mesh(
          extrudeXYToThreeUp(
            createRoundedRectShape(
              dims.outerWidth,
              capThickness,
              Math.min(bodyCornerR, capThickness / 2),
              0,
              -(dims.outerLength + dims.innerLength) / 4,
            ),
            endWallH,
            wallStartZ,
          ),
          trayMat,
        );
        frontCap.castShadow = true;
        frontCap.receiveShadow = true;
        group.add(frontCap);
      }
    }

    if (dims.hasBackCap) {
      if (dims.fingerScoopEnabled) {
        const capShape = createEndCapWithScoopsShape(
          dims,
          wallStartZ,
          dims.outerHeight,
        );
        group.add(
          extrudeCrossSectionAlongY(
            capShape,
            yInEnd,
            dims.outerLength / 2,
            trayMat,
          ),
        );
      } else {
        const backCap = new THREE.Mesh(
          extrudeXYToThreeUp(
            createRoundedRectShape(
              dims.outerWidth,
              capThickness,
              Math.min(bodyCornerR, capThickness / 2),
              0,
              (dims.outerLength + dims.innerLength) / 4,
            ),
            endWallH,
            wallStartZ,
          ),
          trayMat,
        );
        backCap.castShadow = true;
        backCap.receiveShadow = true;
        group.add(backCap);
      }
    }

    // Unified multi-lane interior channel segments between slots + slot groove segments
    const halfSw = dims.slotWidth / 2;
    const slots = dims.slotPositionsY
      .filter((y) => y - halfSw > yInStart + 0.3 && y + halfSw < yInEnd - 0.3)
      .sort((a, b) => a - b);

    const normalShape = createMultiLaneCrossSectionShape(
      dims,
      wallStartZ,
      dims.outerHeight,
      false,
      leftChannelOuterX,
    );
    const grooveShape = createMultiLaneCrossSectionShape(
      dims,
      wallStartZ,
      dims.outerHeight,
      true,
      leftChannelOuterX,
    );

    let cursorY = yInStart;
    for (const sy of slots) {
      const s0 = sy - halfSw;
      const s1 = sy + halfSw;
      if (s0 > cursorY + 0.02) {
        group.add(extrudeCrossSectionAlongY(normalShape, cursorY, s0, trayMat));
      }
      group.add(extrudeCrossSectionAlongY(grooveShape, s0, s1, trayMat));
      cursorY = s1;
    }
    if (yInEnd > cursorY + 0.02) {
      group.add(extrudeCrossSectionAlongY(normalShape, cursorY, yInEnd, trayMat));
    }
  }

  // 2. Floor & base profile
  if (!isGridfinity) {
    // Flat-bottom with optional bottom edge rounding
    const rBot = dims.effectiveBottomRounding;
    if (rBot > 0.05) {
      const bevelGeo = buildRoundedRectLoft(
        dims.outerWidth,
        dims.outerLength,
        bodyCornerR,
        0,
        0,
        0,
        rBot,
        rBot,
        0,
        true,
        false,
      );
      const bevelMesh = new THREE.Mesh(bevelGeo, trayMat);
      bevelMesh.castShadow = true;
      bevelMesh.receiveShadow = true;
      group.add(bevelMesh);
    }

    const straightFloorH = Math.max(0.2, dims.slotBottomZ - rBot);
    const floorShape = createRoundedRectShape(
      dims.outerWidth,
      dims.outerLength,
      bodyCornerR,
    );
    const floorMesh = new THREE.Mesh(
      extrudeXYToThreeUp(floorShape, straightFloorH, rBot),
      trayMat,
    );
    floorMesh.castShadow = true;
    floorMesh.receiveShadow = true;
    group.add(floorMesh);
  } else {
    // Standard Gridfinity solid floor above 4.75mm up to slotBottomZ
    if (dims.slotBottomZ > GRIDFINITY_FOOT_HEIGHT) {
      const stdFloorShape = createRoundedRectShape(
        dims.outerWidth,
        dims.outerLength,
        bodyCornerR,
      );
      const stdFloorMesh = new THREE.Mesh(
        extrudeXYToThreeUp(
          stdFloorShape,
          dims.slotBottomZ - GRIDFINITY_FOOT_HEIGHT,
          GRIDFINITY_FOOT_HEIGHT,
        ),
        trayMat,
      );
      stdFloorMesh.castShadow = true;
      stdFloorMesh.receiveShadow = true;
      group.add(stdFloorMesh);
    }

    // Chamfered Gridfinity foot cells from Z=0 to Z=4.75mm
    for (const cell of dims.footCells) {
      const tier1 = buildFootTierGeometry(
        cell,
        0,
        GRIDFINITY_FOOT_CHAMFER_BOT,
        GRIDFINITY_FOOT_INSET,
        GRIDFINITY_FOOT_CHAMFER_TOP,
        true,
        false,
      );
      const tier2 = buildFootTierGeometry(
        cell,
        GRIDFINITY_FOOT_CHAMFER_BOT,
        GRIDFINITY_FOOT_VERTICAL,
        GRIDFINITY_FOOT_CHAMFER_TOP,
        GRIDFINITY_FOOT_CHAMFER_TOP,
        false,
        false,
      );
      const tier3 = buildFootTierGeometry(
        cell,
        GRIDFINITY_FOOT_CHAMFER_BOT + GRIDFINITY_FOOT_VERTICAL,
        GRIDFINITY_FOOT_CHAMFER_TOP,
        GRIDFINITY_FOOT_CHAMFER_TOP,
        0,
        false,
        true,
      );
      for (const g of [tier1, tier2, tier3]) {
        const m = new THREE.Mesh(g, trayMat);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
      }
    }

    // Visual magnet hole indicators on bottom (circle or star press-fit)
    if (config.enableMagnets && dims.magnetPositions.length > 0) {
      let magGeo: THREE.BufferGeometry;
      if (config.magnetHoleShape === 'star') {
        const starShape = createStar2DShape(dims.effectiveMagnetDiameter, 6);
        magGeo = extrudeXYToThreeUp(starShape, 0.45, -0.05);
      } else {
        magGeo = new THREE.CylinderGeometry(
          dims.effectiveMagnetDiameter / 2,
          dims.effectiveMagnetDiameter / 2,
          0.45,
          20,
        );
        magGeo.translate(0, 0.175, 0);
      }
      for (const pos of dims.magnetPositions) {
        const magMesh = new THREE.Mesh(magGeo, accentMat);
        magMesh.position.set(pos.x, 0, -pos.y);
        group.add(magMesh);
      }
    }
  }

  // 3. Optional dovetail interlocks (real trapezoidal male tabs + matching open-top female sockets)
  if (hasXInterlock && useChannelMode) {
    // Build -X outer wall skin with open-top female dovetail socket cutouts
    const skinX0 = -dims.outerWidth / 2;
    const skinX1 = skinX0 + leftSkinThickness;
    const skinY0 = dims.cavityYStart;
    const skinY1 = dims.cavityYEnd;
    const tol = config.interlockTolerance;
    const d = DOVETAIL_DEPTH + tol;
    const nw = DOVETAIL_NECK_W + tol * 2;
    const hw = DOVETAIL_HEAD_W + tol * 2;

    const skinShape = new THREE.Shape();
    skinShape.moveTo(skinX0, skinY0);
    for (const sy of [...dims.dovetailPositionsY].sort((a, b) => a - b)) {
      skinShape.lineTo(skinX0, sy - nw / 2);
      skinShape.lineTo(skinX0 + d, sy - hw / 2);
      skinShape.lineTo(skinX0 + d, sy + hw / 2);
      skinShape.lineTo(skinX0, sy + nw / 2);
    }
    skinShape.lineTo(skinX0, skinY1);
    skinShape.lineTo(skinX1, skinY1);
    skinShape.lineTo(skinX1, skinY0);
    skinShape.closePath();

    const skinZStart = Math.max(
      isGridfinity ? GRIDFINITY_FOOT_HEIGHT : 0,
      Math.min(dims.slotBottomZ, dims.dovetailTabZ - tol),
    );
    const skinH = Math.max(1, dims.outerHeight - skinZStart);
    const skinMesh = new THREE.Mesh(
      extrudeXYToThreeUp(skinShape, skinH, skinZStart),
      trayMat,
    );
    skinMesh.castShadow = true;
    skinMesh.receiveShadow = true;
    group.add(skinMesh);
  }

  // 3b. Optional Gridfinity stacking lip (4.4mm 3-tier stepped profile, omitting open ends)
  if (dims.stackingLipEnabled) {
    for (const lipMesh of buildStackingLipMeshes(dims, config, trayMat)) {
      group.add(lipMesh);
    }
  }

  if (dims.dovetailEnabled) {
    const tabH = Math.max(3.5, dims.dovetailTabH - 0.2);
    const tabZ = dims.dovetailTabZ + 0.2;

    if (hasXInterlock) {
      const maleShape = createDovetail2DShape(
        DOVETAIL_DEPTH,
        DOVETAIL_NECK_W,
        DOVETAIL_HEAD_W,
        0,
      );
      const maleGeo = extrudeXYToThreeUp(maleShape, tabH, tabZ);
      maleGeo.rotateY(-Math.PI / 2);
      for (const sy of dims.dovetailPositionsY) {
        const tab = new THREE.Mesh(maleGeo, accentMat);
        tab.position.set(dims.outerWidth / 2, 0, -sy);
        tab.castShadow = true;
        group.add(tab);
      }
    }

    if (dims.hasYBackInterlock) {
      const maleShape = createDovetail2DShape(
        DOVETAIL_DEPTH,
        DOVETAIL_NECK_W,
        DOVETAIL_HEAD_W,
        0,
      );
      const maleGeo = extrudeXYToThreeUp(maleShape, tabH, tabZ);
      const tab = new THREE.Mesh(maleGeo, accentMat);
      tab.position.set(0, 0, -dims.outerLength / 2);
      tab.castShadow = true;
      group.add(tab);
    }

    if (dims.hasYFrontInterlock) {
      const femaleShape = createDovetail2DShape(
        DOVETAIL_DEPTH,
        DOVETAIL_NECK_W,
        DOVETAIL_HEAD_W,
        config.interlockTolerance,
      );
      const socketZ = dims.dovetailTabZ - config.interlockTolerance;
      const socketH = Math.max(4, dims.totalHeight - socketZ);
      const femaleGeo = extrudeXYToThreeUp(femaleShape, socketH, socketZ);
      const socketIndicator = new THREE.Mesh(femaleGeo, accentMat);
      socketIndicator.position.set(0, 0, dims.outerLength / 2 + 0.02);
      group.add(socketIndicator);
    }
  }

  return group;
}

export function buildDividerPreviewGroup(
  config: GeneratorConfig,
  dims: ComputedDimensions,
  label: string,
  divMat: THREE.Material,
  laneOverride?: LaneSpec,
): THREE.Group {
  const group = new THREE.Group();
  const lane = laneOverride ?? dims.lanes[0];
  const w = lane ? lane.dividerWidth : dims.dividerWidth;
  const botR = lane ? lane.dividerBottomRadius : dims.dividerBottomRadius;
  const faceW = lane ? lane.labelFaceWidth : dims.labelFaceWidth;
  const h = dims.dividerHeight;
  const t = config.dividerThickness;

  if (config.dividerStyle === 'cradle-v') {
    const notchW = Math.max(4, w * 0.65);
    const notchD = Math.min(7, h * 0.42);
    const r = Math.min(botR, w / 2 - 0.1, h - notchD - 0.5);
    const shape = new THREE.Shape();
    if (r > 0.2) {
      shape.moveTo(-w / 2 + r, 0);
      shape.lineTo(w / 2 - r, 0);
      shape.absarc(w / 2 - r, r, r, -Math.PI / 2, 0, false);
      shape.lineTo(w / 2, h);
    } else {
      shape.moveTo(-w / 2, 0);
      shape.lineTo(w / 2, 0);
      shape.lineTo(w / 2, h);
    }
    shape.lineTo(notchW / 2, h);
    shape.lineTo(0, h - notchD);
    shape.lineTo(-notchW / 2, h);
    shape.lineTo(-w / 2, h);
    if (r > 0.2) {
      shape.lineTo(-w / 2, r);
      shape.absarc(-w / 2 + r, r, r, Math.PI, Math.PI * 1.5, false);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: t,
      bevelEnabled: false,
      curveSegments: 20,
    });
    geo.translate(0, 0, -t / 2);
    const mesh = new THREE.Mesh(geo, divMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return group;
  }

  // Base divider (with rounded bottom corners matching U-trough when active)
  const isStepped = config.dividerStyle === 'stepped-label';
  const stemH = isStepped ? dims.labelBendZ : h;
  const rBot = Math.min(botR, w / 2 - 0.1, stemH - 0.5);
  let baseMesh: THREE.Mesh;
  if (rBot > 0.2) {
    const divShape = new THREE.Shape();
    divShape.moveTo(-w / 2 + rBot, 0);
    divShape.lineTo(w / 2 - rBot, 0);
    divShape.absarc(w / 2 - rBot, rBot, rBot, -Math.PI / 2, 0, false);
    divShape.lineTo(w / 2, stemH);
    divShape.lineTo(-w / 2, stemH);
    divShape.lineTo(-w / 2, rBot);
    divShape.absarc(-w / 2 + rBot, rBot, rBot, Math.PI, Math.PI * 1.5, false);
    divShape.closePath();

    const divGeo = new THREE.ExtrudeGeometry(divShape, {
      depth: t,
      bevelEnabled: false,
      curveSegments: 20,
    });
    divGeo.translate(0, 0, -t / 2);
    baseMesh = new THREE.Mesh(divGeo, divMat);
  } else {
    const baseGeo = new THREE.BoxGeometry(w, stemH, t);
    baseMesh = new THREE.Mesh(baseGeo, divMat);
    baseMesh.position.set(0, stemH / 2, 0);
  }
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // Full-width angled label plate flush with dividerHeight
  if (isStepped) {
    const bendZ = dims.labelBendZ;
    const rise = Math.max(1.5, h - bendZ);
    const angleDeg = Math.max(10, Math.min(65, config.labelAngleDeg));
    const angleRad = THREE.MathUtils.degToRad(angleDeg);
    const zRun = rise * Math.tan(angleRad);

    const plateShape = new THREE.Shape();
    plateShape.moveTo(-t / 2, bendZ - 0.08);
    plateShape.lineTo(-t / 2 + zRun, h);
    plateShape.lineTo(t / 2 + zRun, h);
    plateShape.lineTo(t / 2, bendZ - 0.08);
    plateShape.closePath();

    const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
      depth: w,
      bevelEnabled: false,
    });
    plateGeo.translate(0, 0, -w / 2);
    plateGeo.rotateY(Math.PI / 2);
    const plateMesh = new THREE.Mesh(plateGeo, divMat);
    plateMesh.castShadow = true;
    plateMesh.receiveShadow = true;
    group.add(plateMesh);

    if (label) {
      const tex = createLabelTexture(
        label,
        faceW,
        dims.labelFaceSlantH,
        config.labelReliefMode,
      );
      const labelMat = new THREE.MeshBasicMaterial({ map: tex });
      const labelPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(
          Math.max(2, w - 1.6),
          Math.max(1.5, dims.labelFaceSlantH * 0.84),
        ),
        labelMat,
      );
      labelPlane.position.set(0, (bendZ + h) / 2, t / 2 - zRun / 2 + 0.08);
      labelPlane.rotation.x = -angleRad;
      group.add(labelPlane);
    }
  }

  return group;
}

export function buildPreviewSceneModel(
  config: GeneratorConfig,
  clippingPlanes: THREE.Plane[],
): THREE.Group {
  const dims = computeDimensions(config);
  const root = new THREE.Group();

  const trayMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    roughness: 0.42,
    metalness: 0.12,
    side: THREE.DoubleSide,
    clippingPlanes,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.35,
    metalness: 0.25,
    side: THREE.DoubleSide,
    clippingPlanes,
  });

  const divMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.38,
    metalness: 0.1,
    side: THREE.DoubleSide,
    clippingPlanes,
  });

  if (config.partMode === 'tray' || config.partMode === 'assembly') {
    const tray = buildTrayPreviewGroup(config, dims, trayMat, accentMat);
    root.add(tray);
  }

  if (config.partMode === 'assembly') {
    const count = Math.min(config.previewDividerCount, dims.slotPositionsY.length);
    for (const lane of dims.lanes) {
      for (let i = 0; i < count; i++) {
        const lbl = config.labels[i] ?? '';
        const div = buildDividerPreviewGroup(config, dims, lbl, divMat, lane);
        div.position.set(lane.centerX, dims.slotBottomZ, -dims.slotPositionsY[i]);
        root.add(div);
      }
    }
  } else if (config.partMode === 'divider') {
    const lbl = config.labels[0] ?? '3.5';
    const div = buildDividerPreviewGroup(config, dims, lbl, divMat, dims.lanes[0]);
    // Lay flat with front label face (+Z local) pointing UP (+Y world)
    div.rotation.x = Math.PI / 2;
    div.position.set(0, config.dividerThickness / 2, -dims.dividerHeight / 2);
    root.add(div);
  } else if (config.partMode === 'divider-plate') {
    const plateLayout = computeDividerPlateLayout(config, dims);
    for (const item of plateLayout.items) {
      const div = buildDividerPreviewGroup(
        config,
        dims,
        item.label,
        divMat,
        item.lane,
      );
      div.rotation.x = Math.PI / 2;
      div.position.set(
        item.x,
        config.dividerThickness / 2,
        -item.y - dims.dividerHeight / 2,
      );
      root.add(div);
    }
  }

  return root;
}

export function buildPrinterBedOverlay(bedFit: BedFitResult): THREE.Group {
  const group = new THREE.Group();
  if (!bedFit.enabled || bedFit.bedWidthMm <= 0 || bedFit.bedDepthMm <= 0) {
    return group;
  }

  const color = bedFit.fitsDirect
    ? 0x22c55e
    : bedFit.fitsRotated
      ? 0xf59e0b
      : 0xef4444;

  const hw = bedFit.bedWidthMm / 2;
  const hd = bedFit.bedDepthMm / 2;
  const y = 0.02;

  const rectPts = [
    new THREE.Vector3(-hw, y, -hd),
    new THREE.Vector3(hw, y, -hd),
    new THREE.Vector3(hw, y, hd),
    new THREE.Vector3(-hw, y, hd),
    new THREE.Vector3(-hw, y, -hd),
  ];
  const rectGeo = new THREE.BufferGeometry().setFromPoints(rectPts);
  const dashMat = new THREE.LineDashedMaterial({
    color,
    dashSize: 6,
    gapSize: 4,
    transparent: true,
    opacity: 0.9,
  });
  const rectLine = new THREE.Line(rectGeo, dashMat);
  rectLine.computeLineDistances();
  group.add(rectLine);

  const tickLen = 5;
  const tickPts: THREE.Vector3[] = [
    new THREE.Vector3(0, y, -hd),
    new THREE.Vector3(0, y, -hd - tickLen),
    new THREE.Vector3(0, y, hd),
    new THREE.Vector3(0, y, hd + tickLen),
    new THREE.Vector3(-hw, y, 0),
    new THREE.Vector3(-hw - tickLen, y, 0),
    new THREE.Vector3(hw, y, 0),
    new THREE.Vector3(hw + tickLen, y, 0),
  ];

  const partHw = bedFit.partWidthMm / 2;
  const partHd = bedFit.partDepthMm / 2;
  if (partHw > 0 && partHd > 0) {
    tickPts.push(
      new THREE.Vector3(partHw, y, 0),
      new THREE.Vector3(hw, y, 0),
      new THREE.Vector3(0, y, partHd),
      new THREE.Vector3(0, y, hd),
    );
  }

  const tickGeo = new THREE.BufferGeometry().setFromPoints(tickPts);
  const tickMat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.65,
  });
  group.add(new THREE.LineSegments(tickGeo, tickMat));

  return group;
}

function addContactRect(
  group: THREE.Group,
  w: number,
  l: number,
  r: number,
  cx: number,
  cz: number,
  lineMat: THREE.LineBasicMaterial,
  fillMat: THREE.MeshBasicMaterial,
): void {
  const safeW = Math.max(1, w);
  const safeL = Math.max(1, l);
  const safeR = Math.max(0.15, Math.min(r, safeW / 2 - 0.05, safeL / 2 - 0.05));
  const shape = createRoundedRectShape(safeW, safeL, safeR, 0, 0);
  const y = 0.03;

  const shapeGeo = new THREE.ShapeGeometry(shape, 16);
  shapeGeo.rotateX(-Math.PI / 2);
  shapeGeo.translate(cx, y, cz);
  group.add(new THREE.Mesh(shapeGeo, fillMat));

  const pts = shape.getSpacedPoints(32);
  const loopPts = pts
    .slice(0, -1)
    .map((p) => new THREE.Vector3(cx + p.x, y + 0.005, cz - p.y));
  const loopGeo = new THREE.BufferGeometry().setFromPoints(loopPts);
  group.add(new THREE.LineLoop(loopGeo, lineMat));
}

export function buildPrintContactOverlay(
  config: GeneratorConfig,
  dims: ComputedDimensions,
): THREE.Group {
  const group = new THREE.Group();
  const lineMat = new THREE.LineBasicMaterial({
    color: 0x06b6d4,
    transparent: true,
    opacity: 0.95,
  });
  const fillMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  if (config.partMode === 'tray' || config.partMode === 'assembly') {
    if (config.baseMode !== 'flat-bottom') {
      for (const cell of dims.footCells) {
        const w = Math.max(2, cell.width - 2 * GRIDFINITY_FOOT_INSET);
        const l = Math.max(2, cell.length - 2 * GRIDFINITY_FOOT_INSET);
        const r = Math.max(0.4, cell.cornerRadius - GRIDFINITY_FOOT_INSET);
        addContactRect(group, w, l, r, cell.cx, -cell.cy, lineMat, fillMat);
      }
    } else {
      const w = Math.max(4, dims.outerWidth - 2 * dims.effectiveBottomRounding);
      const l = Math.max(4, dims.outerLength - 2 * dims.effectiveBottomRounding);
      const r = Math.max(
        0.4,
        dims.effectiveOuterCornerRadius - dims.effectiveBottomRounding,
      );
      addContactRect(group, w, l, r, 0, 0, lineMat, fillMat);
    }
  } else if (config.partMode === 'divider') {
    const stemH =
      config.dividerStyle === 'stepped-label'
        ? dims.labelBendZ
        : dims.dividerHeight;
    addContactRect(
      group,
      dims.dividerWidth,
      stemH,
      0.2,
      0,
      -dims.dividerHeight / 2 + stemH / 2,
      lineMat,
      fillMat,
    );
  } else if (config.partMode === 'divider-plate') {
    const plateLayout = computeDividerPlateLayout(config, dims);
    const stemH =
      config.dividerStyle === 'stepped-label'
        ? dims.labelBendZ
        : dims.dividerHeight;
    for (const item of plateLayout.items) {
      addContactRect(
        group,
        item.dividerWidth,
        stemH,
        0.2,
        item.x,
        -item.y - dims.dividerHeight / 2 + stemH / 2,
        lineMat,
        fillMat,
      );
    }

    if (plateLayout.widthMm > 0 && plateLayout.depthMm > 0) {
      const hw = plateLayout.widthMm / 2;
      const hd = plateLayout.depthMm / 2;
      const y = 0.032;
      const bboxPts = [
        new THREE.Vector3(-hw, y, -hd),
        new THREE.Vector3(hw, y, -hd),
        new THREE.Vector3(hw, y, hd),
        new THREE.Vector3(-hw, y, hd),
      ];
      const bboxGeo = new THREE.BufferGeometry().setFromPoints(bboxPts);
      group.add(new THREE.LineLoop(bboxGeo, lineMat));
    }
  }

  return group;
}

export function buildGridfinityGhostGrid(
  outerWidth: number,
  outerLength: number,
): THREE.Group {
  const group = new THREE.Group();
  const cols = Math.max(2, Math.ceil(outerWidth / GRIDFINITY_UNIT) + 2);
  const rows = Math.max(2, Math.ceil(outerLength / GRIDFINITY_UNIT) + 2);
  const totalW = cols * GRIDFINITY_UNIT;
  const totalL = rows * GRIDFINITY_UNIT;

  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= cols; i++) {
    const x = -totalW / 2 + i * GRIDFINITY_UNIT;
    points.push(new THREE.Vector3(x, -0.05, -totalL / 2));
    points.push(new THREE.Vector3(x, -0.05, totalL / 2));
  }
  for (let j = 0; j <= rows; j++) {
    const z = -totalL / 2 + j * GRIDFINITY_UNIT;
    points.push(new THREE.Vector3(-totalW / 2, -0.05, z));
    points.push(new THREE.Vector3(totalW / 2, -0.05, z));
  }

  const geo = new THREE.BufferGeometry().setFromPoints(points);
  const mat = new THREE.LineBasicMaterial({
    color: 0x334155,
    transparent: true,
    opacity: 0.7,
  });
  group.add(new THREE.LineSegments(geo, mat));
  return group;
}
