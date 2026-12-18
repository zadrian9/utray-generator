export type PartMode = 'assembly' | 'tray' | 'divider' | 'divider-plate';

export type WidthMode = '0.5U' | '0.75U' | '1U' | '1.5U' | '2U' | '3U' | 'custom';

export type LengthMode = 'units' | 'custom';

export type BaseMode = 'gridfinity-standard' | 'flat-bottom';

export type InterlockSides = 'x' | 'y' | 'both';

export type MagnetHoleShape = 'circle' | 'star';

export type DividerStyle = 'flat' | 'stepped-label' | 'cradle-v';

export type LabelReliefMode = 'embossed' | 'debossed' | 'flush-inlay';

export type EndCapMode = 'both' | 'front' | 'back' | 'none';

export type LaneMode = 'uniform' | 'custom';

export type PrinterBedPreset =
  | 'none'
  | 'bambu-a1-mini'
  | 'bambu-x1-p1'
  | 'prusa-mk4'
  | 'ender-3'
  | 'custom';

export interface PrinterBedPresetSpec {
  id: PrinterBedPreset;
  name: string;
  widthMm: number;
  depthMm: number;
}

export const PRINTER_BED_PRESETS: Record<PrinterBedPreset, PrinterBedPresetSpec> = {
  none: { id: 'none', name: 'Off (No Bed Check)', widthMm: 0, depthMm: 0 },
  'bambu-a1-mini': {
    id: 'bambu-a1-mini',
    name: 'Bambu A1 Mini (180×180)',
    widthMm: 180,
    depthMm: 180,
  },
  'bambu-x1-p1': {
    id: 'bambu-x1-p1',
    name: 'Bambu X1/P1/A1 (256×256)',
    widthMm: 256,
    depthMm: 256,
  },
  'prusa-mk4': {
    id: 'prusa-mk4',
    name: 'Prusa MK4/MK3 (250×210)',
    widthMm: 250,
    depthMm: 210,
  },
  'ender-3': {
    id: 'ender-3',
    name: 'Ender-3 / 220×220',
    widthMm: 220,
    depthMm: 220,
  },
  custom: {
    id: 'custom',
    name: 'Custom Build Plate',
    widthMm: 220,
    depthMm: 220,
  },
};

export interface MaterialDensityPreset {
  id: 'pla' | 'petg' | 'abs' | 'asa' | 'tpu';
  name: string;
  densityGCm3: number;
}

export const MATERIAL_PRESETS: MaterialDensityPreset[] = [
  { id: 'pla', name: 'PLA', densityGCm3: 1.24 },
  { id: 'petg', name: 'PETG', densityGCm3: 1.27 },
  { id: 'abs', name: 'ABS', densityGCm3: 1.04 },
  { id: 'asa', name: 'ASA', densityGCm3: 1.07 },
  { id: 'tpu', name: 'TPU', densityGCm3: 1.21 },
];

export type LabelPreset =
  | 'metric-drills'
  | 'imperial-drills'
  | 'metric-taps'
  | 'end-mills'
  | 'custom';

export interface GeneratorConfig {
  partMode: PartMode;

  // Tray X/Y/Z sizing
  widthMode: WidthMode;
  customWidthMm: number;
  lengthMode: LengthMode;
  lengthUnits: number;
  customLengthMm: number;
  wallHeight: number;
  wallThickness: number;
  floorThickness: number;
  innerBottomRadius: number;
  endCaps: EndCapMode;
  gridClearance: number; // default 0.5mm (42 * U - 0.5)
  outerCornerRadius: number;

  // Base & Bitfinity low-profile options
  baseMode: BaseMode;
  bottomRounding: number;
  enableMagnets: boolean;
  magnetHoleShape: MagnetHoleShape;
  magnetDiameter: number;
  magnetDepth: number;

  // Tray-to-tray interlocking clips
  enableInterlocks: boolean;
  interlockSides: InterlockSides;
  interlockTolerance: number;

  // Slotfinity modular divider & slot options
  slotPitch: number;
  dividerThickness: number;
  slotClearance: number;
  slotDepth: number;
  dividerStyle: DividerStyle;
  labelReliefMode: LabelReliefMode;
  labelTabWidth: number;
  labelAngleDeg: number;
  dividerHeightOffset: number;
  previewDividerCount: number;

  // Batch labels & plate layout
  labelPreset: LabelPreset;
  labels: string[];
  plateColumns: number;
  plateSpacing: number;

  // Phase 2A: Multi-lane parallel U-channels
  laneCount: number;
  laneMode: LaneMode;
  customLaneWidthsMm: number[];
  laneDividerThickness: number;

  // Phase 2B: Gridfinity stacking lip & finger scoop
  enableStackingLip: boolean;
  enableFingerScoop: boolean;
  scoopRadius: number;

  // Phase 2C: Printer build plate fit check
  printerBedPreset: PrinterBedPreset;
  bedWidthMm: number;
  bedDepthMm: number;

  // Phase 2E: Filament & mass estimate
  infillPercent: number;
  materialDensity: number;
}

export const LABEL_PRESETS: Record<Exclude<LabelPreset, 'custom'>, string[]> = {
  'metric-drills': [
    '1.0', '1.5', '2.0', '2.5', '3.0', '3.5',
    '4.0', '4.5', '5.0', '5.5', '6.0', '6.5',
    '7.0', '8.0', '9.0', '10.0',
  ],
  'imperial-drills': [
    '1/16', '5/64', '3/32', '7/64', '1/8', '9/64',
    '5/32', '11/64', '3/16', '7/32', '1/4', '5/16',
    '3/8', '7/16', '1/2',
  ],
  'metric-taps': [
    'M2', 'M2.5', 'M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12',
  ],
  'end-mills': [
    '2mm', '3mm', '4mm', '5mm', '6mm', '8mm', '10mm', '12mm',
    '1/8"', '1/4"', '3/8"', '1/2"',
  ],
};

export const DEFAULT_CONFIG: GeneratorConfig = {
  partMode: 'assembly',

  widthMode: '1U',
  customWidthMm: 41.5,
  lengthMode: 'units',
  lengthUnits: 4,
  customLengthMm: 167.5,
  wallHeight: 22,
  wallThickness: 2.4,
  floorThickness: 2.0,
  innerBottomRadius: 10.0,
  endCaps: 'none',
  gridClearance: 0.5,
  outerCornerRadius: 3.75,

  baseMode: 'gridfinity-standard',
  bottomRounding: 1.2,
  enableMagnets: false,
  magnetHoleShape: 'circle',
  magnetDiameter: 6.2,
  magnetDepth: 2.2,

  enableInterlocks: false,
  interlockSides: 'x',
  interlockTolerance: 0.2,

  slotPitch: 14.0,
  dividerThickness: 1.8,
  slotClearance: 0.25,
  slotDepth: 1.2,
  dividerStyle: 'stepped-label',
  labelReliefMode: 'embossed',
  labelTabWidth: 10.0,
  labelAngleDeg: 35,
  dividerHeightOffset: 0,
  previewDividerCount: 5,

  labelPreset: 'metric-drills',
  labels: LABEL_PRESETS['metric-drills'].slice(0, 8),
  plateColumns: 4,
  plateSpacing: 4.0,

  laneCount: 1,
  laneMode: 'uniform',
  customLaneWidthsMm: [],
  laneDividerThickness: 2.0,

  enableStackingLip: false,
  enableFingerScoop: false,
  scoopRadius: 12.0,

  printerBedPreset: 'none',
  bedWidthMm: 256,
  bedDepthMm: 256,

  infillPercent: 15,
  materialDensity: 1.24,
};

export const MODULAR_LOCK_KEYS = [
  'wallHeight',
  'wallThickness',
  'innerBottomRadius',
  'gridClearance',
  'outerCornerRadius',
  'baseMode',
  'floorThickness',
  'bottomRounding',
  'slotPitch',
  'dividerThickness',
  'slotClearance',
  'slotDepth',
  'dividerStyle',
  'labelReliefMode',
  'labelTabWidth',
  'labelAngleDeg',
  'dividerHeightOffset',
  'enableInterlocks',
  'interlockSides',
  'interlockTolerance',
  'laneDividerThickness',
  'enableStackingLip',
] as const;

export type ModularLockKey = (typeof MODULAR_LOCK_KEYS)[number];

export const MODULAR_LOCK_SET: ReadonlySet<string> = new Set(MODULAR_LOCK_KEYS);

export const MODULAR_MATING_SUMMARY = [
  'Wall height, wall thickness, & inner bottom corner radius (ensures flush end-to-end U-channel alignment)',
  'Base profile (Gridfinity Standard / Flat Bottom), floor thickness (≥2mm), & bottom rounding',
  'Slot pitch, divider thickness, slot clearance/depth, & divider style (keeps dividers interchangeable)',
  'Interlock geometry & tolerance (ensures dovetails mate across trays)',
  'Magnet hole profile (Circular vs. Star Press-Fit), diameter, & depth',
  'Lane partition thickness & Gridfinity stacking lip profile (keeps multi-lane blocks and stackable rims compatible)',
];

export interface SavedProfile {
  id: string;
  name: string;
  config: GeneratorConfig;
  modularLocked: boolean;
  schemaVersion: number;
  updatedAt: number;
}

export interface AppPreset {
  id: string;
  name: string;
  description: string;
  patch: Partial<GeneratorConfig>;
}

export const APP_PRESETS: AppPreset[] = [
  {
    id: 'bitfinity-1u',
    name: 'Standard Drill Tray (1U × 4U)',
    description: 'Gridfinity Standard base, 2mm floor, 14mm pitch, stepped drill labels',
    patch: {
      widthMode: '1U',
      lengthMode: 'units',
      lengthUnits: 4,
      wallHeight: 22,
      floorThickness: 2.0,
      baseMode: 'gridfinity-standard',
      slotPitch: 14,
      dividerStyle: 'stepped-label',
      enableInterlocks: false,
      labelPreset: 'metric-drills',
      labels: LABEL_PRESETS['metric-drills'].slice(0, 8),
    },
  },
  {
    id: 'slotfinity-half',
    name: 'Slotfinity Half-Width (0.5U × 5U)',
    description: '20.5mm narrow slot rail for small taps & micro drills',
    patch: {
      widthMode: '0.5U',
      lengthMode: 'units',
      lengthUnits: 5,
      wallHeight: 20,
      floorThickness: 2.0,
      baseMode: 'gridfinity-standard',
      slotPitch: 14,
      dividerStyle: 'stepped-label',
      enableInterlocks: false,
      labelPreset: 'metric-taps',
      labels: LABEL_PRESETS['metric-taps'],
    },
  },
  {
    id: 'slotfinity-2u',
    name: 'Slotfinity Wide Tooling (2U × 4U)',
    description: '83.5mm wide tray for end mills, reamers & long bits',
    patch: {
      widthMode: '2U',
      lengthMode: 'units',
      lengthUnits: 4,
      wallHeight: 26,
      floorThickness: 2.0,
      baseMode: 'gridfinity-standard',
      slotPitch: 14,
      dividerStyle: 'cradle-v',
      enableInterlocks: false,
      labelPreset: 'end-mills',
      labels: LABEL_PRESETS['end-mills'].slice(0, 8),
    },
  },
  {
    id: 'flat-interlock',
    name: 'Flat-Bottom Drawer Interlock (1.5U × 4U)',
    description: 'Zero Gridfinity foot height, 2mm min floor, interlocking dovetail sides',
    patch: {
      widthMode: '1.5U',
      lengthMode: 'units',
      lengthUnits: 4,
      wallHeight: 20,
      floorThickness: 2.0,
      baseMode: 'flat-bottom',
      slotPitch: 14,
      dividerStyle: 'stepped-label',
      enableInterlocks: true,
      interlockSides: 'both',
      enableMagnets: false,
    },
  },
  {
    id: 'multi-lane-2u',
    name: '2-Lane Parallel Block (2U × 4U)',
    description: 'Two parallel U-channels in a 2U Gridfinity block with 2mm center partition',
    patch: {
      widthMode: '2U',
      lengthMode: 'units',
      lengthUnits: 4,
      wallHeight: 22,
      floorThickness: 2.0,
      baseMode: 'gridfinity-standard',
      laneCount: 2,
      laneMode: 'uniform',
      laneDividerThickness: 2.0,
      endCaps: 'both',
      enableStackingLip: false,
      enableFingerScoop: false,
      slotPitch: 14,
      dividerStyle: 'stepped-label',
      enableInterlocks: false,
    },
  },
  {
    id: 'stacking-scooped-1u',
    name: 'Stackable Scooped Bin (1U × 4U)',
    description: 'Closed-end Gridfinity bin with +4.4mm stacking lip and thumb finger scoops',
    patch: {
      widthMode: '1U',
      lengthMode: 'units',
      lengthUnits: 4,
      wallHeight: 24,
      floorThickness: 2.0,
      baseMode: 'gridfinity-standard',
      laneCount: 1,
      endCaps: 'both',
      enableStackingLip: true,
      enableFingerScoop: true,
      scoopRadius: 12.0,
      slotPitch: 14,
      dividerStyle: 'stepped-label',
      enableInterlocks: false,
    },
  },
];
