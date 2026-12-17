import React from 'react';
import {
  Code,
  Download,
  FileCode2,
  FolderOpen,
  Loader2,
  Save,
  Share2,
} from 'lucide-react';
import type { PartMode } from '../types/config';

interface ExportBarProps {
  partMode: PartMode;
  cadStatus: string | null;
  isExporting: boolean;
  onExportStep: () => void;
  onExportStl: () => void;
  onExportScad: () => void;
  onPreviewScad: () => void;
  onSavePreset: () => void;
  onLoadPreset: (file: File) => void;
  onShareLink: () => void;
}

export const ExportBar: React.FC<ExportBarProps> = ({
  partMode,
  cadStatus,
  isExporting,
  onExportStep,
  onExportStl,
  onExportScad,
  onPreviewScad,
  onSavePreset,
  onLoadPreset,
  onShareLink,
}) => {
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  return (
    <footer className="export-bar">
      <div className="export-status">
        {isExporting ? (
          <span className="status-pill busy">
            <Loader2 size={14} className="spin" />
            {cadStatus || 'Generating CAD B-Rep...'}
          </span>
        ) : (
          <span className="status-pill ready">
            Target: <strong>{partMode}</strong>
          </span>
        )}
      </div>

      <div className="export-actions">
        <button
          type="button"
          className="btn-secondary"
          onClick={onShareLink}
          title="Copy shareable URL with current configuration"
        >
          <Share2 size={14} /> Share
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={onSavePreset}
          title="Save configuration as JSON"
        >
          <Save size={14} /> Save
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => fileInputRef.current?.click()}
          title="Load configuration from JSON"
        >
          <FolderOpen size={14} /> Load
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onLoadPreset(f);
            e.target.value = '';
          }}
        />

        <div className="divider-v" />

        <button
          type="button"
          className="btn-secondary"
          onClick={onPreviewScad}
          title="View Parametric OpenSCAD Source"
        >
          <Code size={14} /> View .scad
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={onExportScad}
          title="Download Parametric OpenSCAD File"
        >
          <FileCode2 size={14} /> Export .scad
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={isExporting}
          onClick={onExportStl}
          title="Generate & Download Binary STL Mesh"
        >
          <Download size={14} /> Export STL
        </button>
        <button
          type="button"
          className="btn-accent"
          disabled={isExporting}
          onClick={onExportStep}
          title="Generate & Download B-Rep STEP CAD File"
        >
          <Download size={14} /> Export STEP
        </button>
      </div>
    </footer>
  );
};
