import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Cpu, Layers, LayoutGrid, Package } from 'lucide-react';
import {
  APP_PRESETS,
  DEFAULT_CONFIG,
  type GeneratorConfig,
  type PartMode,
} from './types/config';
import { generateOpenSCAD } from './geometry/openscadGenerator';
import type { CadWorkerRequest, CadWorkerResponse } from './geometry/cad.worker';
import CadWorker from './geometry/cad.worker?worker';
import { ControlPanel } from './components/ControlPanel';
import { Viewport3D } from './components/Viewport3D';
import { ExportBar } from './components/ExportBar';
import { OpenScadModal } from './components/OpenScadModal';

const PART_TABS: Array<{ mode: PartMode; label: string; icon: React.ReactNode }> = [
  { mode: 'assembly', label: 'Assembly', icon: <Package size={14} /> },
  { mode: 'tray', label: 'Tray Only', icon: <Box size={14} /> },
  { mode: 'divider', label: 'Single Divider', icon: <Layers size={14} /> },
  { mode: 'divider-plate', label: 'Divider Plate', icon: <LayoutGrid size={14} /> },
];

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function App() {
  const [config, setConfig] = useState<GeneratorConfig>(DEFAULT_CONFIG);
  const [activePresetId, setActivePresetId] = useState<string>('bitfinity-1u');
  const [isExporting, setIsExporting] = useState(false);
  const [cadStatus, setCadStatus] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [scadModalCode, setScadModalCode] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const pendingExportNameRef = useRef<string>('slotbit_model');

  const spawnWorker = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
    }
    const worker = new CadWorker();
    worker.onmessage = (event: MessageEvent<CadWorkerResponse>) => {
      const msg = event.data;
      if (msg.type === 'STATUS') {
        setCadStatus(msg.message);
      } else if (msg.type === 'DONE') {
        setIsExporting(false);
        setCadStatus(null);
        const ext = msg.format;
        const mime =
          msg.format === 'step' ? 'application/step' : 'application/octet-stream';
        const blob = new Blob([msg.buffer], { type: mime });
        downloadBlob(blob, `${pendingExportNameRef.current}.${ext}`);
      } else if (msg.type === 'ERROR') {
        setIsExporting(false);
        setCadStatus(null);
        setExportError(msg.error);
        // Recycle worker on fatal WASM error so next export starts clean
        spawnWorker();
      }
    };
    workerRef.current = worker;
  }, []);

  useEffect(() => {
    spawnWorker();
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, [spawnWorker]);

  const updateConfig = useCallback((patch: Partial<GeneratorConfig>) => {
    setActivePresetId('custom');
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const applyPreset = (presetId: string) => {
    const found = APP_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePresetId(presetId);
    setConfig((prev) => ({ ...prev, ...found.patch }));
  };

  const baseFilename = () => {
    const wTag =
      config.widthMode === 'custom'
        ? `${config.customWidthMm}mm`
        : config.widthMode;
    const lTag =
      config.lengthMode === 'units'
        ? `${config.lengthUnits}U`
        : `${config.customLengthMm}mm`;
    return `slotbit_${config.partMode}_${wTag}x${lTag}`;
  };

  const triggerCadExport = (format: 'step' | 'stl') => {
    if (!workerRef.current || isExporting) return;
    setExportError(null);
    setIsExporting(true);
    setCadStatus('Starting CAD worker...');
    pendingExportNameRef.current = baseFilename();
    const req: CadWorkerRequest = {
      id: `${Date.now()}`,
      format,
      config,
    };
    workerRef.current.postMessage(req);
  };

  const handleExportScad = () => {
    const scad = generateOpenSCAD(config);
    const blob = new Blob([scad], { type: 'text/plain;charset=utf-8' });
    downloadBlob(blob, `${baseFilename()}.scad`);
  };

  const handleSaveJson = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], {
      type: 'application/json',
    });
    downloadBlob(blob, `${baseFilename()}.json`);
  };

  const handleLoadJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<GeneratorConfig>;
      setActivePresetId('custom');
      setConfig((prev) => ({ ...prev, ...parsed }));
    } catch {
      setExportError('Invalid JSON preset file.');
    }
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <div className="brand-icon">
            <Cpu size={18} />
          </div>
          <div>
            <h1>SlotBit-Finity Generator</h1>
            <span className="brand-sub">
              Bitfinity Low-Profile Floor × Slotfinity Modular Widths
            </span>
          </div>
        </div>

        <div className="header-controls">
          <div className="preset-picker">
            <label htmlFor="preset-select">Preset:</label>
            <select
              id="preset-select"
              value={activePresetId}
              onChange={(e) => applyPreset(e.target.value)}
            >
              {APP_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              <option value="custom">Custom Configuration</option>
            </select>
          </div>

          <div className="part-tabs">
            {PART_TABS.map((tab) => (
              <button
                key={tab.mode}
                type="button"
                className={`part-tab ${config.partMode === tab.mode ? 'active' : ''}`}
                onClick={() => updateConfig({ partMode: tab.mode })}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      {exportError && (
        <div className="error-banner">
          <span>CAD Export Error: {exportError}</span>
          <button type="button" onClick={() => setExportError(null)}>
            Dismiss
          </button>
        </div>
      )}

      <main className="workspace">
        <ControlPanel config={config} onChange={updateConfig} />
        <section className="viewport-area">
          <Viewport3D config={config} />
          <ExportBar
            partMode={config.partMode}
            cadStatus={cadStatus}
            isExporting={isExporting}
            onExportStep={() => triggerCadExport('step')}
            onExportStl={() => triggerCadExport('stl')}
            onExportScad={handleExportScad}
            onPreviewScad={() => setScadModalCode(generateOpenSCAD(config))}
            onSavePreset={handleSaveJson}
            onLoadPreset={handleLoadJson}
          />
        </section>
      </main>

      {scadModalCode && (
        <OpenScadModal
          code={scadModalCode}
          onClose={() => setScadModalCode(null)}
          onDownload={handleExportScad}
        />
      )}
    </div>
  );
}

export default App;
