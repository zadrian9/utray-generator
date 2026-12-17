import opencascade from 'replicad-opencascadejs';
import { exportSTEP, setOC } from 'replicad';
import type { GeneratorConfig } from '../types/config';
import { buildBrepParts, buildSingleCompoundForStl } from './replicadBuilder';

let ocInitialized = false;

async function ensureOC() {
  if (ocInitialized) return;
  const initFn = opencascade as unknown as (opts: {
    locateFile: (path: string) => string;
  }) => Promise<unknown>;

  const OC = await initFn({
    locateFile: (path: string) => {
      const base = import.meta.env.BASE_URL || '/';
      return `${base}${path}`;
    },
  });
  setOC(OC as Parameters<typeof setOC>[0]);
  ocInitialized = true;
}

export interface CadWorkerRequest {
  id: string;
  format: 'step' | 'stl';
  config: GeneratorConfig;
}

export type CadWorkerResponse =
  | { id: string; type: 'STATUS'; message: string }
  | { id: string; type: 'DONE'; format: 'step' | 'stl'; buffer: ArrayBuffer }
  | { id: string; type: 'ERROR'; error: string };

const workerCtx = self as unknown as {
  postMessage: (message: CadWorkerResponse, transfer?: Transferable[]) => void;
  onmessage: ((event: MessageEvent<CadWorkerRequest>) => void) | null;
};

workerCtx.onmessage = async (event: MessageEvent<CadWorkerRequest>) => {
  const { id, format, config } = event.data;

  try {
    workerCtx.postMessage({
      id,
      type: 'STATUS',
      message: ocInitialized ? 'Building B-Rep geometry...' : 'Loading OpenCASCADE WASM...',
    });

    await ensureOC();

    workerCtx.postMessage({
      id,
      type: 'STATUS',
      message: 'Computing exact B-Rep solids...',
    });

    const parts = buildBrepParts(config);
    let compoundToDelete: { delete?: () => void } | null = null;

    try {
      workerCtx.postMessage({
        id,
        type: 'STATUS',
        message: `Exporting ${format.toUpperCase()}...`,
      });

      let blob: Blob;
      if (format === 'step') {
        blob = exportSTEP(parts);
      } else {
        const compound = buildSingleCompoundForStl(parts);
        if (parts.length !== 1) {
          compoundToDelete = compound;
        }
        blob = compound.blobSTL({
          tolerance: 0.05,
          angularTolerance: 0.1,
          binary: true,
        });
      }

      const buffer = await blob.arrayBuffer();
      workerCtx.postMessage(
        {
          id,
          type: 'DONE',
          format,
          buffer,
        },
        [buffer],
      );
    } finally {
      try {
        compoundToDelete?.delete?.();
      } catch {
        // ignore cleanup error
      }
      for (const p of parts) {
        try {
          p.shape.delete();
        } catch {
          // ignore cleanup error
        }
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    workerCtx.postMessage({
      id,
      type: 'ERROR',
      error: message,
    });
  }
};
