import type { GeneratorConfig } from '../types/config';
import {
  computeDimensions,
  computeDividerPlateLayout,
  DOVETAIL_DEPTH,
  DOVETAIL_HEAD_W,
  DOVETAIL_NECK_W,
  STACKING_LIP_HEIGHT,
} from './dimensions';

function esc(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function generateOpenSCAD(config: GeneratorConfig): string {
  const dims = computeDimensions(config);
  const plateLayout = computeDividerPlateLayout(config, dims);
  const labelsArray = config.labels.map((l) => `"${esc(l)}"`).join(', ');
  const lanesArray = dims.lanes
    .map(
      (ln) =>
        `  [${ln.centerX.toFixed(3)}, ${ln.innerWidth.toFixed(3)}, ${ln.effectiveInnerBottomRadius.toFixed(3)}, ${ln.effectiveSlotDepth.toFixed(3)}, ${ln.dividerWidth.toFixed(3)}, ${ln.dividerBottomRadius.toFixed(3)}, ${ln.scoopRadius.toFixed(3)}]`,
    )
    .join(',\n');
  const plateItemsArray = plateLayout.items
    .map(
      (it) =>
        `  [${it.x.toFixed(3)}, ${it.y.toFixed(3)}, "${esc(it.label)}", ${it.dividerWidth.toFixed(3)}, ${it.dividerBottomRadius.toFixed(3)}]`,
    )
    .join(',\n');

  return `// ============================================================================
// UTray Generator — Parametric OpenSCAD Source
// Modular Gridfinity U-channel tooling trays & 14mm pitch dividers with
// angled/stepped labels.
// Generated for: ${config.widthMode} (${dims.outerWidth}mm) x ${dims.outerLength}mm x ${dims.totalHeight}mm
// ============================================================================

/* [Part Selection] */
// "assembly", "tray", "divider", or "divider-plate"
part_mode = "${config.partMode}"; // [assembly, tray, divider, divider-plate]

/* [Tray Dimensions] */
outer_width = ${dims.outerWidth};
outer_length = ${dims.outerLength};
wall_height = ${dims.outerHeight};
wall_thickness = ${config.wallThickness};
floor_thickness = ${Math.max(2.0, config.floorThickness)};
outer_corner_radius = ${dims.outerCornerRadius};
upper_corner_radius = ${dims.effectiveOuterCornerRadius};
end_caps = "${config.endCaps}"; // [both, front, back, none]

/* [Multi-Lane Channels] */
lane_count = ${dims.laneCount};
lane_mode = "${config.laneMode}"; // [uniform, custom]
lane_divider_thickness = ${dims.effectiveLaneDividerThickness};
// [center_x, inner_width, inner_bottom_radius, slot_depth, divider_width, divider_bottom_radius, scoop_radius]
lanes = [
${lanesArray}
];

/* [Base, Stacking Lip & Finger Scoop] */
base_mode = "${config.baseMode}"; // [gridfinity-standard, flat-bottom]
grid_unit = 42.0;
grid_clearance = ${config.gridClearance};
foot_height = (base_mode == "gridfinity-standard") ? 4.75 : 0;
bottom_rounding = ${dims.effectiveBottomRounding};
inner_bottom_radius = ${dims.effectiveInnerBottomRadius};
enable_stacking_lip = ${dims.stackingLipEnabled ? 'true' : 'false'};
enable_finger_scoop = ${dims.fingerScoopEnabled ? 'true' : 'false'};
scoop_radius = ${dims.scoopRadius};
enable_magnets = ${config.enableMagnets ? 'true' : 'false'};
magnet_hole_shape = "${config.magnetHoleShape}"; // [circle, star]
magnet_diameter = ${dims.effectiveMagnetDiameter};
magnet_depth = ${dims.effectiveMagnetDepth || config.magnetDepth};

/* [Tray-to-Tray Interlocks] */
enable_interlocks = ${config.enableInterlocks ? 'true' : 'false'};
interlock_sides = "${config.interlockSides}"; // [x, y, both]
interlock_tolerance = ${config.interlockTolerance};
dovetail_depth = ${DOVETAIL_DEPTH};
dovetail_neck_w = ${DOVETAIL_NECK_W};
dovetail_head_w = ${DOVETAIL_HEAD_W};
dovetail_wall_allowance = dovetail_depth + 0.8;

/* [Slots & Dividers] */
slot_pitch = ${config.slotPitch};
divider_thickness = ${config.dividerThickness};
slot_clearance = ${config.slotClearance};
slot_depth = ${dims.effectiveSlotDepth};
divider_style = "${config.dividerStyle}"; // [flat, stepped-label, cradle-v]
label_relief_mode = "${config.labelReliefMode}"; // [embossed, debossed, flush-inlay]
label_tab_width = ${config.labelTabWidth};
label_angle_deg = ${config.labelAngleDeg};
divider_height_offset = ${config.dividerHeightOffset};
preview_divider_count = ${config.previewDividerCount};

/* [Labels & Batch Plate] */
labels = [${labelsArray}];
plate_columns = ${config.plateColumns};
plate_spacing = ${config.plateSpacing};
// Centered (0, 0) divider plate items: [x, y, label, divider_width, divider_bottom_radius]
plate_items = [
${plateItemsArray}
];

$fn = 32;

// Derived values (live parametric expressions for Customizer compatibility)
has_front_cap = (end_caps == "both" || end_caps == "front");
has_back_cap = (end_caps == "both" || end_caps == "back");
stacking_lip_enabled = enable_stacking_lip && (base_mode == "gridfinity-standard");
stacking_lip_height = stacking_lip_enabled ? ${STACKING_LIP_HEIGHT} : 0;
total_height = wall_height + stacking_lip_height;
has_front_lip = stacking_lip_enabled && has_front_cap;
has_back_lip = stacking_lip_enabled && has_back_cap;
has_x_interlock_req = enable_interlocks && (interlock_sides == "x" || interlock_sides == "both");
has_y_interlock_req = enable_interlocks && (interlock_sides == "y" || interlock_sides == "both");
effective_wall_x = wall_thickness + (has_x_interlock_req ? dovetail_wall_allowance : 0);
effective_wall_y = wall_thickness + (has_y_interlock_req ? dovetail_wall_allowance : 0);
inner_width = max(6, outer_width - 2 * effective_wall_x);
inner_length = max(10, outer_length - 2 * effective_wall_y);
inner_radius = max(0.5, upper_corner_radius - effective_wall_x);

floor_z = (base_mode == "gridfinity-standard") ? (foot_height + max(2.0, floor_thickness)) : max(2.0, floor_thickness);
trough_bottom_z = floor_z;
bottom_slot_depth = (inner_bottom_radius > 0.2) ? min(slot_depth, max(0.4, max(2.0, floor_thickness) - 0.8)) : 0;
slot_bottom_z = (inner_bottom_radius > 0.2) ? (trough_bottom_z - bottom_slot_depth) : floor_z;

dovetail_tab_z = foot_height + 1.0;
dovetail_tab_h = max(0, wall_height - dovetail_tab_z - 0.6);
dovetail_enabled = enable_interlocks && (dovetail_tab_h >= 4.0);
has_x_interlock = has_x_interlock_req && dovetail_enabled;
has_y_front_interlock = has_y_interlock_req && has_front_cap && dovetail_enabled;
has_y_back_interlock = has_y_interlock_req && has_back_cap && dovetail_enabled;
dovetail_positions_y = (outer_length >= 70) ? [-outer_length * 0.25, outer_length * 0.25] : [0];

slot_width = divider_thickness + 2 * slot_clearance;
divider_width = len(lanes) > 0 ? lanes[0][4] : (inner_width + 2 * slot_depth - 2 * slot_clearance);
divider_height = max(4, (wall_height - slot_bottom_z) + divider_height_offset);
divider_bottom_radius = len(lanes) > 0 ? lanes[0][5] : ((inner_bottom_radius > 0.2) ? max(0, inner_bottom_radius + slot_depth - slot_clearance) : 0);
label_tab_offset_x = min(1.5, max(0, (divider_width - min(label_tab_width, divider_width * 0.6)) / 2));
label_bend_z = ${dims.labelBendZ};
label_face_slant_h = ${dims.labelFaceSlantH};

cavity_y_start = -outer_length / 2 + (has_front_cap ? effective_wall_y : 0);
cavity_y_end = outer_length / 2 - (has_back_cap ? effective_wall_y : 0);
span_start = cavity_y_start + (has_front_cap ? 5 : 3);
span_end = cavity_y_end - (has_back_cap ? 5 : 3);
usable_span_y = max(0, span_end - span_start);
slot_count = (usable_span_y >= slot_width) ? (floor(usable_span_y / max(4, slot_pitch)) + 1) : 0;
slot_positions_y = (slot_count > 0)
  ? [for (i = [0 : slot_count - 1]) ((span_start + span_end) / 2 - ((slot_count - 1) * max(4, slot_pitch)) / 2 + i * max(4, slot_pitch))]
  : [];
foot_cells = [
${dims.footCells
  .map(
    (c) =>
      `  [${c.cx.toFixed(3)}, ${c.cy.toFixed(3)}, ${c.width.toFixed(3)}, ${c.length.toFixed(3)}, ${c.cornerRadius.toFixed(3)}]`,
  )
  .join(',\n')}
];
magnet_positions = [
${dims.magnetPositions.map((m) => `  [${m.x.toFixed(3)}, ${m.y.toFixed(3)}]`).join(',\n')}
];

// ============================================================================
// Helpers
// ============================================================================
module rounded_rect_2d(w, l, r) {
  rr = min(r, w / 2 - 0.01, l / 2 - 0.01);
  offset(r = rr)
    square([w - 2 * rr, l - 2 * rr], center = true);
}

module gridfinity_foot(w, l, r) {
  // Exact 4.75mm Gridfinity foot profile: 0.8mm 45deg, 1.8mm straight, 2.15mm 45deg
  inset_total = 2.95; // 0.8 + 2.15 per side
  w_bot = max(2, w - 2 * inset_total);
  l_bot = max(2, l - 2 * inset_total);
  w_mid = max(2, w - 2 * 2.15);
  l_mid = max(2, l - 2 * 2.15);
  r_bot = max(0.4, r - inset_total);
  r_mid = max(0.4, r - 2.15);

  hull() {
    linear_extrude(0.01) rounded_rect_2d(w_bot, l_bot, r_bot);
    translate([0, 0, 0.8]) linear_extrude(0.01) rounded_rect_2d(w_mid, l_mid, r_mid);
  }
  translate([0, 0, 0.8])
    linear_extrude(1.8) rounded_rect_2d(w_mid, l_mid, r_mid);
  translate([0, 0, 2.6])
    hull() {
      linear_extrude(0.01) rounded_rect_2d(w_mid, l_mid, r_mid);
      translate([0, 0, 2.15]) linear_extrude(0.01) rounded_rect_2d(w, l, r);
    }
}

module stacking_lip_rail_2d() {
  polygon([
    [0, -0.02],
    [2.6, -0.02],
    [1.9, 0.7],
    [1.9, 2.5],
    [0.25, 4.4],
    [0, 4.4]
  ]);
}

module stacking_lip() {
  if (stacking_lip_enabled) {
    z0 = wall_height;
    if (has_front_lip && has_back_lip) {
      difference() {
        translate([0, 0, z0 - 0.02])
          linear_extrude(4.42)
            rounded_rect_2d(outer_width, outer_length, upper_corner_radius);
        union() {
          translate([0, 0, z0 - 0.05])
            hull() {
              linear_extrude(0.01)
                rounded_rect_2d(max(2, outer_width - 5.2), max(2, outer_length - 5.2), max(0.3, upper_corner_radius - 2.6));
              translate([0, 0, 0.75])
                linear_extrude(0.01)
                  rounded_rect_2d(max(2, outer_width - 3.8), max(2, outer_length - 3.8), max(0.3, upper_corner_radius - 1.9));
            }
          translate([0, 0, z0 + 0.7])
            linear_extrude(1.8)
              rounded_rect_2d(max(2, outer_width - 3.8), max(2, outer_length - 3.8), max(0.3, upper_corner_radius - 1.9));
          translate([0, 0, z0 + 2.5])
            hull() {
              linear_extrude(0.01)
                rounded_rect_2d(max(2, outer_width - 3.8), max(2, outer_length - 3.8), max(0.3, upper_corner_radius - 1.9));
              translate([0, 0, 1.95])
                linear_extrude(0.05)
                  rounded_rect_2d(max(2, outer_width - 0.5), max(2, outer_length - 0.5), max(0.3, upper_corner_radius - 0.25));
            }
        }
      }
    } else {
      // Side (-X / +X) stacking lip rails
      translate([-outer_width / 2, 0, z0])
        rotate([90, 0, 0])
          linear_extrude(outer_length, center = true)
            stacking_lip_rail_2d();
      translate([outer_width / 2, 0, z0])
        rotate([90, 0, 0])
          scale([-1, 1, 1])
            linear_extrude(outer_length, center = true)
              stacking_lip_rail_2d();
      // Omit lip on open ends
      if (has_front_lip) {
        translate([0, -outer_length / 2, z0])
          rotate([90, 0, 90])
            linear_extrude(outer_width, center = true)
              stacking_lip_rail_2d();
      }
      if (has_back_lip) {
        translate([0, outer_length / 2, z0])
          rotate([90, 0, -90])
            linear_extrude(outer_width, center = true)
              stacking_lip_rail_2d();
      }
    }
  }
}

module u_trough_2d(w, h, r) {
  rr = min(r, w / 2 - 0.05, h - 0.1);
  if (rr > 0.2) {
    hull() {
      translate([-(w / 2 - rr), rr]) circle(r = rr);
      translate([ (w / 2 - rr), rr]) circle(r = rr);
      translate([0, h - 0.5]) square([w, 1.0], center = true);
    }
  } else {
    translate([0, h / 2]) square([w, h], center = true);
  }
}

module star_magnet_hole(d, h, points = 6) {
  r_in = d / 2;
  r_out = r_in + 0.45;
  pts = [for (i = [0 : points * 2 - 1])
    let(a = i * 180 / points, r = (i % 2 == 0) ? r_out : r_in)
    [cos(a) * r, sin(a) * r]
  ];
  linear_extrude(h)
    polygon(pts);
}

module dovetail_profile(h, depth, neck_w, head_w, tol = 0) {
  d = depth + tol;
  nw = neck_w + tol * 2;
  hw = head_w + tol * 2;
  linear_extrude(h)
    polygon([
      [-nw / 2, -0.2],
      [ nw / 2, -0.2],
      [ hw / 2, d],
      [-hw / 2, d]
    ]);
}

// ============================================================================
// Tray Module
// ============================================================================
module slotbit_tray() {
  difference() {
    union() {
      if (base_mode == "gridfinity-standard") {
        // Upper tray body starts at Z = foot_height (4.75mm)
        translate([0, 0, foot_height])
          linear_extrude(wall_height - foot_height)
            rounded_rect_2d(outer_width, outer_length, upper_corner_radius);

        // Standard Gridfinity feet
        for (c = foot_cells) {
          translate([c[0], c[1], 0])
            gridfinity_foot(c[2], c[3], c[4]);
        }
      } else {
        // Flat-bottom body with optional bottom edge rounding
        if (bottom_rounding > 0.05) {
          hull() {
            linear_extrude(0.01)
              rounded_rect_2d(max(4, outer_width - 2 * bottom_rounding), max(4, outer_length - 2 * bottom_rounding), max(0.4, upper_corner_radius - bottom_rounding));
            translate([0, 0, bottom_rounding])
              linear_extrude(0.01)
                rounded_rect_2d(outer_width, outer_length, upper_corner_radius);
          }
          translate([0, 0, bottom_rounding])
            linear_extrude(wall_height - bottom_rounding)
              rounded_rect_2d(outer_width, outer_length, upper_corner_radius);
        } else {
          linear_extrude(wall_height)
            rounded_rect_2d(outer_width, outer_length, upper_corner_radius);
        }
      }

      // Optional 4.4mm Gridfinity stacking lip (omits open ends)
      stacking_lip();

      // Male dovetail interlock tabs (+X and/or +Y on closed back)
      if (dovetail_enabled) {
        if (has_x_interlock) {
          for (sy = dovetail_positions_y) {
            translate([outer_width / 2, sy, dovetail_tab_z + 0.2])
              rotate([0, 0, -90])
                dovetail_profile(max(3.5, dovetail_tab_h - 0.2), dovetail_depth, dovetail_neck_w, dovetail_head_w, 0);
          }
        }
        if (has_y_back_interlock) {
          translate([0, outer_length / 2, dovetail_tab_z + 0.2])
            dovetail_profile(max(3.5, dovetail_tab_h - 0.2), dovetail_depth, dovetail_neck_w, dovetail_head_w, 0);
        }
      }
    }

    cut_y_start = has_front_cap ? cavity_y_start : -outer_length / 2 - 1.0;
    cut_y_end = has_back_cap ? cavity_y_end : outer_length / 2 + 1.0;
    cut_y_len = cut_y_end - cut_y_start;
    cut_y_mid = (cut_y_start + cut_y_end) / 2;
    cav_top_overshoot = stacking_lip_enabled ? 0.02 : 1.0;

    // Multi-lane channels and divider grooves
    for (ln = lanes) {
      cx = ln[0];
      iw = ln[1];
      ir = ln[2];
      sd = ln[3];

      if (ir > 0.2) {
        // Curved U-trough interior cavity along Y
        translate([cx, cut_y_mid, trough_bottom_z])
          rotate([90, 0, 0])
            linear_extrude(cut_y_len, center = true)
              u_trough_2d(iw, wall_height - trough_bottom_z + cav_top_overshoot, ir);

        // Continuous curved U-grooves for dividers
        for (sy = slot_positions_y) {
          translate([cx, sy, trough_bottom_z - bottom_slot_depth])
            rotate([90, 0, 0])
              linear_extrude(slot_width, center = true)
                u_trough_2d(iw + 2 * sd, wall_height - (trough_bottom_z - bottom_slot_depth) + cav_top_overshoot, ir + sd);
        }
      } else {
        // Main interior pocket above Z = slot_bottom_z
        translate([cx, cut_y_mid, slot_bottom_z])
          linear_extrude(wall_height - slot_bottom_z + cav_top_overshoot)
            rounded_rect_2d(iw, cut_y_len, (lane_count == 1 && has_front_cap && has_back_cap) ? inner_radius : 0.1);

        // Vertical divider slots on left & right inner walls (starting strictly at slot_bottom_z)
        slot_center_x = iw / 2 + (sd - 0.5) / 2;
        for (sy = slot_positions_y) {
          translate([cx - slot_center_x, sy, slot_bottom_z])
            linear_extrude(wall_height - slot_bottom_z + cav_top_overshoot)
              square([sd + 0.5, slot_width], center = true);
          translate([cx + slot_center_x, sy, slot_bottom_z])
            linear_extrude(wall_height - slot_bottom_z + cav_top_overshoot)
              square([sd + 0.5, slot_width], center = true);
        }
      }
    }

    // Optional semicircular finger scoop cutouts on closed end caps (cuts cleanly through stacking lip)
    if (enable_finger_scoop) {
      scoop_inward = max(effective_wall_y + 1.0, stacking_lip_enabled ? 3.2 : effective_wall_y + 1.0);
      scoop_outward = 0.8;
      scoop_cut_len = scoop_inward + scoop_outward;
      scoop_center_offset = (scoop_inward - scoop_outward) / 2;
      for (ln = lanes) {
        cx = ln[0];
        sr = ln[6];
        if (sr > 0.2) {
          if (has_front_cap) {
            translate([cx, -outer_length / 2 + scoop_center_offset, wall_height - sr])
              rotate([90, 0, 0])
                linear_extrude(scoop_cut_len, center = true)
                  u_trough_2d(2 * sr, total_height - (wall_height - sr) + 1.0, sr);
          }
          if (has_back_cap) {
            translate([cx, outer_length / 2 - scoop_center_offset, wall_height - sr])
              rotate([90, 0, 0])
                linear_extrude(scoop_cut_len, center = true)
                  u_trough_2d(2 * sr, total_height - (wall_height - sr) + 1.0, sr);
          }
        }
      }
    }

    // Optional Gridfinity magnet holes (circle or star press-fit)
    if (enable_magnets && base_mode == "gridfinity-standard") {
      for (m = magnet_positions) {
        translate([m[0], m[1], -0.1]) {
          if (magnet_hole_shape == "star") {
            star_magnet_hole(magnet_diameter, magnet_depth + 0.1, 6);
          } else {
            cylinder(d = magnet_diameter, h = magnet_depth + 0.1);
          }
        }
      }
    }

    // Female dovetail interlock sockets (-X and/or -Y on closed front), open at top for slide-in
    if (dovetail_enabled) {
      socket_z = dovetail_tab_z - interlock_tolerance;
      socket_h = max(4, total_height - socket_z + 1.0);
      if (has_x_interlock) {
        for (sy = dovetail_positions_y) {
          translate([-outer_width / 2, sy, socket_z])
            rotate([0, 0, -90])
              dovetail_profile(socket_h, dovetail_depth, dovetail_neck_w, dovetail_head_w, interlock_tolerance);
        }
      }
      if (has_y_front_interlock) {
        translate([0, -outer_length / 2, socket_z])
          dovetail_profile(socket_h, dovetail_depth, dovetail_neck_w, dovetail_head_w, interlock_tolerance);
      }
    }
  }
}

// ============================================================================
// Divider Module
// ============================================================================
module slotbit_divider_sized(label_text = "", div_w = divider_width, div_r = divider_bottom_radius) {
  stem_h = (divider_style == "stepped-label") ? label_bend_z : divider_height;
  rise = max(1.5, divider_height - label_bend_z);
  ang = max(10, min(65, label_angle_deg));
  y_run = rise * tan(ang);
  font_sz = max(1.6, min(4.2, (div_w - 3.0) / (max(1, len(label_text)) * 0.64), label_face_slant_h * 0.65));

  difference() {
    union() {
      // Base divider plate (with rounded bottom corners matching U-trough)
      if (div_r > 0.2) {
        rotate([90, 0, 0])
          linear_extrude(divider_thickness, center = true)
            u_trough_2d(div_w, stem_h, div_r);
      } else {
        translate([0, 0, stem_h / 2])
          cube([div_w, divider_thickness, stem_h], center = true);
      }

      // Full-width angled label plate flush with divider_height
      if (divider_style == "stepped-label") {
        rotate([90, 0, 90])
          linear_extrude(div_w, center = true)
            polygon([
              [-divider_thickness / 2, label_bend_z - 0.1],
              [-divider_thickness / 2 - y_run, divider_height],
              [ divider_thickness / 2 - y_run, divider_height],
              [ divider_thickness / 2, label_bend_z - 0.1]
            ]);

        if (label_relief_mode == "embossed" && len(label_text) > 0) {
          translate([0, divider_thickness / 2 - y_run / 2, (label_bend_z + divider_height) / 2])
            rotate([90 - ang, 0, 180])
              translate([0, 0, -0.2])
                linear_extrude(0.8)
                  text(label_text, size = font_sz, halign = "center", valign = "center", font = "Liberation Sans:style=Bold");
        }
      }
    }

    // Cradle V-notch
    if (divider_style == "cradle-v") {
      notch_w = max(4, div_w * 0.65);
      notch_d = min(7, divider_height * 0.42);
      translate([0, 0, divider_height + 0.1])
        rotate([90, 0, 0])
          linear_extrude(divider_thickness + 1.0, center = true)
            polygon([
              [-notch_w / 2, 0],
              [ notch_w / 2, 0],
              [0, -notch_d]
            ]);
    }

    // Debossed or flush-inlay recess on angled label face
    if (divider_style == "stepped-label" && label_relief_mode != "embossed" && len(label_text) > 0) {
      translate([0, divider_thickness / 2 - y_run / 2, (label_bend_z + divider_height) / 2])
        rotate([90 - ang, 0, 180])
          translate([0, 0, -0.6])
            linear_extrude(0.8)
              text(label_text, size = font_sz, halign = "center", valign = "center", font = "Liberation Sans:style=Bold");
    }
  }

  // Separate flush inlay text body (zero-protrusion)
  if (divider_style == "stepped-label" && label_relief_mode == "flush-inlay" && len(label_text) > 0) {
    color("#F8FAFC")
      translate([0, divider_thickness / 2 - y_run / 2, (label_bend_z + divider_height) / 2])
        rotate([90 - ang, 0, 180])
          translate([0, 0, -0.6])
            linear_extrude(0.6)
              text(label_text, size = font_sz, halign = "center", valign = "center", font = "Liberation Sans:style=Bold");
  }
}

module slotbit_divider(label_text = "") {
  slotbit_divider_sized(label_text, divider_width, divider_bottom_radius);
}

// ============================================================================
// Batch Divider Plate Module (flat on build plate, centered at (0, 0))
// ============================================================================
module slotbit_divider_plate(lbls = labels) {
  if (len(plate_items) > 0 && lbls == labels) {
    for (item = plate_items) {
      translate([item[0], item[1] - divider_height / 2, divider_thickness / 2])
        rotate([-90, 0, 0])
          slotbit_divider_sized(item[2], item[3], item[4]);
    }
  } else {
    cols = max(1, plate_columns);
    step_x = divider_width + plate_spacing;
    step_y = divider_height + 8 + plate_spacing;
    rows = ceil(len(lbls) / cols);
    for (i = [0 : len(lbls) - 1]) {
      col = i % cols;
      row = floor(i / cols);
      translate([
        (col - (min(cols, len(lbls)) - 1) / 2) * step_x,
        ((rows - 1) / 2 - row) * step_y - divider_height / 2,
        divider_thickness / 2
      ])
        rotate([-90, 0, 0])
          slotbit_divider_sized(lbls[i], divider_width, divider_bottom_radius);
    }
  }
}

// ============================================================================
// Entry Point
// ============================================================================
if (part_mode == "tray") {
  slotbit_tray();
} else if (part_mode == "divider") {
  translate([0, -divider_height / 2, divider_thickness / 2])
    rotate([-90, 0, 0])
      slotbit_divider(len(labels) > 0 ? labels[0] : "3.5");
} else if (part_mode == "divider-plate") {
  slotbit_divider_plate(labels);
} else {
  // Assembly preview across all parallel lanes
  slotbit_tray();
  n_show = min(preview_divider_count, len(slot_positions_y));
  for (ln = lanes) {
    for (i = [0 : n_show - 1]) {
      lbl = i < len(labels) ? labels[i] : "";
      translate([ln[0], slot_positions_y[i], slot_bottom_z])
        slotbit_divider_sized(lbl, ln[4], ln[5]);
    }
  }
}
`;
}
