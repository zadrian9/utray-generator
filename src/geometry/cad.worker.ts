import opencascade from 'replicad-opencascadejs';
import { exportSTEP, loadFont, setOC } from 'replicad';
import type { GeneratorConfig } from '../types/config';
import { buildBrepParts, buildSingleCompoundForStl } from './replicadBuilder';
import {
  buildStoreZip,
  export3MFToArrayBuffer,
  type ThreeMfMeshPart,
  type ZipEntry,
} from './threemfExporter';

let ocInitialized = false;
let fontLoaded = false;

async function ensureOC() {
  if (!ocInitialized) {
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

  if (!fontLoaded) {
    try {
      const base = import.meta.env.BASE_URL || '/';
      const res = await fetch(`${base}fonts/UTray-Bold.ttf`);
      if (res.ok) {
        const fontBuf = await res.arrayBuffer();
        await loadFont(fontBuf, 'UTrayBold');
        fontLoaded = true;
      }
    } catch {
      // Font loading is best-effort; dividers still build without text if unavailable
    }
  }
}

export interface CadWorkerBatchSegment {
  name: string;
  config: GeneratorConfig;
}

export interface CadWorkerRequest {
  id: string;
  format: 'step' | 'stl' | '3mf';
  config: GeneratorConfig;
  batchSegments?: CadWorkerBatchSegment[];
  extraFiles?: Array<{ name: string; content: string }>;
}

export type CadWorkerResponse =
  | { id: string; type: 'STATUS'; message: string }
  | {
      id: string;
      type: 'DONE';
      format: 'step' | 'stl' | '3mf';
      buffer: ArrayBuffer;
      isZip?: boolean;
    }
  | { id: string; type: 'ERROR'; error: string };

const workerCtx = self as unknown as {
  postMessage: (message: CadWorkerResponse, transfer?: Transferable[]) => void;
  onmessage: ((event: MessageEvent<CadWorkerRequest>) => void) | null;
};

async function exportConfigToBuffer(
  format: 'step' | 'stl' | '3mf',
  config: GeneratorConfig,
): Promise<ArrayBuffer> {
  const parts = buildBrepParts(config);
  let compoundToDelete: { delete?: () => void } | null = null;

  try {
    if (format === '3mf') {
      const meshParts: ThreeMfMeshPart[] = parts.map((p) => {
        const meshed = p.shape.mesh({ tolerance: 0.05, angularTolerance: 0.1 });
        return {
          name: p.name,
          role: p.role,
          vertices: meshed.vertices,
          triangles: meshed.triangles,
        };
      });
      return export3MFToArrayBuffer(meshParts);
    }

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

    return await blob.arrayBuffer();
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
}

workerCtx.onmessage = async (event: MessageEvent<CadWorkerRequest>) => {
  const { id, format, config, batchSegments, extraFiles } = event.data;

  try {
    workerCtx.postMessage({
      id,
      type: 'STATUS',
      message: ocInitialized ? 'Building B-Rep geometry...' : 'Loading OpenCASCADE WASM...',
    });

    await ensureOC();

    if (batchSegments && batchSegments.length > 0) {
      const zipEntries: ZipEntry[] = [];
      const usedNames = new Set<string>();
      const bufferCache = new Map<string, Uint8Array>();

      for (let i = 0; i < batchSegments.length; i++) {
        const seg = batchSegments[i];
        const cacheKey = JSON.stringify(seg.config);
        let segBytes = bufferCache.get(cacheKey);
        if (!segBytes) {
          workerCtx.postMessage({
            id,
            type: 'STATUS',
            message: `Building segment ${i + 1}/${batchSegments.length}: ${seg.name} (${format.toUpperCase()})...`,
          });
          const segBuffer = await exportConfigToBuffer(format, seg.config);
          segBytes = new Uint8Array(segBuffer);
          bufferCache.set(cacheKey, segBytes);
        } else {
          workerCtx.postMessage({
            id,
            type: 'STATUS',
            message: `Reusing identical geometry ${i + 1}/${batchSegments.length}: ${seg.name}...`,
          });
        }

        const sanitized =
          seg.name
            .replace(/[^a-zA-Z0-9._-]+/g, '_')
            .replace(/^_+|_+$/g, '') || `segment_${i + 1}`;
        let entryName = `${sanitized}.${format}`;
        if (usedNames.has(entryName)) {
          entryName = `${sanitized}_${i + 1}.${format}`;
        }
        usedNames.add(entryName);
        zipEntries.push({ name: entryName, data: segBytes });
      }

      if (extraFiles && extraFiles.length > 0) {
        const encoder = new TextEncoder();
        for (const extra of extraFiles) {
          if (!usedNames.has(extra.name)) {
            usedNames.add(extra.name);
            zipEntries.push({ name: extra.name, data: encoder.encode(extra.content) });
          }
        }
      }

      workerCtx.postMessage({
        id,
        type: 'STATUS',
        message: `Packaging ${zipEntries.length} ${format.toUpperCase()} files into ZIP...`,
      });

      const zipBuffer = buildStoreZip(zipEntries);
      workerCtx.postMessage(
        {
          id,
          type: 'DONE',
          format,
          isZip: true,
          buffer: zipBuffer,
        },
        [zipBuffer],
      );
      return;
    }

    workerCtx.postMessage({
      id,
      type: 'STATUS',
      message: `Computing & exporting ${format.toUpperCase()}...`,
    });

    const buffer = await exportConfigToBuffer(format, config);
    workerCtx.postMessage(
      {
        id,
        type: 'DONE',
        format,
        buffer,
      },
      [buffer],
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    workerCtx.postMessage({
      id,
      type: 'ERROR',
      error: message,
    });
  }
};
