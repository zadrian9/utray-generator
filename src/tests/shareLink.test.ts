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

  it('round-trips Phase 2 multi-lane, stacking lip, finger scoop, bed, and filament fields', () => {
    const phase2: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      widthMode: '2U',
      laneCount: 3,
      laneMode: 'custom',
      customLaneWidthsMm: [20.5, 25.0, 30.2],
      laneDividerThickness: 2.2,
      enableStackingLip: true,
      enableFingerScoop: true,
      scoopRadius: 10.5,
      printerBedPreset: 'prusa-mk4',
      bedWidthMm: 250,
      bedDepthMm: 210,
      infillPercent: 25,
      materialDensity: 1.27,
    };

    const hash = encodeConfigToHash(phase2, true);
    const decoded = decodeConfigFromHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded!.modularLocked).toBe(true);
    expect(decoded!.config).toEqual(phase2);
  });

  it('decodes Phase 1 legacy hash payloads by merging Phase 2 defaults and ignores invalid customLaneWidthsMm', () => {
    const legacyPayload = btoa(
      JSON.stringify({
        v: 1,
        c: {
          widthMode: '2U',
          wallHeight: 30,
          labels: ['M4', 'M5'],
        },
        l: true,
      }),
    )
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const decoded = decodeConfigFromHash(`#cfg=${legacyPayload}`);
    expect(decoded).not.toBeNull();
    expect(decoded!.modularLocked).toBe(true);
    expect(decoded!.config.widthMode).toBe('2U');
    expect(decoded!.config.wallHeight).toBe(30);
    expect(decoded!.config.labels).toEqual(['M4', 'M5']);
    expect(decoded!.config.laneCount).toBe(DEFAULT_CONFIG.laneCount);
    expect(decoded!.config.laneMode).toBe(DEFAULT_CONFIG.laneMode);
    expect(decoded!.config.customLaneWidthsMm).toEqual([]);
    expect(decoded!.config.enableStackingLip).toBe(false);
    expect(decoded!.config.printerBedPreset).toBe('none');

    const badArrayPayload = btoa(
      JSON.stringify({
        v: 1,
        c: {
          laneCount: 2,
          customLaneWidthsMm: [20, -5, 'bad'],
        },
      }),
    )
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const decodedBad = decodeConfigFromHash(`#cfg=${badArrayPayload}`);
    expect(decodedBad).not.toBeNull();
    expect(decodedBad!.config.laneCount).toBe(2);
    expect(decodedBad!.config.customLaneWidthsMm).toEqual([]);
  });
});
