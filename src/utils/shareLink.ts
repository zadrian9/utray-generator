import { DEFAULT_CONFIG, type GeneratorConfig } from '../types/config';

interface SharePayload {
  v: 1;
  c: Partial<GeneratorConfig>;
  l?: boolean;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeConfigToHash(
  config: GeneratorConfig,
  modularLocked = false,
): string {
  const diff: Record<string, unknown> = {};
  for (const key of Object.keys(DEFAULT_CONFIG) as Array<keyof GeneratorConfig>) {
    const val = config[key];
    const def = DEFAULT_CONFIG[key];
    if (JSON.stringify(val) !== JSON.stringify(def)) {
      diff[key] = val;
    }
  }
  const payload: SharePayload = { v: 1, c: diff as Partial<GeneratorConfig> };
  if (modularLocked) {
    payload.l = true;
  }
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return `#cfg=${toBase64Url(bytes)}`;
}

export function decodeConfigFromHash(
  rawHash: string,
): { config: GeneratorConfig; modularLocked: boolean } | null {
  if (!rawHash) return null;
  const match = rawHash.match(/(?:^|[#?&])cfg=([A-Za-z0-9_-]+)/);
  if (!match) return null;

  try {
    const bytes = fromBase64Url(match[1]);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<SharePayload>;
    if (!parsed || parsed.v !== 1 || typeof parsed.c !== 'object' || parsed.c === null) {
      return null;
    }

    const sanitized: Partial<GeneratorConfig> = {};
    for (const key of Object.keys(DEFAULT_CONFIG) as Array<keyof GeneratorConfig>) {
      if (key in parsed.c) {
        const val = (parsed.c as Record<string, unknown>)[key];
        const def = DEFAULT_CONFIG[key];
        if (Array.isArray(def)) {
          if (key === 'customLaneWidthsMm') {
            if (
              Array.isArray(val) &&
              val.every((x) => typeof x === 'number' && Number.isFinite(x) && x > 0)
            ) {
              (sanitized as Record<string, unknown>)[key] = val;
            }
          } else if (Array.isArray(val) && val.every((x) => typeof x === 'string')) {
            (sanitized as Record<string, unknown>)[key] = val;
          }
        } else if (typeof val === typeof def) {
          (sanitized as Record<string, unknown>)[key] = val;
        }
      }
    }

    return {
      config: { ...DEFAULT_CONFIG, ...sanitized },
      modularLocked: Boolean(parsed.l),
    };
  } catch {
    return null;
  }
}

export function buildShareUrl(
  config: GeneratorConfig,
  modularLocked = false,
): string {
  const hash = encodeConfigToHash(config, modularLocked);
  return `${window.location.origin}${window.location.pathname}${hash}`;
}
