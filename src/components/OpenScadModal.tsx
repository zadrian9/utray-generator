import React, { useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';

interface OpenScadModalProps {
  code: string;
  onClose: () => void;
  onDownload: () => void;
}

export const OpenScadModal: React.FC<OpenScadModalProps> = ({
  code,
  onClose,
  onDownload,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Parametric OpenSCAD Source (.scad)</h3>
            <p className="modal-sub">
              Includes Customizer parameters for tray width, low-profile floor, 14mm slots, and batch divider plate.
            </p>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={handleCopy}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button type="button" className="btn-primary" onClick={onDownload}>
              <Download size={14} /> Download .scad
            </button>
            <button type="button" className="btn-icon" onClick={onClose} title="Close">
              <X size={16} />
            </button>
          </div>
        </div>
        <pre className="scad-code-view">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
};
