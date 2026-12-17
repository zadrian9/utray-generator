import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const ocPkgDir = path.join(rootDir, 'node_modules', 'replicad-opencascadejs');
const publicDir = path.join(rootDir, 'public');

if (!fs.existsSync(ocPkgDir)) {
  console.log('[copy-wasm] replicad-opencascadejs not installed yet, skipping.');
  process.exit(0);
}

function findWasmFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findWasmFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.wasm')) {
      results.push(full);
    }
  }
  return results;
}

const wasmFiles = findWasmFiles(ocPkgDir);
if (wasmFiles.length === 0) {
  console.warn('[copy-wasm] Warning: No .wasm files found in replicad-opencascadejs.');
  process.exit(0);
}

fs.mkdirSync(publicDir, { recursive: true });
for (const src of wasmFiles) {
  const dest = path.join(publicDir, path.basename(src));
  fs.copyFileSync(src, dest);
  console.log(`[copy-wasm] Copied ${path.basename(src)} -> public/${path.basename(src)}`);
}
