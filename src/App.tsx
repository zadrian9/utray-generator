import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Download,
  FolderKey,
  Layers,
  LayoutGrid,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Redo2,
  RotateCcw,
  Undo2,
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
import type { SplitTraySegment } from './geometry/dimensions';
import { buildStoreZip, type ZipEntry } from './geometry/threemfExporter';
import type { CadWorkerRequest, CadWorkerResponse } from './geometry/cad.worker';
import CadWorker from './geometry/cad.worker?worker';
import { ControlPanel } from './components/ControlPanel';
import { Viewport3D } from './components/Viewport3D';
import { ExportBar } from './components/ExportBar';
import { OpenScadModal } from './components/OpenScadModal';
import { StorageModal, type BackupPayload } from './components/StorageModal';
import { DrawerPlannerModal } from './components/DrawerPlannerModal';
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
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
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
  const [showDrawerPlanner, setShowDrawerPlanner] = useState(false);

  // PWA install prompt
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null,
  );

  const workerRef = useRef<Worker | null>(null);
  const pendingExportNameRef = useRef<string>('slotbit_model');
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<SavedProfile | null>(null);
  const undoStackRef = useRef<GeneratorConfig[]>([]);
  const redoStackRef = useRef<GeneratorConfig[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 860 : true,
  );

  const pushHistory = useCallback((prevCfg: GeneratorConfig) => {
    undoStackRef.current = [...undoStackRef.current.slice(-49), prevCfg];
    redoStackRef.current = [];
    setCanUndo(true);
    setCanRedo(false);
  }, []);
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
        if (msg.isZip) {
          const blob = new Blob([msg.buffer], { type: 'application/zip' });
          downloadBlob(blob, `${pendingExportNameRef.current}_segments.zip`);
          spawnWorker();
        } else {
          const ext = msg.format;
          const mime =
            msg.format === 'step'
              ? 'application/step'
              : msg.format === '3mf'
                ? 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml'
                : 'application/octet-stream';
          const blob = new Blob([msg.buffer], { type: mime });
          downloadBlob(blob, `${pendingExportNameRef.current}.${ext}`);
        }
      } else if (msg.type === 'ERROR') {
        setIsExporting(false);
        setCadStatus(null);
        setExportError(msg.error);
        spawnWorker();
      }
    };
    worker.onerror = (event: ErrorEvent) => {
      setIsExporting(false);
      setCadStatus(null);
      setExportError(event.message || 'CAD worker crashed during export.');
      spawnWorker();
    };
    worker.onmessageerror = () => {
      setIsExporting(false);
      setCadStatus(null);
      setExportError('CAD worker returned an unreadable message.');
      spawnWorker();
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
        if (Object.keys(filtered).length === 0) return prev;
        pushHistory(prev);
        const next = { ...prev, ...filtered };
        scheduleProfileAutosave(next, modularLocked);
        return next;
      });
    },
    [modularLocked, pushHistory, scheduleProfileAutosave],
  );

  const applyPreset = (presetId: string) => {
    const found = APP_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePresetId(presetId);
    if (modularLocked) {
      updateConfig(found.patch);
    } else {
      pushHistory(config);
      const next = { ...config, ...found.patch };
      setConfig(next);
      scheduleProfileAutosave(next, modularLocked);
    }
  };

  const handleUndo = useCallback(() => {
    if (undoStackRef.current.length === 0) return;
    const prevCfg = undoStackRef.current[undoStackRef.current.length - 1];
    undoStackRef.current = undoStackRef.current.slice(0, -1);
    setConfig((curr) => {
      redoStackRef.current = [...redoStackRef.current.slice(-49), curr];
      setCanUndo(undoStackRef.current.length > 0);
      setCanRedo(true);
      scheduleProfileAutosave(prevCfg, modularLocked);
      return prevCfg;
    });
  }, [modularLocked, scheduleProfileAutosave]);

  const handleRedo = useCallback(() => {
    if (redoStackRef.current.length === 0) return;
    const nextCfg = redoStackRef.current[redoStackRef.current.length - 1];
    redoStackRef.current = redoStackRef.current.slice(0, -1);
    setConfig((curr) => {
      undoStackRef.current = [...undoStackRef.current.slice(-49), curr];
      setCanUndo(true);
      setCanRedo(redoStackRef.current.length > 0);
      scheduleProfileAutosave(nextCfg, modularLocked);
      return nextCfg;
    });
  }, [modularLocked, scheduleProfileAutosave]);

  const handleResetDefaults = useCallback(() => {
    setActivePresetId('custom');
    setConfig((prev) => {
      pushHistory(prev);
      const next = { ...DEFAULT_CONFIG };
      scheduleProfileAutosave(next, modularLocked);
      return next;
    });
    showToast('Reset to default configuration (Ctrl+Z to undo).');
  }, [modularLocked, pushHistory, scheduleProfileAutosave, showToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
        } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
          e.preventDefault();
          handleRedo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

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

  const baseFilename = useCallback(() => {
    const wTag =
      config.widthMode === 'custom'
        ? `${config.customWidthMm}mm`
        : config.widthMode;
    const lTag =
      config.lengthMode === 'units'
        ? `${config.lengthUnits}U`
        : `${config.customLengthMm}mm`;
    return `utray_${config.partMode}_${wTag}x${lTag}`;
  }, [config.customLengthMm, config.customWidthMm, config.lengthMode, config.lengthUnits, config.partMode, config.widthMode]);

  const handleLoadSegment = useCallback(
    (patch: Partial<GeneratorConfig>, description = 'Loaded segment') => {
      setActivePresetId('custom');
      const overrodeLocked =
        modularLocked &&
        Object.entries(patch).some(
          ([k, v]) =>
            MODULAR_LOCK_SET.has(k) &&
            v !== undefined &&
            config[k as keyof GeneratorConfig] !== v,
        );
      pushHistory(config);
      const next = { ...config, ...patch };
      setConfig(next);
      scheduleProfileAutosave(next, modularLocked);
      showToast(
        overrodeLocked
          ? `${description} (applied segment overrides while Modular Lock is active).`
          : `${description}.`,
      );
    },
    [config, modularLocked, pushHistory, scheduleProfileAutosave, showToast],
  );

  const handleExportSplitZip = useCallback(
    (format: 'step' | 'stl' | '3mf' | 'scad', segments: SplitTraySegment[]) => {
      if (!segments || segments.length === 0) return;
      const baseName = baseFilename();

      if (format === 'scad') {
        const encoder = new TextEncoder();
        const usedNames = new Set<string>();
        const entries: ZipEntry[] = segments.map((seg, i) => {
          const sanitized =
            seg.label
              .replace(/[^a-zA-Z0-9._-]+/g, '_')
              .replace(/^_+|_+$/g, '') || `segment_${i + 1}`;
          let entryName = `${sanitized}.scad`;
          if (usedNames.has(entryName)) {
            entryName = `${sanitized}_${i + 1}.scad`;
          }
          usedNames.add(entryName);
          return {
            name: entryName,
            data: encoder.encode(generateOpenSCAD(seg.config)),
          };
        });
        const zipBuffer = buildStoreZip(entries);
        downloadBlob(
          new Blob([zipBuffer], { type: 'application/zip' }),
          `${baseName}_segments_scad.zip`,
        );
        showToast(`Exported ${entries.length} OpenSCAD segment(s) to ZIP.`);
        return;
      }

      if (!workerRef.current || isExporting) return;
      setExportError(null);
      setIsExporting(true);
      setCadStatus(
        `Starting batch ${format.toUpperCase()} export (${segments.length} segments)...`,
      );
      pendingExportNameRef.current = baseName;
      const req: CadWorkerRequest = {
        id: `${Date.now()}`,
        format,
        config,
        batchSegments: segments.map((seg, i) => ({
          name: seg.label || `segment_${i + 1}`,
          config: seg.config,
        })),
      };
      workerRef.current.postMessage(req);
    },
    [baseFilename, config, isExporting, showToast],
  );

  const handleExportDrawerZip = useCallback(
    (
      format: 'step' | 'stl' | '3mf' | 'scad',
      items: Array<{ name: string; config: GeneratorConfig }>,
      summaryText: string,
      zipBaseName: string,
    ) => {
      if (!items || items.length === 0) return;

      if (format === 'scad') {
        const encoder = new TextEncoder();
        const usedNames = new Set<string>();
        const entries: ZipEntry[] = items.map((item, i) => {
          const sanitized =
            item.name
              .replace(/[^a-zA-Z0-9._-]+/g, '_')
              .replace(/^_+|_+$/g, '') || `piece_${i + 1}`;
          let entryName = `${sanitized}.scad`;
          if (usedNames.has(entryName)) {
            entryName = `${sanitized}_${i + 1}.scad`;
          }
          usedNames.add(entryName);
          return {
            name: entryName,
            data: encoder.encode(generateOpenSCAD(item.config)),
          };
        });
        entries.push({
          name: 'DRAWER_LAYOUT_SUMMARY.txt',
          data: encoder.encode(summaryText),
        });
        const zipBuffer = buildStoreZip(entries);
        downloadBlob(
          new Blob([zipBuffer], { type: 'application/zip' }),
          `${zipBaseName}_scad.zip`,
        );
        showToast(`Exported ${items.length} drawer piece(s) (.scad) to ZIP.`);
        return;
      }

      if (!workerRef.current || isExporting) return;
      setExportError(null);
      setIsExporting(true);
      setCadStatus(
        `Starting drawer ${format.toUpperCase()} ZIP export (${items.length} pieces)...`,
      );
      pendingExportNameRef.current = zipBaseName;
      const req: CadWorkerRequest = {
        id: `${Date.now()}`,
        format,
        config,
        batchSegments: items,
        extraFiles: [
          { name: 'DRAWER_LAYOUT_SUMMARY.txt', content: summaryText },
        ],
      };
      workerRef.current.postMessage(req);
    },
    [config, isExporting, showToast],
  );

  const triggerCadExport = (format: 'step' | 'stl' | '3mf') => {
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
          <button
            type="button"
            className="sidebar-toggle"
            onClick={() => setSidebarOpen((o) => !o)}
            title={sidebarOpen ? 'Hide parameters sidebar' : 'Show parameters sidebar'}
            aria-label={sidebarOpen ? 'Hide parameters sidebar' : 'Show parameters sidebar'}
          >
            {sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
          </button>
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

          <div className="icon-btn-group">
            <button
              type="button"
              className="icon-btn"
              disabled={!canUndo}
              onClick={handleUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              className="icon-btn"
              disabled={!canRedo}
              onClick={handleRedo}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
            >
              <Redo2 size={14} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={handleResetDefaults}
              title="Reset to Defaults"
              aria-label="Reset to Defaults"
            >
              <RotateCcw size={14} />
            </button>
          </div>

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
        <div className={`sidebar-shell ${sidebarOpen ? '' : 'is-collapsed'}`}>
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
            onOpenDrawerPlanner={() => setShowDrawerPlanner(true)}
            onLoadConfig={handleLoadSegment}
            onExportSplitZip={handleExportSplitZip}
            isExporting={isExporting}
          />
        </div>
        <section className="viewport-area">
          <Viewport3D config={config} />
          <ExportBar
            partMode={config.partMode}
            cadStatus={cadStatus}
            isExporting={isExporting}
            onExportStep={() => triggerCadExport('step')}
            onExportStl={() => triggerCadExport('stl')}
            onExport3mf={() => triggerCadExport('3mf')}
            onExportScad={handleExportScad}
            onPreviewScad={() => setScadModalCode(generateOpenSCAD(config))}
            onSavePreset={handleSaveJson}
            onLoadPreset={handleLoadJson}
            onShareLink={handleShareLink}
            onOpenDrawerPlanner={() => setShowDrawerPlanner(true)}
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

      {showDrawerPlanner && (
        <DrawerPlannerModal
          config={config}
          isExporting={isExporting}
          cadStatus={cadStatus}
          exportError={exportError}
          onDismissError={() => setExportError(null)}
          onLoadSegment={handleLoadSegment}
          onExportAllZip={handleExportDrawerZip}
          onClose={() => setShowDrawerPlanner(false)}
        />
      )}
    </div>
  );
}

export default App;
