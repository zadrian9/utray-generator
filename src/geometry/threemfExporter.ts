export interface ThreeMfMeshPart {
  name: string;
  role?: 'tray' | 'divider' | 'label';
  vertices: Float32Array | number[];
  triangles: Uint32Array | number[];
}

const ROLE_MATERIAL_INDEX: Record<'tray' | 'divider' | 'label', number> = {
  tray: 0,
  divider: 1,
  label: 2,
};

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

/**
 * Package files into a standard uncompressed (Store, method 0) PKZIP archive.
 * Zero external dependencies; valid across Bambu Studio, PrusaSlicer, OrcaSlicer, and Cura.
 */
export function buildStoreZip(entries: ZipEntry[]): ArrayBuffer {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const checksum = crc32(data);

    // Local file header (30 bytes + filename)
    const localHeader = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed (2.0)
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // compression method: 0 (store)
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5421, true); // mod date
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, data.length, true); // compressed size
    lv.setUint32(22, data.length, true); // uncompressed size
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // extra field length
    new Uint8Array(localHeader, 30).set(nameBytes);

    localChunks.push(new Uint8Array(localHeader), data);

    // Central directory header (46 bytes + filename)
    const centralHeader = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(centralHeader);
    cv.setUint32(0, 0x02014b50, true); // signature
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 filename flag
    cv.setUint16(10, 0, true); // compression method: 0 (store)
    cv.setUint16(12, 0, true); // mod time
    cv.setUint16(14, 0x5421, true); // mod date
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // extra len
    cv.setUint16(32, 0, true); // comment len
    cv.setUint16(34, 0, true); // disk number
    cv.setUint16(36, 0, true); // internal attrs
    cv.setUint32(38, 0, true); // external attrs
    cv.setUint32(42, offset, true); // relative offset of local header
    new Uint8Array(centralHeader, 46).set(nameBytes);

    centralChunks.push(new Uint8Array(centralHeader));
    offset += 30 + nameBytes.length + data.length;
  }

  let centralSize = 0;
  for (const c of centralChunks) {
    centralSize += c.length;
  }

  // End of central directory (22 bytes)
  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + 22;
  const out = new Uint8Array(totalSize);
  let cursor = 0;
  for (const chunk of localChunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  for (const chunk of centralChunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  out.set(new Uint8Array(eocd), cursor);
  return out.buffer;
}

export function weldMeshFor3MF(
  vertices: Float32Array | number[],
  triangles: Uint32Array | number[],
  decimals = 4,
): { vertices: number[]; triangles: number[] } {
  const factor = Math.pow(10, decimals);
  const vertCount = Math.floor(vertices.length / 3);
  const map = new Map<string, number>();
  const weldedVertices: number[] = [];
  const remap = new Uint32Array(vertCount);

  for (let i = 0; i < vertCount; i++) {
    const base = i * 3;
    const ix = Math.round(vertices[base] * factor) || 0;
    const iy = Math.round(vertices[base + 1] * factor) || 0;
    const iz = Math.round(vertices[base + 2] * factor) || 0;
    const key = `${ix},${iy},${iz}`;
    let idx = map.get(key);
    if (idx === undefined) {
      idx = weldedVertices.length / 3;
      map.set(key, idx);
      weldedVertices.push(ix / factor, iy / factor, iz / factor);
    }
    remap[i] = idx;
  }

  const weldedTriangles: number[] = [];
  for (let i = 0; i + 2 < triangles.length; i += 3) {
    const a = remap[triangles[i]];
    const b = remap[triangles[i + 1]];
    const c = remap[triangles[i + 2]];
    if (a !== b && b !== c && c !== a) {
      weldedTriangles.push(a, b, c);
    }
  }

  return { vertices: weldedVertices, triangles: weldedTriangles };
}

function build3mfModelXml(meshes: ThreeMfMeshPart[]): string {
  const weldedMeshes = meshes
    .map((m) => {
      const welded = weldMeshFor3MF(m.vertices, m.triangles, 4);
      return {
        name: m.name,
        role: m.role,
        vertices: welded.vertices,
        triangles: welded.triangles,
      };
    })
    .filter((m) => m.vertices.length >= 9 && m.triangles.length >= 3);

  if (weldedMeshes.length === 0) {
    throw new Error('Cannot export 3MF: no non-empty meshes provided.');
  }

  const parts: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
    '  <metadata name="Title">UTray Generator Export</metadata>',
    '  <metadata name="Application">UTray Generator</metadata>',
    '  <resources>',
    '    <basematerials id="1">',
    '      <base name="Tray" displaycolor="#3B82F6FF"/>',
    '      <base name="Dividers" displaycolor="#EAB308FF"/>',
    '      <base name="Labels" displaycolor="#F8FAFCFF"/>',
    '    </basematerials>',
  ];

  const buildItems: string[] = [];
  let nextObjectId = 2;

  for (const mesh of weldedMeshes) {
    const objectId = nextObjectId++;
    const matIndex = ROLE_MATERIAL_INDEX[mesh.role ?? 'tray'];
    parts.push(
      `    <object id="${objectId}" name="${escapeXml(mesh.name)}" type="model" pid="1" pindex="${matIndex}">`,
      '      <mesh>',
      '        <vertices>',
    );

    const verts = mesh.vertices;
    for (let i = 0; i < verts.length; i += 3) {
      parts.push(
        `          <vertex x="${verts[i].toFixed(4)}" y="${verts[i + 1].toFixed(4)}" z="${verts[i + 2].toFixed(4)}"/>`,
      );
    }

    parts.push('        </vertices>', '        <triangles>');

    const tris = mesh.triangles;
    for (let i = 0; i < tris.length; i += 3) {
      parts.push(
        `          <triangle v1="${tris[i]}" v2="${tris[i + 1]}" v3="${tris[i + 2]}"/>`,
      );
    }

    parts.push('        </triangles>', '      </mesh>', '    </object>');
    buildItems.push(`    <item objectid="${objectId}"/>`);
  }

  parts.push('  </resources>', '  <build>', ...buildItems, '  </build>', '</model>');
  return parts.join('\n');
}

export function export3MFToArrayBuffer(meshes: ThreeMfMeshPart[]): ArrayBuffer {
  const encoder = new TextEncoder();

  const contentTypesXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>',
    '</Types>',
  ].join('\n');

  const relsXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>',
    '</Relationships>',
  ].join('\n');

  const modelXml = build3mfModelXml(meshes);

  return buildStoreZip([
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: encoder.encode(relsXml) },
    { name: '3D/3dmodel.model', data: encoder.encode(modelXml) },
  ]);
}

export function export3MF(meshes: ThreeMfMeshPart[]): Blob {
  const buffer = export3MFToArrayBuffer(meshes);
  return new Blob([buffer], {
    type: 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml',
  });
}
