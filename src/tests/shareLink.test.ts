import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type GeneratorConfig } from '../types/config';
import { decodeConfigFromHash, encodeConfigToHash } from '../utils/shareLink';

describe('shareLink', () => {
  it('defaults endCaps to none in DEFAULT_CONFIG', () => {
    expect(DEFAULT_CONFIG.endCaps).toBe('none');
  });

  it('round-trips a customized config and modularLocked flag via hash', () => {
    const custom: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      widthMode: '1.5U',
      lengthUnits: 6,
      wallHeight: 28,
      baseMode: 'flat-bottom',
      floorThickness: 3.2,
      bottomRounding: 2.0,
      endCaps: 'front',
      labels: ['M3', 'M4', 'M5', 'M6'],
    };

    const hash = encodeConfigToHash(custom, true);
    expect(hash.startsWith('#cfg=')).toBe(true);

    const decoded = decodeConfigFromHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded!.modularLocked).toBe(true);
    expect(decoded!.config).toEqual(custom);
  });

  it('returns null safely on missing or malformed hashes', () => {
    expect(decodeConfigFromHash('')).toBeNull();
    expect(decodeConfigFromHash('#other=123')).toBeNull();
    expect(decodeConfigFromHash('#cfg=!!!not_base64!!!')).toBeNull();
  });
});
