export type PartMode = 'assembly' | 'tray' | 'divider' | 'divider-plate';

export type WidthMode = '0.5U' | '0.75U' | '1U' | '1.5U' | '2U' | '3U' | 'custom';

export type LengthMode = 'units' | 'custom';

export type BaseMode = 'gridfinity-standard' | 'flat-bottom';

export type InterlockSides = 'x' | 'y' | 'both';

export type MagnetHoleShape = 'circle' | 'star';

export type DividerStyle = 'flat' | 'stepped-label' | 'cradle-v';

export type EndCapMode = 'both' | 'front' | 'back' | 'none';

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
  labelTabWidth: number;
  labelAngleDeg: number;
  dividerHeightOffset: number;
  previewDividerCount: number;

  // Batch labels & plate layout
  labelPreset: LabelPreset;
  labels: string[];
  plateColumns: number;
  plateSpacing: number;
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
  labelTabWidth: 10.0,
  labelAngleDeg: 35,
  dividerHeightOffset: 0,
  previewDividerCount: 5,

  labelPreset: 'metric-drills',
  labels: LABEL_PRESETS['metric-drills'].slice(0, 8),
  plateColumns: 4,
  plateSpacing: 4.0,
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
  'labelTabWidth',
  'labelAngleDeg',
  'dividerHeightOffset',
  'enableInterlocks',
  'interlockSides',
  'interlockTolerance',
] as const;

export type ModularLockKey = (typeof MODULAR_LOCK_KEYS)[number];

export const MODULAR_LOCK_SET: ReadonlySet<string> = new Set(MODULAR_LOCK_KEYS);

export const MODULAR_MATING_SUMMARY = [
  'Wall height, wall thickness, & inner bottom corner radius (ensures flush end-to-end U-channel alignment)',
  'Base profile (Gridfinity Standard / Flat Bottom), floor thickness (≥2mm), & bottom rounding',
  'Slot pitch, divider thickness, slot clearance/depth, & divider style (keeps dividers interchangeable)',
  'Interlock geometry & tolerance (ensures dovetails mate across trays)',
  'Magnet hole profile (Circular vs. Star Press-Fit), diameter, & depth',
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
];
