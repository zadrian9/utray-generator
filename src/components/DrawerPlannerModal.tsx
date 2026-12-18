import React, { useMemo, useState } from 'react';
import { ArrowRight, Download, Grid, Layers, Loader2, Printer, Ruler, X } from 'lucide-react';
import type { EndCapMode, GeneratorConfig, WidthMode } from '../types/config';
import {
  getEffectiveBedSize,
  solveDrawerLayout,
} from '../geometry/dimensions';

export interface DrawerPlannerModalProps {
  config: GeneratorConfig;
  isExporting: boolean;
  cadStatus: string | null;
  exportError?: string | null;
  onDismissError?: () => void;
  onLoadSegment: (patch: Partial<GeneratorConfig>, description: string) => void;
  onExportAllZip: (
    format: 'step' | 'stl' | '3mf' | 'scad',
    items: Array<{ name: string; config: GeneratorConfig }>,
    summaryText: string,
    zipBaseName: string,
  ) => void;
  onClose: () => void;
}

const WIDTH_MIX_OPTIONS: Array<{
  mode: Exclude<WidthMode, 'custom'>;
  label: string;
  units: number;
}> = [
  { mode: '0.5U', label: '0.5U', units: 0.5 },
  { mode: '0.75U', label: '0.75U', units: 0.75 },
  { mode: '1U', label: '1U', units: 1 },
  { mode: '1.5U', label: '1.5U', units: 1.5 },
  { mode: '2U', label: '2U', units: 2 },
  { mode: '3U', label: '3U', units: 3 },
];

function formatEndCapLabel(endCaps: EndCapMode): string {
  switch (endCaps) {
    case 'both':
      return 'Both';
    case 'front':
      return 'Front';
    case 'back':
      return 'Back';
    case 'none':
      return 'None';
  }
}

export const DrawerPlannerModal: React.FC<DrawerPlannerModalProps> = ({
  config,
  isExporting,
  cadStatus,
  exportError,
  onDismissError,
  onLoadSegment,
  onExportAllZip,
  onClose,
}) => {
  const [drawerWidthMm, setDrawerWidthMm] = useState<number>(400);
  const [drawerDepthMm, setDrawerDepthMm] = useState<number>(450);
  const [gridClearance, setGridClearance] = useState<number>(config.gridClearance);
  const [preferredWidths, setPreferredWidths] = useState<
    Array<Exclude<WidthMode, 'custom'>>
  >(['1U', '1.5U']);

  const activeBed = useMemo(() => getEffectiveBedSize(config), [config]);

  const plan = useMemo(
    () =>
      solveDrawerLayout(
        {
          drawerWidthMm: Math.max(0, Number.isFinite(drawerWidthMm) ? drawerWidthMm : 0),
          drawerDepthMm: Math.max(0, Number.isFinite(drawerDepthMm) ? drawerDepthMm : 0),
          gridClearance: Math.max(0, Number.isFinite(gridClearance) ? gridClearance : 0.5),
          preferredWidths,
          maxBedWidthMm: activeBed ? activeBed.widthMm : null,
          maxBedDepthMm: activeBed ? activeBed.depthMm : null,
        },
        config,
      ),
    [drawerWidthMm, drawerDepthMm, gridClearance, preferredWidths, activeBed, config],
  );

  const toggleWidthMix = (mode: Exclude<WidthMode, 'custom'>) => {
    setPreferredWidths((prev) =>
      prev.includes(mode) ? prev.filter((m) => m !== mode) : [...prev, mode],
    );
  };

  const { allPieces, summaryText, zipBaseName } = useMemo(() => {
    const pieces: Array<{ name: string; config: GeneratorConfig }> = [];
    const lines: string[] = [
      'UTray Generator — Drawer Layout Plan',
      `Drawer Interior: ${drawerWidthMm} x ${drawerDepthMm} mm`,
      `Gridfinity Clearance: ${gridClearance} mm`,
      `Gridfinity Grid: ${plan.cols} x ${plan.rows} units`,
      `Remaining Space: ${plan.remainingWidthMm} x ${plan.remainingDepthMm} mm`,
      `Filler Tray: ${plan.suggestedFillerWidthMm !== null ? `${plan.suggestedFillerWidthMm} mm flat-bottom` : 'None needed (<15mm)'}`,
      `Build Plate: ${activeBed ? `${activeBed.widthMm} x ${activeBed.depthMm} mm` : 'Off (No Bed Split)'}`,
      '',
      'Pieces:',
    ];

    for (const col of plan.columns) {
      const colPrefix = col.isFiller
        ? `Filler_${col.widthMm}mm`
        : `Col${String(col.index + 1).padStart(2, '0')}_${col.widthMode}`;
      for (const seg of col.segments) {
        const capTag = formatEndCapLabel(seg.endCaps);
        const lenTag = seg.lengthUnits !== null ? `${seg.lengthUnits}U` : `${seg.lengthMm}mm`;
        const pieceName = `${colPrefix}_Seg${seg.index + 1}_${lenTag}_${capTag}`;
        pieces.push({
          name: pieceName,
          config: {
            ...config,
            ...seg.config,
            partMode: 'tray',
          },
        });
        lines.push(
          `- ${pieceName}: ${col.widthMm} x ${seg.lengthMm} mm (End Caps: ${capTag}, ${seg.fitsBed ? 'Fits Bed' : 'Exceeds Bed'})`,
        );
      }
    }

    return {
      allPieces: pieces,
      summaryText: lines.join('\n'),
      zipBaseName: `UTray_Drawer_${Math.round(drawerWidthMm)}x${Math.round(drawerDepthMm)}mm`,
    };
  }, [activeBed, config, drawerDepthMm, drawerWidthMm, gridClearance, plan]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card drawer-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3>Drawer Layout Planner</h3>
            <p className="modal-sub">
              Calculate Gridfinity grid counts, custom filler trays, and print-bed split chains for your workshop drawer.
            </p>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} title="Close">
            <X size={16} />
          </button>
        </div>

        <div className="storage-modal-body">
          {/* Drawer Dimensions & Width Mix Inputs */}
          <div className="drawer-grid-inputs">
            <div className="field-row">
              <label htmlFor="drawer-width-mm">
                <Ruler size={12} /> Interior Width (mm)
              </label>
              <input
                id="drawer-width-mm"
                type="number"
                min={20}
                max={3000}
                step={1}
                value={drawerWidthMm}
                onChange={(e) => setDrawerWidthMm(Number(e.target.value))}
              />
            </div>

            <div className="field-row">
              <label htmlFor="drawer-depth-mm">
                <Ruler size={12} /> Interior Depth (mm)
              </label>
              <input
                id="drawer-depth-mm"
                type="number"
                min={20}
                max={3000}
                step={1}
                value={drawerDepthMm}
                onChange={(e) => setDrawerDepthMm(Number(e.target.value))}
              />
            </div>

            <div className="field-row">
              <label htmlFor="drawer-clearance-mm">Gridfinity Clearance (mm)</label>
              <input
                id="drawer-clearance-mm"
                type="number"
                min={0}
                max={3}
                step={0.1}
                value={gridClearance}
                onChange={(e) => setGridClearance(Number(e.target.value))}
              />
            </div>

            <div className="field-row">
              <label>
                <Printer size={12} /> Active Build Plate
              </label>
              <span className="mono">
                {activeBed
                  ? `${activeBed.widthMm} × ${activeBed.depthMm} mm`
                  : 'Off (No Bed Split)'}
              </span>
            </div>

            <div style={{ gridColumn: '1 / -1' }}>
              <div className="field-label" style={{ marginBottom: 6 }}>
                Preferred Width Mix (click to toggle; cycles left-to-right across {plan.cols}U)
                {preferredWidths.length === 0 && (
                  <span style={{ color: '#fcd34d', marginLeft: 6 }}>
                    (none selected — defaulting to 1U)
                  </span>
                )}
              </div>
              <div className="pill-grid" style={{ gridTemplateColumns: 'repeat(6, 1fr)' }}>
                {WIDTH_MIX_OPTIONS.map((opt) => {
                  const active = preferredWidths.includes(opt.mode);
                  return (
                    <button
                      key={opt.mode}
                      type="button"
                      className={`pill-btn ${active ? 'active' : ''}`}
                      onClick={() => toggleWidthMix(opt.mode)}
                    >
                      <span className="pill-main">{opt.label}</span>
                      <span className="pill-sub">{(opt.units * 42).toFixed(1).replace(/\.0$/, '')}mm</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Summary Bar */}
          <div className="drawer-summary-bar">
            <div className="hud-item">
              <span className="hud-label">
                <Grid size={11} /> Gridfinity Grid
              </span>
              <span className="hud-val">
                {plan.cols} × {plan.rows} units
              </span>
            </div>

            <div className="hud-item">
              <span className="hud-label">Remaining Space</span>
              <span className="hud-val">
                {plan.remainingWidthMm} mm × {plan.remainingDepthMm} mm
              </span>
            </div>

            <div className="hud-item">
              <span className="hud-label">Filler Tray</span>
              <span className="hud-val">
                {plan.suggestedFillerWidthMm !== null ? (
                  <span className="hud-badge ok">
                    Custom {plan.suggestedFillerWidthMm} mm flat-bottom
                  </span>
                ) : (
                  <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                    None needed (&lt;15mm)
                  </span>
                )}
              </span>
            </div>
          </div>

          {plan.note && (
            <div className="warnings-box">
              <div className="warning-item">{plan.note}</div>
            </div>
          )}

          {allPieces.length > 0 && (
            <div className="storage-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <strong style={{ fontSize: 12 }}>Export All Pieces ({allPieces.length} files + summary)</strong>
                  {isExporting && cadStatus && (
                    <span className="mono" style={{ marginLeft: 8, color: 'var(--accent)' }}>
                      <Loader2 size={12} className="spin" style={{ verticalAlign: 'middle', marginRight: 4 }} />
                      {cadStatus}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={isExporting}
                    onClick={() => onExportAllZip('stl', allPieces, summaryText, zipBaseName)}
                    title="Export all drawer tray pieces as STL files in a ZIP"
                  >
                    <Download size={13} /> Export All STL (.zip)
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={isExporting}
                    onClick={() => onExportAllZip('3mf', allPieces, summaryText, zipBaseName)}
                    title="Export all drawer tray pieces as 3MF files in a ZIP"
                  >
                    <Download size={13} /> Export All 3MF (.zip)
                  </button>
                  <button
                    type="button"
                    className="btn-accent"
                    disabled={isExporting}
                    onClick={() => onExportAllZip('step', allPieces, summaryText, zipBaseName)}
                    title="Export all drawer tray pieces as STEP CAD files in a ZIP"
                  >
                    <Download size={13} /> Export All STEP (.zip)
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={isExporting}
                    onClick={() => onExportAllZip('scad', allPieces, summaryText, zipBaseName)}
                    title="Export all drawer tray pieces as OpenSCAD files in a ZIP"
                  >
                    <Download size={13} /> Export All .scad (.zip)
                  </button>
                </div>
              </div>
              {exportError && (
                <div className="error-banner" style={{ margin: 0 }}>
                  <span>CAD Export Error: {exportError}</span>
                  {onDismissError && (
                    <button type="button" onClick={onDismissError}>
                      Dismiss
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Column-by-Column Modular Chains */}
          <div className="drawer-columns-list">
            {plan.columns.length === 0 ? (
              <div className="storage-card">
                <p className="modal-sub">
                  Increase drawer interior dimensions (≥42 mm wide, ≥25 mm deep) to generate a tray layout.
                </p>
              </div>
            ) : (
              plan.columns.map((col) => (
                <div key={col.index} className="drawer-col-card">
                  <div className="field-row" style={{ marginBottom: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Layers size={14} />
                      <strong>
                        {col.isFiller
                          ? `Filler Column (${col.widthMm} mm)`
                          : `Column ${col.index + 1} · ${col.widthMode}`}
                      </strong>
                      <span className="mono" style={{ color: 'var(--text-muted)' }}>
                        {col.widthMm} mm wide
                      </span>
                    </div>
                    <span className="hud-badge">
                      {col.segments.length} segment{col.segments.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="drawer-seg-list">
                    {col.segments.map((seg) => {
                      const lenDesc =
                        seg.lengthUnits !== null
                          ? `${seg.lengthUnits}U (${seg.lengthMm} mm)`
                          : `${seg.lengthMm} mm`;
                      const capLabel = formatEndCapLabel(seg.endCaps);
                      const desc = `Loaded Drawer ${
                        col.isFiller ? 'Filler' : `Col ${col.index + 1} (${col.widthMode})`
                      } · ${seg.label}`;

                      return (
                        <div key={seg.index} className="drawer-seg-chip">
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <strong>{seg.label}</strong>
                              <span className="hud-badge">{capLabel}</span>
                              {activeBed && (
                                <span
                                  className={`hud-badge ${seg.fitsBed ? 'ok' : 'danger'}`}
                                >
                                  {seg.fitsBed ? 'Fits Bed' : 'Exceeds Bed'}
                                </span>
                              )}
                            </div>
                            <span className="mono" style={{ color: 'var(--text-muted)' }}>
                              {col.isFiller ? 'Custom Flat-Bottom' : col.widthMode} × {lenDesc}
                            </span>
                          </div>

                          <button
                            type="button"
                            className="btn-primary"
                            onClick={() => {
                              window.getSelection()?.removeAllRanges();
                              onLoadSegment(seg.config, desc);
                              onClose();
                            }}
                          >
                            <ArrowRight size={13} /> Load Segment into Generator
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
