import React, { useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  Download,
  Info,
  Layers,
  LayoutGrid,
  Lock,
  Magnet,
  Maximize2,
  Printer,
  Scissors,
  Sliders,
  Tag,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  LABEL_PRESETS,
  MATERIAL_PRESETS,
  MODULAR_LOCK_SET,
  MODULAR_MATING_SUMMARY,
  PRINTER_BED_PRESETS,
  type BaseMode,
  type DividerStyle,
  type EndCapMode,
  type GeneratorConfig,
  type InterlockSides,
  type LabelPreset,
  type LaneMode,
  type MagnetHoleShape,
  type PrinterBedPreset,
  type SavedProfile,
  type WidthMode,
} from '../types/config';
import {
  computeBedFit,
  computeDimensions,
  computeSplitSegments,
  computeVolumeEstimate,
  type SplitTraySegment,
} from '../geometry/dimensions';
import { StorageFooter } from './StorageFooter';
import type {
  PersistenceInfo,
  StorageEstimateInfo,
  StorageMode,
} from '../storage/localStorageEngine';

interface ControlPanelProps {
  config: GeneratorConfig;
  onChange: (patch: Partial<GeneratorConfig>) => void;
  modularLocked: boolean;
  onToggleModularLock: () => void;
  profiles: SavedProfile[];
  activeProfileId: string | null;
  onSelectProfile: (id: string) => void;
  onSaveProfile: (asNew?: boolean) => void;
  onDeleteProfile: (id: string) => void;
  storageMode: StorageMode;
  folderName: string | null;
  saveState: 'saved' | 'saving' | 'cached-disconnected';
  storageEstimate: StorageEstimateInfo;
  currentProfileBytes: number;
  persistence: PersistenceInfo;
  onRequestPersist: () => void;
  onOpenStorageSettings: () => void;
  onOpenDrawerPlanner: () => void;
  onLoadConfig: (patch: Partial<GeneratorConfig>, description?: string) => void;
  onExportSplitZip: (
    format: 'step' | 'stl' | '3mf' | 'scad',
    segments: SplitTraySegment[],
  ) => void;
  isExporting?: boolean;
}

const WIDTH_OPTIONS: Array<{ value: WidthMode; label: string; sub: string }> = [
  { value: '0.5U', label: '0.5U', sub: '20.5mm' },
  { value: '0.75U', label: '0.75U', sub: '31.0mm' },
  { value: '1U', label: '1U', sub: '41.5mm' },
  { value: '1.5U', label: '1.5U', sub: '62.5mm' },
  { value: '2U', label: '2U', sub: '83.5mm' },
  { value: '3U', label: '3U', sub: '125.5mm' },
  { value: 'custom', label: 'Custom', sub: 'mm' },
];

const PITCH_PRESETS = [7, 10.5, 14, 21];

interface NumericDraftInputProps {
  value: number;
  min: number;
  max: number;
  step: number;
  fallback: number;
  onCommit: (next: number) => void;
}

const NumericDraftInput: React.FC<NumericDraftInputProps> = ({
  value,
  min,
  max,
  step,
  fallback,
  onCommit,
}) => {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      type="number"
      min={min}
      max={max}
      step={step}
      value={draft !== null ? draft : value}
      onFocus={() => setDraft(String(value))}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw.trim() === '') return;
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed > 0 && parsed !== value) {
          onCommit(parsed);
        }
      }}
      onBlur={() => {
        const raw = draft ?? String(value);
        const parsed = Number(raw);
        const clamped =
          raw.trim() !== '' && Number.isFinite(parsed)
            ? Math.max(min, Math.min(max, parsed))
            : fallback;
        setDraft(null);
        if (clamped !== value) {
          onCommit(clamped);
        }
      }}
    />
  );
};

export const ControlPanel: React.FC<ControlPanelProps> = ({
  config,
  onChange,
  modularLocked,
  onToggleModularLock,
  profiles,
  activeProfileId,
  onSelectProfile,
  onSaveProfile,
  onDeleteProfile,
  storageMode,
  folderName,
  saveState,
  storageEstimate,
  currentProfileBytes,
  persistence,
  onRequestPersist,
  onOpenStorageSettings,
  onOpenDrawerPlanner,
  onLoadConfig,
  onExportSplitZip,
  isExporting = false,
}) => {
  const dims = computeDimensions(config);
  const bedFit = computeBedFit(config, dims);
  const volumeEstimate = computeVolumeEstimate(config, dims);
  const [showMatingInfo, setShowMatingInfo] = useState(false);
  const [showSplitSegments, setShowSplitSegments] = useState(false);
  const [openSections, setOpenSections] = useState({
    size: true,
    base: true,
    slots: true,
    labels: true,
    buildPlate: true,
  });

  const canSplitCurrentPart =
    bedFit.enabled &&
    (bedFit.overflowsBed || bedFit.needsSplit) &&
    (config.partMode === 'tray' || config.partMode === 'assembly');

  const splitSegments =
    showSplitSegments && canSplitCurrentPart
      ? computeSplitSegments(config, bedFit.bedWidthMm, bedFit.bedDepthMm)
      : [];

  const matchedMaterialPreset = MATERIAL_PRESETS.find(
    (m) => Math.abs(m.densityGCm3 - config.materialDensity) < 0.005,
  );

  const isLocked = (key: keyof GeneratorConfig) =>
    modularLocked && MODULAR_LOCK_SET.has(key);

  const toggle = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handlePresetLabels = (preset: LabelPreset) => {
    if (preset === 'custom') {
      onChange({ labelPreset: 'custom' });
    } else {
      onChange({
        labelPreset: preset,
        labels: [...LABEL_PRESETS[preset]],
      });
    }
  };

  return (
    <aside className="control-panel">
      {/* Modular Profile & Lock Card */}
      <section className={`modular-card ${modularLocked ? 'locked' : ''}`}>
        <div className="modular-card-head">
          <button
            type="button"
            className={`btn-lock-profile ${modularLocked ? 'active' : ''}`}
            onClick={onToggleModularLock}
            title="Lock mating dimensions so open-ended modular trays fit together"
          >
            {modularLocked ? <Lock size={13} /> : <Unlock size={13} />}
            <span>
              {modularLocked ? 'Modular Profile Locked' : 'Lock Modular Profile'}
            </span>
          </button>
          <button
            type="button"
            className="btn-icon-sm"
            onClick={() => setShowMatingInfo((v) => !v)}
            title="Which settings are locked for modular compatibility?"
          >
            <Info size={13} />
          </button>
        </div>

        {showMatingInfo && (
          <div className="mating-info">
            <strong>Locked for end-to-end compatibility:</strong>
            <ul>
              {MODULAR_MATING_SUMMARY.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
            <span className="mating-free">
              Free per tray: Width, Length, End Caps, Part Mode, Labels.
            </span>
          </div>
        )}

        <div className="profile-row">
          <select
            value={activeProfileId || ''}
            onChange={(e) => {
              if (e.target.value) onSelectProfile(e.target.value);
            }}
            title="Load a saved local profile"
          >
            <option value="">
              {profiles.length === 0 ? 'No saved profiles yet' : 'Select saved profile…'}
            </option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.modularLocked ? '🔒 ' : ''}
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn-icon-sm"
            onClick={() => onSaveProfile(true)}
            title="Save current settings as a new profile"
          >
            <BookmarkPlus size={14} />
          </button>
          {activeProfileId && (
            <button
              type="button"
              className="btn-icon-sm danger"
              onClick={() => onDeleteProfile(activeProfileId)}
              title="Delete selected profile"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </section>

      {/* Validation Warnings */}
      {dims.warnings.length > 0 && (
        <div className="warnings-box">
          {dims.warnings.map((w, idx) => (
            <div key={idx} className="warning-item">
              <AlertTriangle size={14} />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Section 1: Tray Size */}
      <section className="panel-section">
        <button type="button" className="section-header" onClick={() => toggle('size')}>
          <span className="section-title">
            <Maximize2 size={14} /> Tray Width & Dimensions
          </span>
          {openSections.size ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>

        {openSections.size && (
          <div className="section-body">
            <label className="field-label">
              Width (Slotfinity Fractional & Standard U)
            </label>
            <div className="pill-grid">
              {WIDTH_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`pill-btn ${config.widthMode === opt.value ? 'active' : ''}`}
                  onClick={() => onChange({ widthMode: opt.value })}
                >
                  <span className="pill-main">{opt.label}</span>
                  <span className="pill-sub">{opt.sub}</span>
                </button>
              ))}
            </div>

            {config.widthMode === 'custom' && (
              <div className="field-row">
                <label>Custom Width (mm)</label>
                <input
                  type="number"
                  min={15}
                  max={250}
                  step={0.5}
                  value={config.customWidthMm}
                  onChange={(e) => onChange({ customWidthMm: Number(e.target.value) })}
                />
              </div>
            )}

            <div className="field-row">
              <label>Length Mode</label>
              <div className="seg-control">
                <button
                  type="button"
                  className={config.lengthMode === 'units' ? 'active' : ''}
                  onClick={() => onChange({ lengthMode: 'units' })}
                >
                  Grid Units (U)
                </button>
                <button
                  type="button"
                  className={config.lengthMode === 'custom' ? 'active' : ''}
                  onClick={() => onChange({ lengthMode: 'custom' })}
                >
                  Custom mm
                </button>
              </div>
            </div>

            {config.lengthMode === 'units' ? (
              <div className="slider-row">
                <div className="slider-head">
                  <label>Tray Length</label>
                  <span className="mono">
                    {config.lengthUnits}U ({dims.outerLength.toFixed(1)} mm)
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={1}
                  value={config.lengthUnits}
                  onChange={(e) => onChange({ lengthUnits: Number(e.target.value) })}
                />
              </div>
            ) : (
              <div className="field-row">
                <label>Custom Length (mm)</label>
                <input
                  type="number"
                  min={25}
                  max={400}
                  step={0.5}
                  value={config.customLengthMm}
                  onChange={(e) => onChange({ customLengthMm: Number(e.target.value) })}
                />
              </div>
            )}

            <div className={`slider-row ${isLocked('wallHeight') ? 'is-locked' : ''}`}>
              <div className="slider-head">
                <label>Total Height {isLocked('wallHeight') && '🔒'}</label>
                <span className="mono">{config.wallHeight.toFixed(1)} mm</span>
              </div>
              <input
                type="range"
                min={12}
                max={60}
                step={0.5}
                disabled={isLocked('wallHeight')}
                value={config.wallHeight}
                onChange={(e) => onChange({ wallHeight: Number(e.target.value) })}
              />
            </div>

            <div className={`slider-row ${isLocked('wallThickness') ? 'is-locked' : ''}`}>
              <div className="slider-head">
                <label>Wall Thickness {isLocked('wallThickness') && '🔒'}</label>
                <span className="mono">{config.wallThickness.toFixed(1)} mm</span>
              </div>
              <input
                type="range"
                min={1.6}
                max={4.0}
                step={0.2}
                disabled={isLocked('wallThickness')}
                value={config.wallThickness}
                onChange={(e) => onChange({ wallThickness: Number(e.target.value) })}
              />
            </div>

            <div className={`slider-row ${isLocked('innerBottomRadius') ? 'is-locked' : ''}`}>
              <div className="slider-head">
                <label>Inner Bottom Corner Radius {isLocked('innerBottomRadius') && '🔒'}</label>
                <span className="mono">
                  {dims.effectiveInnerBottomRadius.toFixed(1)} mm
                  {dims.effectiveInnerBottomRadius >= dims.innerWidth / 2 - 0.25
                    ? ' (Full U)'
                    : ''}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                step={0.5}
                disabled={isLocked('innerBottomRadius')}
                value={config.innerBottomRadius}
                onChange={(e) => onChange({ innerBottomRadius: Number(e.target.value) })}
              />
            </div>

            <label className="field-label">U-Channel End Caps</label>
            <div className="seg-control four-col">
              {(
                [
                  ['both', 'Both'],
                  ['front', 'Front'],
                  ['back', 'Back'],
                  ['none', 'None'],
                ] as Array<[EndCapMode, string]>
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  className={config.endCaps === val ? 'active' : ''}
                  onClick={() => onChange({ endCaps: val })}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="slider-row">
              <div className="slider-head">
                <label>Parallel Lanes (1–6)</label>
                <span className="mono">
                  {dims.laneCount}
                  {dims.laneCount !== config.laneCount
                    ? ` (clamped from ${config.laneCount})`
                    : ''}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={6}
                step={1}
                value={config.laneCount}
                onChange={(e) => {
                  const nextCount = Number(e.target.value);
                  if (config.laneMode === 'custom') {
                    const fallbackW = Number(
                      Math.max(
                        6,
                        (dims.innerWidth - (nextCount - 1) * dims.effectiveLaneDividerThickness) /
                          nextCount,
                      ).toFixed(1),
                    );
                    const nextCustom = Array.from({ length: nextCount }, (_, idx) =>
                      config.customLaneWidthsMm[idx] ?? fallbackW,
                    );
                    onChange({ laneCount: nextCount, customLaneWidthsMm: nextCustom });
                  } else {
                    onChange({ laneCount: nextCount });
                  }
                }}
              />
            </div>

            {(config.laneCount > 1 || dims.laneCount > 1) && (
              <div className="sub-controls">
                <div className="field-row">
                  <label>Lane Distribution</label>
                  <div className="seg-control">
                    <button
                      type="button"
                      className={config.laneMode === 'uniform' ? 'active' : ''}
                      onClick={() => onChange({ laneMode: 'uniform' as LaneMode })}
                    >
                      Uniform
                    </button>
                    <button
                      type="button"
                      className={config.laneMode === 'custom' ? 'active' : ''}
                      onClick={() => {
                        const initialWidths =
                          config.customLaneWidthsMm.length === dims.laneCount
                            ? config.customLaneWidthsMm
                            : dims.lanes.map((l) => Number(l.innerWidth.toFixed(1)));
                        onChange({
                          laneMode: 'custom' as LaneMode,
                          customLaneWidthsMm: initialWidths,
                        });
                      }}
                    >
                      Custom
                    </button>
                  </div>
                </div>

                {config.laneMode === 'custom' && (
                  <>
                    <label className="field-label">
                      Custom Lane Widths (mm · scaled to fit {dims.outerWidth.toFixed(1)}mm)
                    </label>
                    <div className="lane-widths-grid">
                      {Array.from({ length: dims.laneCount }, (_, idx) => {
                        const currentVal =
                          config.customLaneWidthsMm[idx] ??
                          Number((dims.lanes[idx]?.innerWidth ?? 12).toFixed(1));
                        return (
                          <div key={idx} className="lane-width-item">
                            <span>L{idx + 1}</span>
                            <NumericDraftInput
                              min={4}
                              max={200}
                              step={0.5}
                              value={currentVal}
                              fallback={12}
                              onCommit={(parsed) => {
                                const nextWidths = Array.from(
                                  { length: dims.laneCount },
                                  (__, j) =>
                                    j === idx
                                      ? parsed
                                      : config.customLaneWidthsMm[j] ??
                                        Number(
                                          (dims.lanes[j]?.innerWidth ?? 12).toFixed(1),
                                        ),
                                );
                                onChange({ customLaneWidthsMm: nextWidths });
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                <div
                  className={`slider-row ${
                    isLocked('laneDividerThickness') ? 'is-locked' : ''
                  }`}
                >
                  <div className="slider-head">
                    <label>
                      Partition Wall {isLocked('laneDividerThickness') && '🔒'}
                    </label>
                    <span className="mono">
                      {config.laneDividerThickness.toFixed(1)} mm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.2}
                    max={6.0}
                    step={0.2}
                    disabled={isLocked('laneDividerThickness')}
                    value={config.laneDividerThickness}
                    onChange={(e) =>
                      onChange({ laneDividerThickness: Number(e.target.value) })
                    }
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Section 2: Base & Low-Profile */}
      <section className="panel-section">
        <button type="button" className="section-header" onClick={() => toggle('base')}>
          <span className="section-title">
            <Layers size={14} /> Base Profile & Interlocks
          </span>
          {openSections.base ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>

        {openSections.base && (
          <div className="section-body">
            <label className="field-label">Bottom Type {isLocked('baseMode') && '🔒'}</label>
            <div className="seg-control">
              <button
                type="button"
                disabled={isLocked('baseMode')}
                className={config.baseMode === 'gridfinity-standard' ? 'active' : ''}
                onClick={() =>
                  onChange({
                    baseMode: 'gridfinity-standard' as BaseMode,
                    floorThickness: Math.max(2.0, config.floorThickness),
                  })
                }
                title="Standard 4.75mm Gridfinity base + floor above (min 2.0mm)"
              >
                Gridfinity Standard
              </button>
              <button
                type="button"
                disabled={isLocked('baseMode')}
                className={config.baseMode === 'flat-bottom' ? 'active' : ''}
                onClick={() =>
                  onChange({
                    baseMode: 'flat-bottom' as BaseMode,
                    floorThickness: Math.max(2.0, config.floorThickness),
                  })
                }
                title="Flat bottom with adjustable thickness (min 2.0mm) and edge rounding"
              >
                Flat Bottom
              </button>
            </div>

            <div className={`slider-row ${isLocked('floorThickness') ? 'is-locked' : ''}`}>
              <div className="slider-head">
                <label>
                  {config.baseMode === 'flat-bottom'
                    ? 'Flat Bottom Thickness'
                    : 'Floor Thickness Above Base'}
                  {isLocked('floorThickness') && ' 🔒'}
                </label>
                <span className="mono">{Math.max(2.0, config.floorThickness).toFixed(1)} mm</span>
              </div>
              <input
                type="range"
                min={2.0}
                max={config.baseMode === 'flat-bottom' ? 10.0 : 6.0}
                step={0.2}
                disabled={isLocked('floorThickness')}
                value={Math.max(2.0, config.floorThickness)}
                onChange={(e) => onChange({ floorThickness: Number(e.target.value) })}
              />
            </div>

            {config.baseMode === 'flat-bottom' && (
              <div className={`slider-row ${isLocked('bottomRounding') ? 'is-locked' : ''}`}>
                <div className="slider-head">
                  <label>Bottom Edge Rounding {isLocked('bottomRounding') && '🔒'}</label>
                  <span className="mono">{config.bottomRounding.toFixed(1)} mm</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3.0}
                  step={0.2}
                  disabled={isLocked('bottomRounding')}
                  value={config.bottomRounding}
                  onChange={(e) => onChange({ bottomRounding: Number(e.target.value) })}
                />
              </div>
            )}

            {config.baseMode !== 'flat-bottom' && (
              <>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={config.enableMagnets}
                    onChange={(e) => onChange({ enableMagnets: e.target.checked })}
                  />
                  <Magnet size={14} />
                  <span>
                    Gridfinity Magnet Holes ({config.magnetDiameter.toFixed(1)}×
                    {config.magnetDepth.toFixed(1)}mm)
                  </span>
                </label>

                {config.enableMagnets && (
                  <div className="sub-controls">
                    <label className="field-label">Magnet Hole Profile</label>
                    <div className="seg-control">
                      <button
                        type="button"
                        className={config.magnetHoleShape === 'circle' ? 'active' : ''}
                        onClick={() =>
                          onChange({ magnetHoleShape: 'circle' as MagnetHoleShape })
                        }
                      >
                        Circular
                      </button>
                      <button
                        type="button"
                        className={config.magnetHoleShape === 'star' ? 'active' : ''}
                        onClick={() =>
                          onChange({ magnetHoleShape: 'star' as MagnetHoleShape })
                        }
                        title="6-point star press-fit shape for easy magnet insertion"
                      >
                        Star Press-Fit
                      </button>
                    </div>

                    <div className="slider-row">
                      <div className="slider-head">
                        <label>Magnet Diameter</label>
                        <span className="mono">{config.magnetDiameter.toFixed(1)} mm</span>
                      </div>
                      <input
                        type="range"
                        min={3.0}
                        max={12.0}
                        step={0.1}
                        value={config.magnetDiameter}
                        onChange={(e) =>
                          onChange({ magnetDiameter: Number(e.target.value) })
                        }
                      />
                    </div>

                    <div className="slider-row">
                      <div className="slider-head">
                        <label>Magnet Depth</label>
                        <span className="mono">{config.magnetDepth.toFixed(1)} mm</span>
                      </div>
                      <input
                        type="range"
                        min={1.0}
                        max={5.0}
                        step={0.1}
                        value={config.magnetDepth}
                        onChange={(e) =>
                          onChange({ magnetDepth: Number(e.target.value) })
                        }
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            <label className={`checkbox-row ${isLocked('enableInterlocks') ? 'is-locked' : ''}`}>
              <input
                type="checkbox"
                disabled={isLocked('enableInterlocks')}
                checked={config.enableInterlocks}
                onChange={(e) => onChange({ enableInterlocks: e.target.checked })}
              />
              <span>Tray-to-Tray Dovetail Interlocks {isLocked('enableInterlocks') && '🔒'}</span>
            </label>

            {config.enableInterlocks && (
              <div className="field-row">
                <label>Interlock Sides</label>
                <select
                  disabled={isLocked('interlockSides')}
                  value={config.interlockSides}
                  onChange={(e) => onChange({ interlockSides: e.target.value as InterlockSides })}
                >
                  <option value="x">Left / Right (X)</option>
                  <option value="y">Front / Back (Y)</option>
                  <option value="both">All 4 Sides (X & Y)</option>
                </select>
              </div>
            )}

            <label
              className={`checkbox-row ${
                isLocked('enableStackingLip') ||
                config.baseMode !== 'gridfinity-standard'
                  ? 'is-locked'
                  : ''
              }`}
              title={
                config.baseMode !== 'gridfinity-standard'
                  ? 'Stacking lip is only available in Gridfinity Standard mode'
                  : isLocked('enableStackingLip')
                    ? 'Locked by Modular Profile'
                    : 'Add standard 4.4mm stepped Gridfinity stacking lip above tray wall'
              }
            >
              <input
                type="checkbox"
                disabled={
                  isLocked('enableStackingLip') ||
                  config.baseMode !== 'gridfinity-standard'
                }
                checked={config.enableStackingLip && config.baseMode === 'gridfinity-standard'}
                onChange={(e) => onChange({ enableStackingLip: e.target.checked })}
              />
              <span>
                Gridfinity Stacking Lip (+4.4mm){' '}
                {isLocked('enableStackingLip') && '🔒'}
              </span>
            </label>

            <label
              className="checkbox-row"
              title="Carve semicircular thumb cutout in closed end walls (Front / Back / Both)"
            >
              <input
                type="checkbox"
                checked={config.enableFingerScoop}
                onChange={(e) => onChange({ enableFingerScoop: e.target.checked })}
              />
              <span>Finger Scoop (Closed Ends)</span>
            </label>

            {config.enableFingerScoop && (
              <div className="sub-controls">
                <div className="slider-row">
                  <div className="slider-head">
                    <label>Scoop Radius</label>
                    <span className="mono">
                      {config.scoopRadius.toFixed(1)} mm
                      {dims.fingerScoopEnabled &&
                      Math.abs(dims.scoopRadius - config.scoopRadius) > 0.1
                        ? ` (clamped ${dims.scoopRadius.toFixed(1)}mm)`
                        : ''}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={6.0}
                    max={24.0}
                    step={0.5}
                    value={config.scoopRadius}
                    onChange={(e) => onChange({ scoopRadius: Number(e.target.value) })}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Section 3: Slots & Dividers */}
      <section className="panel-section">
        <button type="button" className="section-header" onClick={() => toggle('slots')}>
          <span className="section-title">
            <Sliders size={14} /> Slots & Modular Dividers
          </span>
          {openSections.slots ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>

        {openSections.slots && (
          <div className="section-body">
            <label className="field-label">
              Slot Pitch (Slotfinity Default: 14mm) {isLocked('slotPitch') && '🔒'}
            </label>
            <div className="pill-row">
              {PITCH_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={isLocked('slotPitch')}
                  className={`pill-btn ${config.slotPitch === p ? 'active' : ''}`}
                  onClick={() => onChange({ slotPitch: p })}
                >
                  {p}mm
                </button>
              ))}
            </div>

            <div className={`slider-row ${isLocked('slotPitch') ? 'is-locked' : ''}`}>
              <div className="slider-head">
                <label>Custom Slot Pitch</label>
                <span className="mono">{config.slotPitch.toFixed(1)} mm</span>
              </div>
              <input
                type="range"
                min={5}
                max={42}
                step={0.5}
                disabled={isLocked('slotPitch')}
                value={config.slotPitch}
                onChange={(e) => onChange({ slotPitch: Number(e.target.value) })}
              />
            </div>

            <div className="field-row">
              <label>Divider Style {isLocked('dividerStyle') && '🔒'}</label>
              <select
                disabled={isLocked('dividerStyle')}
                value={config.dividerStyle}
                onChange={(e) => onChange({ dividerStyle: e.target.value as DividerStyle })}
              >
                <option value="stepped-label">Stepped Angled Label</option>
                <option value="flat">Flat Divider</option>
                <option value="cradle-v">Cradle V-Notch</option>
              </select>
            </div>

            {config.dividerStyle === 'stepped-label' && (
              <>
                <div className={`slider-row ${isLocked('labelAngleDeg') ? 'is-locked' : ''}`}>
                  <div className="slider-head">
                    <label>Label Tab Angle {isLocked('labelAngleDeg') && '🔒'}</label>
                    <span className="mono">{config.labelAngleDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={55}
                    step={5}
                    disabled={isLocked('labelAngleDeg')}
                    value={config.labelAngleDeg}
                    onChange={(e) => onChange({ labelAngleDeg: Number(e.target.value) })}
                  />
                </div>
                <div className={`slider-row ${isLocked('labelReliefMode') ? 'is-locked' : ''}`}>
                  <span className="field-label">
                    Label Relief Mode {isLocked('labelReliefMode') && '🔒'}
                  </span>
                  <div className="seg-control three-col">
                    {(
                      [
                        { id: 'embossed', label: 'Embossed' },
                        { id: 'debossed', label: 'Debossed' },
                        { id: 'flush-inlay', label: 'Flush Inlay' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        disabled={isLocked('labelReliefMode')}
                        className={config.labelReliefMode === m.id ? 'active' : ''}
                        onClick={() => onChange({ labelReliefMode: m.id })}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className={`slider-row ${isLocked('dividerThickness') ? 'is-locked' : ''}`}>
              <div className="slider-head">
                <label>Divider Thickness {isLocked('dividerThickness') && '🔒'}</label>
                <span className="mono">{config.dividerThickness.toFixed(1)} mm</span>
              </div>
              <input
                type="range"
                min={1.2}
                max={3.2}
                step={0.2}
                disabled={isLocked('dividerThickness')}
                value={config.dividerThickness}
                onChange={(e) => onChange({ dividerThickness: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <div className="slider-head">
                <label>Preview Dividers in Tray</label>
                <span className="mono">{config.previewDividerCount}</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(1, dims.slotCount)}
                step={1}
                value={config.previewDividerCount}
                onChange={(e) => onChange({ previewDividerCount: Number(e.target.value) })}
              />
            </div>
          </div>
        )}
      </section>

      {/* Section 4: Batch Labels */}
      <section className="panel-section">
        <button type="button" className="section-header" onClick={() => toggle('labels')}>
          <span className="section-title">
            <Tag size={14} /> Tool Labels & Batch Plate
          </span>
          {openSections.labels ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>

        {openSections.labels && (
          <div className="section-body">
            <div className="field-row">
              <label>Tool Set Preset</label>
              <select
                value={config.labelPreset}
                onChange={(e) => handlePresetLabels(e.target.value as LabelPreset)}
              >
                <option value="metric-drills">Metric Drills (1.0 – 10.0)</option>
                <option value="imperial-drills">Imperial Drills (1/16 – 1/2)</option>
                <option value="metric-taps">Metric Taps (M2 – M12)</option>
                <option value="end-mills">End Mills (2mm – 1/2")</option>
                <option value="custom">Custom List</option>
              </select>
            </div>

            <label className="field-label">Labels (comma-separated)</label>
            <textarea
              rows={3}
              value={config.labels.join(', ')}
              onChange={(e) => {
                const parsed = e.target.value
                  .split(/[,\n]/)
                  .map((s) => s.trim())
                  .filter(Boolean);
                onChange({ labelPreset: 'custom', labels: parsed });
              }}
              placeholder="1.0, 1.5, 2.0, 2.5, 3.0..."
            />

            <div className="slider-row">
              <div className="slider-head">
                <label>Plate Columns</label>
                <span className="mono">{config.plateColumns}</span>
              </div>
              <input
                type="range"
                min={1}
                max={8}
                step={1}
                value={config.plateColumns}
                onChange={(e) => onChange({ plateColumns: Number(e.target.value) })}
              />
            </div>
          </div>
        )}
      </section>

      {/* Section 5: Build Plate, Split & Filament */}
      <section className="panel-section">
        <button
          type="button"
          className="section-header"
          onClick={() => toggle('buildPlate')}
        >
          <span className="section-title">
            <Printer size={14} /> Build Plate, Split & Filament
          </span>
          {openSections.buildPlate ? (
            <ChevronDown size={14} />
          ) : (
            <ChevronRight size={14} />
          )}
        </button>

        {openSections.buildPlate && (
          <div className="section-body">
            <div className="field-row">
              <label>Printer Bed Preset</label>
              <select
                value={config.printerBedPreset}
                onChange={(e) => {
                  const preset = e.target.value as PrinterBedPreset;
                  const spec = PRINTER_BED_PRESETS[preset];
                  if (preset !== 'none' && preset !== 'custom') {
                    onChange({
                      printerBedPreset: preset,
                      bedWidthMm: spec.widthMm,
                      bedDepthMm: spec.depthMm,
                    });
                  } else {
                    onChange({ printerBedPreset: preset });
                  }
                }}
              >
                {Object.values(PRINTER_BED_PRESETS).map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </div>

            {config.printerBedPreset === 'custom' && (
              <div className="lane-widths-grid">
                <div className="lane-width-item">
                  <span>W (mm)</span>
                  <NumericDraftInput
                    min={40}
                    max={600}
                    step={5}
                    value={config.bedWidthMm}
                    fallback={220}
                    onCommit={(next) => onChange({ bedWidthMm: next })}
                  />
                </div>
                <div className="lane-width-item">
                  <span>D (mm)</span>
                  <NumericDraftInput
                    min={40}
                    max={600}
                    step={5}
                    value={config.bedDepthMm}
                    fallback={220}
                    onCommit={(next) => onChange({ bedDepthMm: next })}
                  />
                </div>
              </div>
            )}

            <div
              className={`bed-status-card ${
                !bedFit.enabled
                  ? 'neutral'
                  : bedFit.fitsDirect
                    ? 'ok'
                    : bedFit.fitsRotated
                      ? 'warn'
                      : 'danger'
              }`}
            >
              <div className="bed-status-title">
                {!bedFit.enabled && (
                  <span>
                    Footprint: {bedFit.partWidthMm.toFixed(1)} ×{' '}
                    {bedFit.partDepthMm.toFixed(1)} mm (Bed check off)
                  </span>
                )}
                {bedFit.enabled && bedFit.fitsDirect && (
                  <span>
                    Fits {bedFit.bedWidthMm}×{bedFit.bedDepthMm}mm bed · Margin{' '}
                    {bedFit.marginXMm.toFixed(1)}×{bedFit.marginYMm.toFixed(1)}mm
                  </span>
                )}
                {bedFit.enabled && !bedFit.fitsDirect && bedFit.fitsRotated && (
                  <span>
                    Rotate 90° to fit {bedFit.bedWidthMm}×{bedFit.bedDepthMm}mm bed (
                    {bedFit.partWidthMm.toFixed(1)}×{bedFit.partDepthMm.toFixed(1)}mm)
                  </span>
                )}
                {bedFit.enabled && bedFit.needsSplit && (
                  <span>
                    Exceeds {bedFit.bedWidthMm}×{bedFit.bedDepthMm}mm bed (
                    {bedFit.partWidthMm.toFixed(1)}×{bedFit.partDepthMm.toFixed(1)}mm)
                  </span>
                )}
              </div>
            </div>

            {canSplitCurrentPart && (
              <>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowSplitSegments((v) => !v)}
                >
                  <Scissors size={14} />
                  {showSplitSegments
                    ? 'Hide Split Segments'
                    : 'Split for Build Plate'}
                </button>

                {showSplitSegments && (
                  <div className="split-segments-card">
                    <div className="split-segments-head">
                      <span>
                        {splitSegments.length} printable segment
                        {splitSegments.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    {splitSegments.map((seg) => (
                      <div key={seg.index} className="split-seg-row">
                        <div className="split-seg-info">
                          <strong>{seg.label}</strong>
                          <span className="mono">
                            {seg.lengthUnits !== null
                              ? `${seg.lengthUnits}U (${seg.lengthMm.toFixed(1)}mm)`
                              : `${seg.lengthMm.toFixed(1)}mm`}
                            {seg.laneSlice
                              ? ` · Lanes ${seg.laneSlice.startLane + 1}–${
                                  seg.laneSlice.endLane + 1
                                }`
                              : ''}
                          </span>
                        </div>
                        <span
                          className={`hud-badge ${seg.fitsBed ? 'ok' : 'danger'}`}
                        >
                          {seg.fitsBed ? 'Fits' : 'Tight'}
                        </span>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() =>
                            onLoadConfig(seg.config, `Loaded ${seg.label}`)
                          }
                        >
                          Load
                        </button>
                      </div>
                    ))}
                    <div className="split-zip-actions">
                      <span className="field-label">Export All (.zip):</span>
                      <div className="split-zip-btns">
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={isExporting}
                          onClick={() => onExportSplitZip('stl', splitSegments)}
                        >
                          <Download size={12} /> STL
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={isExporting}
                          onClick={() => onExportSplitZip('3mf', splitSegments)}
                        >
                          <Download size={12} /> 3MF
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={isExporting}
                          onClick={() => onExportSplitZip('step', splitSegments)}
                        >
                          <Download size={12} /> STEP
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => onExportSplitZip('scad', splitSegments)}
                        >
                          <Download size={12} /> SCAD
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            <button
              type="button"
              className="btn-planner"
              onClick={onOpenDrawerPlanner}
            >
              <LayoutGrid size={14} /> Open Drawer Layout Planner
            </button>

            <div className="slider-row">
              <div className="slider-head">
                <label>Infill % (Estimate)</label>
                <span className="mono">{config.infillPercent}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                step={5}
                value={config.infillPercent}
                onChange={(e) => onChange({ infillPercent: Number(e.target.value) })}
              />
            </div>

            <div className="field-row">
              <label>Material</label>
              <select
                value={matchedMaterialPreset?.id ?? 'custom'}
                onChange={(e) => {
                  const found = MATERIAL_PRESETS.find((m) => m.id === e.target.value);
                  if (found) {
                    onChange({ materialDensity: found.densityGCm3 });
                  }
                }}
              >
                {MATERIAL_PRESETS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.densityGCm3.toFixed(2)} g/cm³)
                  </option>
                ))}
                <option value="custom">Custom Density</option>
              </select>
            </div>

            <div className="field-row">
              <label>Density (g/cm³)</label>
              <NumericDraftInput
                min={0.5}
                max={3.0}
                step={0.01}
                value={config.materialDensity}
                fallback={1.24}
                onCommit={(next) => onChange({ materialDensity: next })}
              />
            </div>

            <div className="filament-summary mono">
              Est. {volumeEstimate.volumeCm3.toFixed(1)} cm³ ·{' '}
              {volumeEstimate.massGrams.toFixed(1)} g
            </div>
          </div>
        )}
      </section>

      <StorageFooter
        storageMode={storageMode}
        folderName={folderName}
        saveState={saveState}
        estimate={storageEstimate}
        currentProfileBytes={currentProfileBytes}
        persistence={persistence}
        onRequestPersist={onRequestPersist}
        onOpenSettings={onOpenStorageSettings}
      />
    </aside>
  );
};
