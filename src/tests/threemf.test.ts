import { describe, expect, it } from 'vitest';
import opencascade from 'replicad-opencascadejs';
import { setOC } from 'replicad';
import { DEFAULT_CONFIG, type GeneratorConfig } from '../types/config';
import { buildBrepParts, buildSingleCompoundForStl } from '../geometry/replicadBuilder';
import {
  buildStoreZip,
  export3MFToArrayBuffer,
  weldMeshFor3MF,
} from '../geometry/threemfExporter';

let ocReady: Promise<void> | null = null;
function initOcForTests(): Promise<void> {
  if (!ocReady) {
    ocReady = (async () => {
      const initFn = opencascade as unknown as () => Promise<unknown>;
      const OC = await initFn();
      setOC(OC as Parameters<typeof setOC>[0]);
    })();
  }
  return ocReady;
}

describe('buildStoreZip', () => {
  it('packages multiple files into a valid Store-ZIP archive with PK headers and payloads', () => {
    const encoder = new TextEncoder();
    const payloadA = encoder.encode('solid seg1\nendsolid seg1\n');
    const payloadB = encoder.encode('ISO-10303-21;\nEND-ISO-10303-21;\n');
    const payloadC = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);

    const buf = buildStoreZip([
      { name: 'Seg_1_Front.stl', data: payloadA },
      { name: 'Seg_2_Back.step', data: payloadB },
      { name: 'Seg_3_Mid.bin', data: payloadC },
    ]);

    const bytes = new Uint8Array(buf);
    const view = new DataView(buf);

    // Local file header PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    // End of central directory PK\x05\x06
    const eocdOffset = bytes.length - 22;
    expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
    expect(view.getUint16(eocdOffset + 8, true)).toBe(3); // entries on disk
    expect(view.getUint16(eocdOffset + 10, true)).toBe(3); // total entries

    const centralOffset = view.getUint32(eocdOffset + 16, true);
    expect(view.getUint32(centralOffset, true)).toBe(0x02014b50);

    // Parse all 3 local file headers and verify filenames + exact payloads
    const decodedNames: string[] = [];
    const decodedPayloads: Uint8Array[] = [];
    let cursor = 0;
    for (let i = 0; i < 3; i++) {
      expect(view.getUint32(cursor, true)).toBe(0x04034b50);
      const compSize = view.getUint32(cursor + 18, true);
      const uncompSize = view.getUint32(cursor + 22, true);
      const nameLen = view.getUint16(cursor + 26, true);
      const extraLen = view.getUint16(cursor + 28, true);
      expect(compSize).toBe(uncompSize);
      expect(compSize).toBeGreaterThan(0);

      const nameStart = cursor + 30;
      const dataStart = nameStart + nameLen + extraLen;
      decodedNames.push(
        new TextDecoder().decode(bytes.subarray(nameStart, nameStart + nameLen)),
      );
      decodedPayloads.push(bytes.subarray(dataStart, dataStart + compSize));
      cursor = dataStart + compSize;
    }

    expect(decodedNames).toEqual([
      'Seg_1_Front.stl',
      'Seg_2_Back.step',
      'Seg_3_Mid.bin',
    ]);
    expect(Array.from(decodedPayloads[0])).toEqual(Array.from(payloadA));
    expect(Array.from(decodedPayloads[1])).toEqual(Array.from(payloadB));
    expect(Array.from(decodedPayloads[2])).toEqual(Array.from(payloadC));
  });

  it('handles an empty entry list with a valid 22-byte EOCD header', () => {
    const buf = buildStoreZip([]);
    expect(buf.byteLength).toBe(22);
    const view = new DataView(buf);
    expect(view.getUint32(0, true)).toBe(0x06054b50);
    expect(view.getUint16(10, true)).toBe(0);
  });
});

describe('export3MFToArrayBuffer', () => {
  it('generates a valid Store-ZIP 3MF archive with multi-body objects and basematerials', () => {
    const triVerts = [0, 0, 0, 10, 0, 0, 0, 10, 0];
    const triIdx = [0, 1, 2];

    const buf = export3MFToArrayBuffer([
      { name: 'UTray_Tray_1U', role: 'tray', vertices: triVerts, triangles: triIdx },
      { name: 'Divider_1', role: 'divider', vertices: triVerts, triangles: triIdx },
      { name: 'Label_1', role: 'label', vertices: triVerts, triangles: triIdx },
    ]);

    const bytes = new Uint8Array(buf);
    // PK local file header signature at byte 0: 0x50 0x4b 0x03 0x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    // End of central directory signature near end: 0x50 0x4b 0x05 0x06
    const eocdOffset = bytes.length - 22;
    expect(bytes[eocdOffset]).toBe(0x50);
    expect(bytes[eocdOffset + 1]).toBe(0x4b);
    expect(bytes[eocdOffset + 2]).toBe(0x05);
    expect(bytes[eocdOffset + 3]).toBe(0x06);

    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('[Content_Types].xml');
    expect(text).toContain('_rels/.rels');
    expect(text).toContain('3D/3dmodel.model');
    expect(text).toContain('<basematerials id="1">');
    expect(text).toContain('<base name="Tray" displaycolor="#3B82F6FF"/>');
    expect(text).toContain('<base name="Dividers" displaycolor="#EAB308FF"/>');
    expect(text).toContain('<base name="Labels" displaycolor="#F8FAFCFF"/>');
    expect(text).toContain('name="UTray_Tray_1U" type="model" pid="1" pindex="0"');
    expect(text).toContain('name="Divider_1" type="model" pid="1" pindex="1"');
    expect(text).toContain('name="Label_1" type="model" pid="1" pindex="2"');
  });

  it('supports multi-lane multi-body object names and XML escaping in 3MF output', () => {
    const triVerts = [0, 0, 0, 10, 0, 0, 0, 10, 0];
    const triIdx = [0, 1, 2];

    const buf = export3MFToArrayBuffer([
      { name: 'UTray_Tray_2U', role: 'tray', vertices: triVerts, triangles: triIdx },
      { name: 'Divider_L1_1', role: 'divider', vertices: triVerts, triangles: triIdx },
      { name: 'Divider_L2_1', role: 'divider', vertices: triVerts, triangles: triIdx },
      { name: 'Label_L2_1"quote', role: 'label', vertices: triVerts, triangles: triIdx },
    ]);

    const text = new TextDecoder().decode(new Uint8Array(buf));
    expect(text).toContain('name="UTray_Tray_2U" type="model" pid="1" pindex="0"');
    expect(text).toContain('name="Divider_L1_1" type="model" pid="1" pindex="1"');
    expect(text).toContain('name="Divider_L2_1" type="model" pid="1" pindex="1"');
    expect(text).toContain('name="Label_L2_1&quot;quote" type="model" pid="1" pindex="2"');
    expect(text).toContain('<item objectid="2"/>');
    expect(text).toContain('<item objectid="5"/>');
  });

  it('throws when all input meshes are empty', () => {
    expect(() =>
      export3MFToArrayBuffer([
        { name: 'Empty', role: 'tray', vertices: [], triangles: [] },
      ]),
    ).toThrow(/no non-empty meshes/i);
  });

  it('weldMeshFor3MF deduplicates shared vertices, normalizes -0, and drops degenerate triangles', () => {
    const vertices = [
      -0, 0, 0,
      10, 0, 0,
      0, 10, 0,
      // Duplicate vertices with tiny floating-point noise (< 0.00005mm)
      0.00001, -0.00001, 0,
      10.00001, 0, 0,
      10, 10, 0,
    ];
    const triangles = [
      0, 1, 2,
      3, 4, 5, // shares edge (0,1) via duplicated verts 3,4
      0, 3, 1, // collapses to (0, 0, 1) -> degenerate, should be dropped
    ];

    const welded = weldMeshFor3MF(vertices, triangles, 4);
    expect(welded.vertices).toEqual([0, 0, 0, 10, 0, 0, 0, 10, 0, 10, 10, 0]);
    expect(Object.is(welded.vertices[0], -0)).toBe(false);
    expect(welded.triangles).toEqual([0, 1, 2, 0, 1, 3]);
  });
});

describe('replicadBuilder B-Rep Phase 2 geometry (OCCT WASM)', () => {
  it('builds closed-end stacking lip + finger scoop + X-dovetail socket reaching totalHeight', async () => {
    await initOcForTests();
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'tray',
      widthMode: '1U',
      lengthMode: 'units',
      lengthUnits: 2,
      wallHeight: 22,
      endCaps: 'both',
      enableStackingLip: true,
      enableFingerScoop: true,
      scoopRadius: 10,
      enableInterlocks: true,
      interlockSides: 'x',
    };
    const parts = buildBrepParts(cfg);
    try {
      expect(parts).toHaveLength(1);
      const bb = parts[0].shape.boundingBox.bounds;
      // Z min = 0 (build plate), Z max = 22 + 4.4 = 26.4
      expect(bb[0][2]).toBeCloseTo(0, 2);
      expect(bb[1][2]).toBeCloseTo(26.4, 2);
      const meshed = parts[0].shape.mesh({ tolerance: 0.2, angularTolerance: 0.3 });
      expect(meshed.vertices.length).toBeGreaterThan(300);
      expect(meshed.triangles.length).toBeGreaterThan(300);
    } finally {
      for (const p of parts) p.shape.delete();
    }
  }, 30000);

  it('builds open-ended stacking lip rails (front cap only) + finger scoop + X-dovetail socket', async () => {
    await initOcForTests();
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'tray',
      widthMode: '1U',
      lengthMode: 'units',
      lengthUnits: 2,
      wallHeight: 20,
      endCaps: 'front',
      enableStackingLip: true,
      enableFingerScoop: true,
      scoopRadius: 8,
      enableInterlocks: true,
      interlockSides: 'x',
    };
    const parts = buildBrepParts(cfg);
    try {
      expect(parts).toHaveLength(1);
      const bb = parts[0].shape.boundingBox.bounds;
      expect(bb[0][2]).toBeCloseTo(0, 2);
      expect(bb[1][2]).toBeCloseTo(24.4, 2);
    } finally {
      for (const p of parts) p.shape.delete();
    }
  }, 30000);

  it('builds multi-lane assembly and distinct-width divider-plate cleanly', async () => {
    await initOcForTests();
    const assemblyCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      partMode: 'assembly',
      widthMode: '2U',
      lengthMode: 'units',
      lengthUnits: 2,
      laneCount: 2,
      laneMode: 'custom',
      customLaneWidthsMm: [20, 40],
      previewDividerCount: 1,
      labels: ['4.0'],
      labelReliefMode: 'embossed',
      endCaps: 'both',
    };
    const assemblyParts = buildBrepParts(assemblyCfg);
    try {
      const names = assemblyParts.map((p) => p.name);
      expect(names).toContain('UTray_Tray_2U');
      expect(names).toContain('Divider_L1_1');
      expect(names).toContain('Divider_L2_1');

      const meshParts = assemblyParts.map((p) => {
        const m = p.shape.mesh({ tolerance: 0.2, angularTolerance: 0.3 });
        return { name: p.name, role: p.role, vertices: m.vertices, triangles: m.triangles };
      });
      const threeMf = export3MFToArrayBuffer(meshParts);
      expect(threeMf.byteLength).toBeGreaterThan(500);
    } finally {
      for (const p of assemblyParts) p.shape.delete();
    }

    const plateCfg: GeneratorConfig = {
      ...assemblyCfg,
      partMode: 'divider-plate',
      labels: ['2.0', '4.0'],
      plateColumns: 2,
    };
    const plateParts = buildBrepParts(plateCfg);
    try {
      const names = plateParts.map((p) => p.name);
      expect(names).toEqual([
        'Divider_L1_2.0',
        'Divider_L1_4.0',
        'Divider_L2_2.0',
        'Divider_L2_4.0',
      ]);
    } finally {
      for (const p of plateParts) p.shape.delete();
    }
  }, 30000);

  it('welds B-Rep tray and divider meshes to 0 open edges and 0 degenerate triangles', async () => {
    await initOcForTests();

    const checkManifold = (triangles: number[]) => {
      const directed = new Map<string, number>();
      let degenerate = 0;
      for (let i = 0; i < triangles.length; i += 3) {
        const a = triangles[i];
        const b = triangles[i + 1];
        const c = triangles[i + 2];
        if (a === b || b === c || c === a) {
          degenerate++;
          continue;
        }
        for (const [u, v] of [
          [a, b],
          [b, c],
          [c, a],
        ]) {
          const k = `${u},${v}`;
          directed.set(k, (directed.get(k) ?? 0) + 1);
        }
      }
      let openEdges = 0;
      let dupDirected = 0;
      for (const [k, cnt] of directed) {
        if (cnt > 1) dupDirected++;
        const [u, v] = k.split(',');
        if (!directed.has(`${v},${u}`)) openEdges++;
      }
      return { openEdges, dupDirected, degenerate };
    };

    for (const partMode of ['tray', 'divider'] as const) {
      const cfg: GeneratorConfig = {
        ...DEFAULT_CONFIG,
        partMode,
        lengthUnits: 2,
        endCaps: 'both',
      };
      const parts = buildBrepParts(cfg);
      try {
        for (const p of parts) {
          const raw = p.shape.mesh({ tolerance: 0.05, angularTolerance: 0.1 });
          const welded = weldMeshFor3MF(raw.vertices, raw.triangles, 4);
          expect(welded.vertices.length).toBeLessThan(raw.vertices.length);
          const stats = checkManifold(welded.triangles);
          expect(stats.degenerate).toBe(0);
          expect(stats.openEdges).toBe(0);
          expect(stats.dupDirected).toBe(0);
        }
      } finally {
        for (const p of parts) p.shape.delete();
      }
    }
  }, 30000);

  it('exports consecutive 1U, 2U, and 3U STEP buffers cleanly via blobSTEP()', async () => {
    await initOcForTests();
    for (const widthMode of ['1U', '2U', '3U'] as const) {
      const cfg: GeneratorConfig = {
        ...DEFAULT_CONFIG,
        partMode: 'tray',
        widthMode,
        lengthUnits: 2,
        endCaps: 'both',
      };
      const parts = buildBrepParts(cfg);
      try {
        const compound = buildSingleCompoundForStl(parts);
        const blob = compound.blobSTEP();
        const text = await blob.text();
        expect(text).toContain('ISO-10303-21;');
        expect(text).toContain('END-ISO-10303-21;');
      } finally {
        for (const p of parts) p.shape.delete();
      }
    }
  }, 30000);
});
