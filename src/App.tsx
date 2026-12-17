import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Download,
  FolderKey,
  Layers,
  LayoutGrid,
  Package,
} from 'lucide-react';
import {
  APP_PRESETS,
  DEFAULT_CONFIG,
  MODULAR_LOCK_SET,
  type GeneratorConfig,
  type PartMode,
  type SavedProfile,
} from './types/config';
import { generateOpenSCAD } from './geometry/openscadGenerator';
import type { CadWorkerRequest, CadWorkerResponse } from './geometry/cad.worker';
import CadWorker from './geometry/cad.worker?worker';
import { ControlPanel } from './components/ControlPanel';
import { Viewport3D } from './components/Viewport3D';
import { ExportBar } from './components/ExportBar';
import { OpenScadModal } from './components/OpenScadModal';
import { StorageModal, type BackupPayload } from './components/StorageModal';
import {
  clearBrowserCacheOnly,
  deleteProfile,
  getActiveProfileId,
  getAllIdbProfiles,
  getPersistenceStatus,
  getStorageEstimate,
  getStorageMode,
  getSyncChannel,
  initializeStorage,
  importProfilesBackup,
  pickLocalFolder,
  reconnectLocalFolder,
  reloadFromFolder,
  requestPersistentStorage,
  saveProfile,
  SCHEMA_VERSION,
  setActiveProfileId,
  switchToBrowserCache,
  type PersistenceInfo,
  type StorageEstimateInfo,
  type StorageMode,
} from './storage/localStorageEngine';
import {
  buildShareUrl,
  decodeConfigFromHash,
  encodeConfigToHash,
} from './utils/shareLink';

const PART_TABS: Array<{ mode: PartMode; label: string; icon: React.ReactNode }> = [
  { mode: 'assembly', label: 'Assembly', icon: <Package size={14} /> },
  { mode: 'tray', label: 'Tray Only', icon: <Box size={14} /> },
  { mode: 'divider', label: 'Single Divider', icon: <Layers size={14} /> },
  { mode: 'divider-plate', label: 'Divider Plate', icon: <LayoutGrid size={14} /> },
];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function App() {
  const initialShared = useMemo(() => {
    if (typeof window === 'undefined') return null;
    return decodeConfigFromHash(window.location.hash || window.location.search);
  }, []);

  const [config, setConfig] = useState<GeneratorConfig>(
    initialShared?.config ?? DEFAULT_CONFIG,
  );
  const [modularLocked, setModularLocked] = useState<boolean>(
    initialShared?.modularLocked ?? false,
  );
  const [activePresetId, setActivePresetId] = useState<string>(
    initialShared ? 'custom' : 'bitfinity-1u',
  );
  const [isExporting, setIsExporting] = useState(false);
  const [cadStatus, setCadStatus] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [scadModalCode, setScadModalCode] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(
    initialShared ? 'Loaded configuration from shared link.' : null,
  );

  // Local-first storage state
  const [profiles, setProfiles] = useState<SavedProfile[]>([]);
  const [activeProfileId, setActiveProfileIdState] = useState<string | null>(() =>
    initialShared ? null : getActiveProfileId(),
  );
  const [storageMode, setStorageModeState] = useState<StorageMode>(() =>
    getStorageMode(),
  );
  const [folderName, setFolderName] = useState<string | null>(null);
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'cached-disconnected'>(
    'saved',
  );
  const [storageEstimate, setStorageEstimate] = useState<StorageEstimateInfo>({
    usage: 0,
    quota: 0,
    supported: false,
  });
  const [persistence, setPersistence] = useState<PersistenceInfo>({
    supported: false,
    persisted: false,
  });
  const [showStorageModal, setShowStorageModal] = useState(false);

  // PWA install prompt
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null,
  );

  const workerRef = useRef<Worker | null>(null);
  const pendingExportNameRef = useRef<string>('slotbit_model');
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<SavedProfile | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  const refreshMeters = useCallback(async () => {
    const [est, pers] = await Promise.all([
      getStorageEstimate(),
      getPersistenceStatus(),
    ]);
    setStorageEstimate(est);
    setPersistence(pers);
  }, []);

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

  // PWA install prompt lifecycle
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      showToast('App installed! Offline storage & WASM CAD are ready.');
      void refreshMeters();
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [refreshMeters, showToast]);

  // Initialize local storage & multi-tab sync
  useEffect(() => {
    let active = true;
    (async () => {
      const res = await initializeStorage();
      if (!active) return;
      setProfiles(res.profiles);
      setStorageModeState(getStorageMode());
      setFolderName(res.folderName);
      setNeedsReconnect(res.needsReconnect);
      if (res.needsReconnect) {
        setSaveState('cached-disconnected');
      }
      if (res.staleFallback) {
        showToast('Linked folder was unavailable — fell back to Browser Cache.');
      }

      if (!initialShared) {
        const savedActiveId = getActiveProfileId();
        const found = res.profiles.find((p) => p.id === savedActiveId);
        if (found) {
          setConfig({ ...DEFAULT_CONFIG, ...found.config });
          setModularLocked(Boolean(found.modularLocked));
          setActiveProfileIdState(found.id);
          setActivePresetId('custom');
        }
      }
      await refreshMeters();
    })();

    const ch = getSyncChannel();
    const onBroadcast = () => {
      void (async () => {
        const updated = await getAllIdbProfiles();
        setProfiles(updated);
        setStorageModeState(getStorageMode());
        await refreshMeters();
      })();
    };
    ch?.addEventListener('message', onBroadcast);

    const onFocus = () => {
      if (getStorageMode() === 'folder' && !needsReconnect) {
        void (async () => {
          const res = await initializeStorage();
          setProfiles(res.profiles);
          setNeedsReconnect(res.needsReconnect);
          await refreshMeters();
        })();
      }
    };
    window.addEventListener('focus', onFocus);

    return () => {
      active = false;
      ch?.removeEventListener('message', onBroadcast);
      window.removeEventListener('focus', onFocus);
    };
  }, [initialShared, needsReconnect, refreshMeters, showToast]);

  // Persist pending debounced profile save
  const flushPendingSave = useCallback(async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    if (!pending) return;
    pendingSaveRef.current = null;
    try {
      const res = await saveProfile(pending);
      setSaveState(res.needsReconnect ? 'cached-disconnected' : 'saved');
      setNeedsReconnect(res.needsReconnect);
      await refreshMeters();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'QuotaExceededError') {
        showToast('Storage quota exceeded! Export a JSON backup or clear old profiles.');
      }
    }
  }, [refreshMeters, showToast]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingSave();
      }
    };
    const onPageHide = () => {
      void flushPendingSave();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [flushPendingSave]);

  const scheduleProfileAutosave = useCallback(
    (nextCfg: GeneratorConfig, nextLocked: boolean) => {
      if (!activeProfileId) return;
      const existing = profiles.find((p) => p.id === activeProfileId);
      if (!existing) return;

      const updated: SavedProfile = {
        ...existing,
        config: nextCfg,
        modularLocked: nextLocked,
        schemaVersion: SCHEMA_VERSION,
        updatedAt: Date.now(),
      };
      setProfiles((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p)),
      );
      pendingSaveRef.current = updated;
      setSaveState('saving');
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        void flushPendingSave();
      }, 300);
    },
    [activeProfileId, flushPendingSave, profiles],
  );

  const updateConfig = useCallback(
    (patch: Partial<GeneratorConfig>) => {
      setActivePresetId('custom');
      setConfig((prev) => {
        const filtered: Partial<GeneratorConfig> = {};
        for (const [k, v] of Object.entries(patch)) {
          if (modularLocked && MODULAR_LOCK_SET.has(k)) continue;
          (filtered as Record<string, unknown>)[k] = v;
        }
        const next = { ...prev, ...filtered };
        scheduleProfileAutosave(next, modularLocked);
        return next;
      });
    },
    [modularLocked, scheduleProfileAutosave],
  );

  const applyPreset = (presetId: string) => {
    const found = APP_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePresetId(presetId);
    if (modularLocked) {
      updateConfig(found.patch);
    } else {
      const next = { ...config, ...found.patch };
      setConfig(next);
      scheduleProfileAutosave(next, modularLocked);
    }
  };

  const handleToggleModularLock = () => {
    const nextLocked = !modularLocked;
    setModularLocked(nextLocked);
    scheduleProfileAutosave(config, nextLocked);
    showToast(
      nextLocked
        ? 'Modular Profile Locked — mating dimensions stay fixed across trays.'
        : 'Modular Profile Unlocked — all settings editable.',
    );
  };

  const handleSaveProfile = async (asNew = true) => {
    const defaultName =
      profiles.find((p) => p.id === activeProfileId)?.name ||
      `Modular ${config.widthMode} (${config.wallHeight}mm)`;
    const name = asNew
      ? window.prompt('Profile name:', defaultName)?.trim()
      : defaultName;
    if (!name) return;

    const id =
      asNew || !activeProfileId
        ? `prof_${Date.now().toString(36)}`
        : activeProfileId;
    const record: SavedProfile = {
      id,
      name,
      config,
      modularLocked,
      schemaVersion: SCHEMA_VERSION,
      updatedAt: Date.now(),
    };

    try {
      const res = await saveProfile(record);
      setProfiles((prev) => [record, ...prev.filter((p) => p.id !== id)]);
      setActiveProfileIdState(id);
      setActiveProfileId(id);
      setSaveState(res.needsReconnect ? 'cached-disconnected' : 'saved');
      setNeedsReconnect(res.needsReconnect);
      await refreshMeters();
      showToast(`Saved profile "${name}".`);
    } catch (err) {
      showToast(
        err instanceof Error ? `Save failed: ${err.message}` : 'Failed to save profile.',
      );
    }
  };

  const handleSelectProfile = (id: string) => {
    const found = profiles.find((p) => p.id === id);
    if (!found) return;
    setActiveProfileIdState(found.id);
    setActiveProfileId(found.id);
    setConfig({ ...DEFAULT_CONFIG, ...found.config });
    setModularLocked(Boolean(found.modularLocked));
    setActivePresetId('custom');
    showToast(`Loaded "${found.name}".`);
  };

  const handleDeleteProfile = async (id: string) => {
    await deleteProfile(id);
    setProfiles((prev) => prev.filter((p) => p.id !== id));
    if (activeProfileId === id) {
      setActiveProfileIdState(null);
      setActiveProfileId(null);
    }
    await refreshMeters();
    showToast('Profile deleted.');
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
    return `utray_${config.partMode}_${wTag}x${lTag}`;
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
      const next = { ...DEFAULT_CONFIG, ...parsed };
      setConfig(next);
      scheduleProfileAutosave(next, modularLocked);
    } catch {
      setExportError('Invalid JSON preset file.');
    }
  };

  const handleShareLink = async () => {
    const url = buildShareUrl(config, modularLocked);
    window.history.replaceState(null, '', encodeConfigToHash(config, modularLocked));
    try {
      await navigator.clipboard.writeText(url);
      showToast('Shareable configuration link copied to clipboard!');
    } catch {
      showToast('URL updated in address bar — copy it to share.');
    }
  };

  const handleRequestPersist = async () => {
    const res = await requestPersistentStorage();
    setPersistence(res);
    if (res.persisted) {
      showToast('Offline storage locked — browser will not auto-evict your profiles.');
    } else {
      showToast(
        'Browser kept best-effort mode. Install as a PWA, bookmark this app, or link a Direct Local Folder.',
      );
    }
  };

  const handlePickFolder = async (migrateExisting: boolean) => {
    try {
      const res = await pickLocalFolder(migrateExisting);
      setProfiles(res.profiles);
      setStorageModeState('folder');
      setFolderName(res.folderName);
      setNeedsReconnect(false);
      setSaveState('saved');
      await refreshMeters();
      showToast(`Linked local folder "${res.folderName}".`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      showToast(
        err instanceof Error ? err.message : 'Could not open local folder.',
      );
    }
  };

  const handleReconnectFolder = async () => {
    try {
      const res = await reconnectLocalFolder();
      setProfiles(res.profiles);
      setStorageModeState(getStorageMode());
      setFolderName(res.folderName);
      setNeedsReconnect(res.needsReconnect);
      setSaveState(res.needsReconnect ? 'cached-disconnected' : 'saved');
      await refreshMeters();
      if (!res.needsReconnect && res.folderName) {
        showToast(`Reconnected "${res.folderName}" and synced profiles.`);
      }
    } catch {
      showToast('Failed to reconnect local folder.');
    }
  };

  const handleReloadFolder = async () => {
    try {
      const res = await reloadFromFolder();
      setProfiles(res.profiles);
      setNeedsReconnect(res.needsReconnect);
      setSaveState(res.needsReconnect ? 'cached-disconnected' : 'saved');
      await refreshMeters();
      showToast('Reloaded profiles from folder.');
    } catch {
      showToast('Could not reload from folder.');
    }
  };

  const handleSwitchToBrowser = async () => {
    await switchToBrowserCache();
    setStorageModeState('browser');
    setNeedsReconnect(false);
    setSaveState('saved');
    showToast('Switched to Browser Cache (IndexedDB).');
  };

  const handleExportBackup = () => {
    const payload: BackupPayload = {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: Date.now(),
      profiles,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    downloadBlob(blob, 'utray-generator-profiles-backup.json');
  };

  const handleImportBackup = async (file: File, strategy: 'merge' | 'replace') => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<BackupPayload>;
      if (!parsed || !Array.isArray(parsed.profiles)) {
        showToast('Invalid backup file format.');
        return;
      }
      const next = await importProfilesBackup(parsed.profiles, strategy);
      setProfiles(next);
      await refreshMeters();
      showToast(`Imported ${parsed.profiles.length} profile(s) (${strategy}).`);
    } catch {
      showToast('Failed to import backup JSON.');
    }
  };

  const handleClearBrowserCache = async () => {
    await clearBrowserCacheOnly();
    setProfiles([]);
    setActiveProfileIdState(null);
    setStorageModeState('browser');
    setFolderName(null);
    setNeedsReconnect(false);
    setSaveState('saved');
    await refreshMeters();
    showToast('Browser cache cleared (linked folder files untouched).');
  };

  const currentProfileBytes = useMemo(() => {
    try {
      return new Blob([JSON.stringify({ config, modularLocked })]).size;
    } catch {
      return 0;
    }
  }, [config, modularLocked]);

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <svg viewBox="0 0 64 64" width="34" height="34" fill="none">
              <rect width="64" height="64" rx="14" fill="#0b0f17" />
              <rect
                x="8"
                y="10"
                width="48"
                height="44"
                rx="8"
                fill="#1e293b"
                stroke="#38bdf8"
                strokeWidth="3"
              />
              <path
                d="M16 18v16c0 6.627 5.373 12 12 12h8c6.627 0 12-5.373 12-12V18"
                stroke="#f59e0b"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <line x1="24" y1="22" x2="24" y2="44" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="32" y1="22" x2="32" y2="44" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="40" y1="22" x2="40" y2="44" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <h1>UTray Generator</h1>
            <span className="brand-sub">
              Modular Gridfinity U-Channel Tooling Trays &amp; Dividers
            </span>
          </div>
        </div>

        <div className="header-controls">
          <button
            type="button"
            id="folderReconnectBtn"
            className="btn-reconnect"
            hidden={!(storageMode === 'folder' && needsReconnect)}
            onClick={handleReconnectFolder}
          >
            <FolderKey size={14} /> Reconnect Folder
          </button>

          <button
            type="button"
            className="btn-install"
            hidden={!installPrompt}
            onClick={async () => {
              if (!installPrompt) return;
              await installPrompt.prompt();
              await installPrompt.userChoice;
              setInstallPrompt(null);
            }}
          >
            <Download size={14} /> Install App
          </button>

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

      {toast && (
        <div className="toast-banner">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)}>
            Dismiss
          </button>
        </div>
      )}

      {exportError && (
        <div className="error-banner">
          <span>CAD Export Error: {exportError}</span>
          <button type="button" onClick={() => setExportError(null)}>
            Dismiss
          </button>
        </div>
      )}

      <main className="workspace">
        <ControlPanel
          config={config}
          onChange={updateConfig}
          modularLocked={modularLocked}
          onToggleModularLock={handleToggleModularLock}
          profiles={profiles}
          activeProfileId={activeProfileId}
          onSelectProfile={handleSelectProfile}
          onSaveProfile={handleSaveProfile}
          onDeleteProfile={handleDeleteProfile}
          storageMode={storageMode}
          folderName={folderName}
          saveState={saveState}
          storageEstimate={storageEstimate}
          currentProfileBytes={currentProfileBytes}
          persistence={persistence}
          onRequestPersist={handleRequestPersist}
          onOpenStorageSettings={() => setShowStorageModal(true)}
        />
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
            onShareLink={handleShareLink}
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

      {showStorageModal && (
        <StorageModal
          storageMode={storageMode}
          folderName={folderName}
          needsReconnect={needsReconnect}
          profilesCount={profiles.length}
          onClose={() => setShowStorageModal(false)}
          onPickFolder={handlePickFolder}
          onSwitchToBrowser={handleSwitchToBrowser}
          onReloadFolder={handleReloadFolder}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onClearBrowserCache={handleClearBrowserCache}
        />
      )}
    </div>
  );
}

export default App;
