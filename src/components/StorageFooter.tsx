import React from 'react';
import { HardDrive, Lock, Settings, Unlock } from 'lucide-react';
import {
  formatBytes,
  type PersistenceInfo,
  type StorageEstimateInfo,
  type StorageMode,
} from '../storage/localStorageEngine';

interface StorageFooterProps {
  storageMode: StorageMode;
  folderName: string | null;
  saveState: 'saved' | 'saving' | 'cached-disconnected';
  estimate: StorageEstimateInfo;
  currentProfileBytes: number;
  persistence: PersistenceInfo;
  onRequestPersist: () => void;
  onOpenSettings: () => void;
}

export const StorageFooter: React.FC<StorageFooterProps> = ({
  storageMode,
  folderName,
  saveState,
  estimate,
  currentProfileBytes,
  persistence,
  onRequestPersist,
  onOpenSettings,
}) => {
  const pct =
    estimate.supported && estimate.quota > 0
      ? Math.min(100, (estimate.usage / estimate.quota) * 100)
      : 0;
  const barWidth = estimate.usage > 0 ? Math.max(2, pct) : 0;
  const barColor =
    pct > 80 ? 'danger' : pct > 50 ? 'warn' : 'normal';

  const modeLabel =
    storageMode === 'folder' && folderName
      ? `📁 ${folderName}`
      : '🌐 Browser Cache';

  const stateLabel =
    saveState === 'saving'
      ? 'Saving…'
      : saveState === 'cached-disconnected'
        ? 'Cached — Reconnect Folder'
        : 'Saved';

  return (
    <div className="storage-footer">
      <div className="storage-footer-top">
        <span className="storage-mode-label" title={modeLabel}>
          {modeLabel}
        </span>
        <span className={`save-state ${saveState}`}>{stateLabel}</span>
      </div>

      <div className="storage-meter">
        <div className="storage-meter-text">
          <span>
            {estimate.supported
              ? storageMode === 'folder'
                ? `💾 Mirror: ${formatBytes(estimate.usage)}`
                : `💾 ${formatBytes(estimate.usage)} used`
              : '💾 Local IndexedDB'}
          </span>
          <span className="mono">Current: {formatBytes(currentProfileBytes)}</span>
        </div>
        <div className="storage-bar-track">
          <div
            className={`storage-bar-fill ${barColor}`}
            style={{ width: `${barWidth}%` }}
          />
        </div>
      </div>

      <div className="storage-footer-actions">
        <button
          type="button"
          id="lockStorageBtn"
          className={`btn-storage ${persistence.persisted ? 'locked' : ''}`}
          hidden={!persistence.supported}
          disabled={persistence.persisted}
          onClick={onRequestPersist}
          title={
            persistence.persisted
              ? 'Persistent storage is locked — browser will not auto-evict'
              : 'Request persistent storage so browser does not auto-evict your profiles'
          }
        >
          {persistence.persisted ? <Lock size={12} /> : <Unlock size={12} />}
          <span>
            {persistence.persisted ? 'Storage Locked' : 'Lock Offline Storage'}
          </span>
        </button>

        <button
          type="button"
          className="btn-storage"
          onClick={onOpenSettings}
          title="Storage & Backup Settings"
        >
          <Settings size={12} />
          <span>Storage</span>
        </button>
      </div>

      {!persistence.supported && (
        <div id="persistStatus" className="persist-note">
          <HardDrive size={11} /> Persistence API unavailable
        </div>
      )}
    </div>
  );
};
