import React, { useRef, useState } from 'react';
import {
  Download,
  FolderOpen,
  Globe,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { SavedProfile } from '../types/config';
import {
  isFolderApiSupported,
  type StorageMode,
} from '../storage/localStorageEngine';

interface StorageModalProps {
  storageMode: StorageMode;
  folderName: string | null;
  needsReconnect: boolean;
  profilesCount: number;
  onClose: () => void;
  onPickFolder: (migrateExisting: boolean) => void;
  onSwitchToBrowser: () => void;
  onReloadFolder: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File, strategy: 'merge' | 'replace') => void;
  onClearBrowserCache: () => void;
}

export const StorageModal: React.FC<StorageModalProps> = ({
  storageMode,
  folderName,
  needsReconnect,
  profilesCount,
  onClose,
  onPickFolder,
  onSwitchToBrowser,
  onReloadFolder,
  onExportBackup,
  onImportBackup,
  onClearBrowserCache,
}) => {
  const folderSupported = isFolderApiSupported();
  const [migrateOnPick, setMigrateOnPick] = useState(true);
  const [importStrategy, setImportStrategy] = useState<'merge' | 'replace'>('merge');
  const [confirmClear, setConfirmClear] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card storage-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Local-First Storage & Backup</h3>
            <p className="modal-sub">
              100% local — your profiles never leave your device unless you share a link.
            </p>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} title="Close">
            <X size={16} />
          </button>
        </div>

        <div className="storage-modal-body">
          <div className="storage-card">
            <h4>Storage Mode</h4>
            <div className="storage-mode-grid">
              <button
                type="button"
                className={`mode-card ${storageMode === 'browser' ? 'active' : ''}`}
                onClick={onSwitchToBrowser}
              >
                <Globe size={18} />
                <div>
                  <strong>Browser Cache (IndexedDB)</strong>
                  <span>Works in all browsers offline. {profilesCount} saved profile(s).</span>
                </div>
              </button>

              <button
                type="button"
                className={`mode-card ${storageMode === 'folder' ? 'active' : ''}`}
                disabled={!folderSupported}
                onClick={() => onPickFolder(migrateOnPick)}
              >
                <FolderOpen size={18} />
                <div>
                  <strong>Direct Local Folder</strong>
                  <span>
                    {folderSupported
                      ? storageMode === 'folder' && folderName
                        ? `Linked: ${folderName}`
                        : 'Save .slotbit.json files directly to disk (Chrome/Edge)'
                      : 'Unsupported in this browser — using Browser Cache'}
                  </span>
                </div>
              </button>
            </div>

            {folderSupported && (
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={migrateOnPick}
                  onChange={(e) => setMigrateOnPick(e.target.checked)}
                />
                <span>Copy existing Browser Cache profiles into selected folder</span>
              </label>
            )}

            {storageMode === 'folder' && (
              <div className="storage-btn-row">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onPickFolder(migrateOnPick)}
                >
                  <FolderOpen size={14} /> Change Folder
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={onReloadFolder}
                >
                  <RefreshCw size={14} />{' '}
                  {needsReconnect ? 'Reconnect & Reload' : 'Reload from Folder'}
                </button>
              </div>
            )}
          </div>

          <div className="storage-card">
            <h4>Full Profile Backup (.json)</h4>
            <p className="modal-sub">
              Export all saved modular profiles or restore from a backup file.
            </p>
            <div className="storage-btn-row">
              <button type="button" className="btn-primary" onClick={onExportBackup}>
                <Download size={14} /> Export Backup (.json)
              </button>
              <select
                value={importStrategy}
                onChange={(e) =>
                  setImportStrategy(e.target.value as 'merge' | 'replace')
                }
              >
                <option value="merge">Merge with existing</option>
                <option value="replace">Replace browser cache</option>
              </select>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={14} /> Import Backup
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportBackup(f, importStrategy);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          <div className="storage-card danger-zone">
            <h4>Clear Browser Cache</h4>
            <p className="modal-sub">
              Clears IndexedDB and localStorage only. Never deletes files inside your linked local folder.
            </p>
            {!confirmClear ? (
              <button
                type="button"
                className="btn-danger-outline"
                onClick={() => setConfirmClear(true)}
              >
                <Trash2 size={14} /> Clear Browser Cache
              </button>
            ) : (
              <div className="storage-btn-row">
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => {
                    onClearBrowserCache();
                    setConfirmClear(false);
                  }}
                >
                  Confirm Clear Browser Cache
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setConfirmClear(false)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export type BackupPayload = {
  schemaVersion: number;
  exportedAt: number;
  profiles: SavedProfile[];
};
