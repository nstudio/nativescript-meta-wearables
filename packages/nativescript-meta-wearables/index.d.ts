import { MetaGlassesBase, MetaWearablesMockBase } from './common';
import type { MetaGlassesOptions } from './types';

export * from './types';
export {
  DEFAULT_INPUT_SOURCES,
  MetaGlassesBase,
  MetaWearablesError,
  MetaWearablesMockBase,
  VALID_AUDIO_SAMPLE_RATES,
  VALID_CAMERA_FRAME_RATES,
  VALID_MOTION_SAMPLING_RATES,
  normalizeCameraOptions,
  normalizeInputsOptions,
  normalizeMotionOptions,
} from './common';

export declare class MetaWearablesMock extends MetaWearablesMockBase {}

export declare class MetaGlasses extends MetaGlassesBase {
  readonly mock: MetaWearablesMock;
  constructor(options?: MetaGlassesOptions);
}
