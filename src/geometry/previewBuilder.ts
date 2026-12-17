import * as THREE from 'three';
import type { GeneratorConfig } from '../types/config';
import {
  computeDimensions,
  DOVETAIL_DEPTH,
  DOVETAIL_HEAD_W,
  DOVETAIL_NECK_W,
  GRIDFINITY_FOOT_CHAMFER_BOT,
  GRIDFINITY_FOOT_CHAMFER_TOP,
  GRIDFINITY_FOOT_HEIGHT,
  GRIDFINITY_FOOT_INSET,
  GRIDFINITY_FOOT_VERTICAL,
  GRIDFINITY_UNIT,
  type ComputedDimensions,
  type FootCell,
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

function createLabelTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 58px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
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

function createUTroughCrossSectionShape(
  outerW: number,
  zBottom: number,
  zTop: number,
  innerW: number,
  troughZ: number,
  innerR: number,
  leftOuterX = -outerW / 2,
): THREE.Shape {
  const shape = new THREE.Shape();
  const hwOut = outerW / 2;
  const hwIn = innerW / 2;
  const r = Math.max(0.1, Math.min(innerR, hwIn - 0.05, zTop - troughZ - 0.1));

  // Outer bottom-left -> bottom-right -> top-right -> inner top-right -> U-trough -> inner top-left -> top-left
  shape.moveTo(leftOuterX, zBottom);
  shape.lineTo(hwOut, zBottom);
  shape.lineTo(hwOut, zTop);
  shape.lineTo(hwIn, zTop);
  if (innerR > 0.15) {
    shape.lineTo(hwIn, troughZ + r);
    shape.absarc(hwIn - r, troughZ + r, r, 0, -Math.PI / 2, true);
    shape.lineTo(-hwIn + r, troughZ);
    shape.absarc(-hwIn + r, troughZ + r, r, -Math.PI / 2, Math.PI, true);
  } else {
    shape.lineTo(hwIn, troughZ);
    shape.lineTo(-hwIn, troughZ);
  }
  shape.lineTo(-hwIn, zTop);
  shape.lineTo(leftOuterX, zTop);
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

export function buildTrayPreviewGroup(
  config: GeneratorConfig,
  dims: ComputedDimensions,
  trayMat: THREE.Material,
  accentMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();
  const isGridfinity = config.baseMode !== 'flat-bottom';
  const useUTrough = dims.effectiveInnerBottomRadius > 0.2;
  const useChannelMode = useUTrough || !dims.hasFrontCap || !dims.hasBackCap;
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
    upperShape.holes.push(createSlottedInnerHole(dims));

    const upperMesh = new THREE.Mesh(
      extrudeXYToThreeUp(upperShape, upperWallHeight, dims.slotBottomZ),
      trayMat,
    );
    upperMesh.castShadow = true;
    upperMesh.receiveShadow = true;
    group.add(upperMesh);
  } else {
    // Channel / U-trough interior with configurable front/back end caps
    const wallStartZ = dims.slotBottomZ;

    const endWallH = Math.max(1, dims.outerHeight - wallStartZ);
    const yInStart = dims.cavityYStart;
    const yInEnd = dims.cavityYEnd;
    const capThickness = Math.max(0.5, (dims.outerLength - dims.innerLength) / 2);

    if (dims.hasFrontCap) {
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

    if (dims.hasBackCap) {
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

    // Interior channel segments between slots + slot groove segments
    const halfSw = dims.slotWidth / 2;
    const slots = dims.slotPositionsY
      .filter((y) => y - halfSw > yInStart + 0.3 && y + halfSw < yInEnd - 0.3)
      .sort((a, b) => a - b);

    const chanR = useUTrough ? dims.effectiveInnerBottomRadius : 0;
    const chanBottomZ = useUTrough ? dims.troughBottomZ : dims.slotBottomZ;
    const grooveDrop = useUTrough ? dims.bottomSlotDepth : 0;

    const normalShape = createUTroughCrossSectionShape(
      dims.outerWidth,
      wallStartZ,
      dims.outerHeight,
      dims.innerWidth,
      chanBottomZ,
      chanR,
      leftChannelOuterX,
    );
    const grooveShape = createUTroughCrossSectionShape(
      dims.outerWidth,
      wallStartZ,
      dims.outerHeight,
      dims.innerWidth + 2 * dims.effectiveSlotDepth,
      chanBottomZ - grooveDrop,
      useUTrough ? chanR + dims.effectiveSlotDepth : 0,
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
      const socketH = Math.max(4, dims.outerHeight - socketZ);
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
): THREE.Group {
  const group = new THREE.Group();
  const w = dims.dividerWidth;
  const h = dims.dividerHeight;
  const t = config.dividerThickness;

  if (config.dividerStyle === 'cradle-v') {
    const notchW = Math.max(4, w * 0.65);
    const notchD = Math.min(7, h * 0.42);
    const r = Math.min(dims.dividerBottomRadius, w / 2 - 0.1, h - notchD - 0.5);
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
  const rBot = Math.min(dims.dividerBottomRadius, w / 2 - 0.1, h - 1.0);
  let baseMesh: THREE.Mesh;
  if (rBot > 0.2) {
    const divShape = new THREE.Shape();
    divShape.moveTo(-w / 2 + rBot, 0);
    divShape.lineTo(w / 2 - rBot, 0);
    divShape.absarc(w / 2 - rBot, rBot, rBot, -Math.PI / 2, 0, false);
    divShape.lineTo(w / 2, h);
    divShape.lineTo(-w / 2, h);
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
    const baseGeo = new THREE.BoxGeometry(w, h, t);
    baseMesh = new THREE.Mesh(baseGeo, divMat);
    baseMesh.position.set(0, h / 2, 0);
  }
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // Stepped angled label tab
  if (config.dividerStyle === 'stepped-label') {
    const tabW = Math.min(config.labelTabWidth, w * 0.6);
    const tabH = Math.min(6.5, h * 0.4);
    const tabGroup = new THREE.Group();
    tabGroup.position.set(-w / 2 + tabW / 2 + dims.labelTabOffsetX, h, 0);
    tabGroup.rotation.x = THREE.MathUtils.degToRad(-config.labelAngleDeg);

    const tabGeo = new THREE.BoxGeometry(tabW, tabH, Math.max(0.4, t - 0.04));
    const tabMesh = new THREE.Mesh(tabGeo, divMat);
    tabMesh.position.set(0, tabH / 2 + 0.02, 0);
    tabMesh.castShadow = true;
    tabGroup.add(tabMesh);

    if (label) {
      const tex = createLabelTexture(label);
      const labelMat = new THREE.MeshBasicMaterial({ map: tex });
      const labelPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(tabW * 0.88, tabH * 0.78),
        labelMat,
      );
      labelPlane.position.set(0, tabH * 0.5, t / 2 + 0.05);
      tabGroup.add(labelPlane);
    }

    group.add(tabGroup);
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
    for (let i = 0; i < count; i++) {
      const lbl = config.labels[i] ?? '';
      const div = buildDividerPreviewGroup(config, dims, lbl, divMat);
      div.position.set(0, dims.slotBottomZ, -dims.slotPositionsY[i]);
      root.add(div);
    }
  } else if (config.partMode === 'divider') {
    const lbl = config.labels[0] ?? '3.5';
    const div = buildDividerPreviewGroup(config, dims, lbl, divMat);
    // Lay flat with front label face (+Z local) pointing UP (+Y world)
    div.rotation.x = Math.PI / 2;
    div.position.set(0, config.dividerThickness / 2, -dims.dividerHeight / 2);
    root.add(div);
  } else if (config.partMode === 'divider-plate') {
    const cols = Math.max(1, config.plateColumns);
    const stepX = dims.dividerWidth + config.plateSpacing;
    const stepZ = dims.dividerHeight + 8 + config.plateSpacing;
    const labels = config.labels.length > 0 ? config.labels : ['1.0'];
    const rows = Math.ceil(labels.length / cols);
    const offsetX = -((Math.min(cols, labels.length) - 1) * stepX) / 2;
    const offsetZ = -((rows - 1) * stepZ) / 2;

    labels.forEach((lbl, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const div = buildDividerPreviewGroup(config, dims, lbl, divMat);
      div.rotation.x = Math.PI / 2;
      div.position.set(
        offsetX + col * stepX,
        config.dividerThickness / 2,
        offsetZ + row * stepZ - dims.dividerHeight / 2,
      );
      root.add(div);
    });
  }

  return root;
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
