import type {
  AudioSampleRate,
  CameraFrameRate,
  CameraOptions,
  CapturedPhoto,
  ConnectOptions,
  DisplayFlexBoxNode,
  HighResPhoto,
  HighResPhotoOptions,
  InputSource,
  InputsOptions,
  InStreamPhotoOptions,
  MetaGlassesEventListener,
  MetaGlassesEventMap,
  MetaGlassesEventName,
  MetaGlassesOptions,
  MockDeviceKitConfig,
  MockGlassesModel,
  MockInputSimulation,
  MockMotionSampleInput,
  MotionOptions,
  MotionSamplingRate,
  PermissionStatus,
  RegistrationState,
  SessionState,
  WearableDevice,
  WearablePermission,
} from './types';

export const VALID_CAMERA_FRAME_RATES: readonly CameraFrameRate[] = [2, 7, 15, 24, 30];
export const VALID_MOTION_SAMPLING_RATES: readonly MotionSamplingRate[] = [5, 10, 15, 24, 30, 60];
export const VALID_AUDIO_SAMPLE_RATES: readonly AudioSampleRate[] = [16000, 44100, 48000];
export const DEFAULT_INPUT_SOURCES: readonly InputSource[] = [
  'captouch',
  'neuralBand',
  'captureButton',
  'actionButton',
  'neuralBandDrag',
];

export interface NormalizedCameraOptions {
  resolution: 'low' | 'medium' | 'high';
  frameRate: CameraFrameRate;
  codec: 'raw' | 'hevc';
  audioEnabled: boolean;
  audioSampleRate: AudioSampleRate;
  audioChannels: 1 | 2;
  includeFrameBytes: boolean;
  jpegQuality: number;
  frameEncoding: 'raw' | 'jpeg';
}

export interface NormalizedMotionOptions {
  samplingRate: MotionSamplingRate;
}

export interface NormalizedInputsOptions {
  sources: InputSource[];
  consumeBack: boolean;
}

export function normalizeCameraOptions(options?: CameraOptions): NormalizedCameraOptions {
  const resolution = options?.resolution ?? 'medium';
  const frameRate = options?.frameRate ?? 24;
  if (!VALID_CAMERA_FRAME_RATES.includes(frameRate)) {
    throw new RangeError(
      `Invalid camera frameRate "${frameRate}". Supported values: ${VALID_CAMERA_FRAME_RATES.join(', ')}.`
    );
  }

  const codec = options?.codec ?? 'raw';
  const audioEnabled = Boolean(options?.audio);
  const audioSampleRate = options?.audio?.sampleRate ?? 16000;
  if (audioEnabled && !VALID_AUDIO_SAMPLE_RATES.includes(audioSampleRate)) {
    throw new RangeError(
      `Invalid audio sampleRate "${audioSampleRate}". Supported values: ${VALID_AUDIO_SAMPLE_RATES.join(', ')}.`
    );
  }

  const rawChannels = options?.audio?.channels ?? 1;
  const audioChannels: 1 | 2 = rawChannels === 2 ? 2 : 1;
  const jpegQuality = Math.min(1, Math.max(0.05, options?.jpegQuality ?? 0.8));

  return {
    resolution,
    frameRate,
    codec,
    audioEnabled,
    audioSampleRate,
    audioChannels,
    includeFrameBytes: options?.includeFrameBytes ?? true,
    jpegQuality,
    frameEncoding: options?.frameEncoding ?? 'raw',
  };
}

export function normalizeMotionOptions(options?: MotionOptions): NormalizedMotionOptions {
  const samplingRate = options?.samplingRate ?? 10;
  if (!VALID_MOTION_SAMPLING_RATES.includes(samplingRate)) {
    throw new RangeError(
      `Invalid motion samplingRate "${samplingRate}". Supported values: ${VALID_MOTION_SAMPLING_RATES.join(', ')}.`
    );
  }
  return { samplingRate };
}

export function normalizeInputsOptions(options?: InputsOptions): NormalizedInputsOptions {
  const sources = options?.sources?.length ? [...options.sources] : [...DEFAULT_INPUT_SOURCES];
  return {
    sources,
    consumeBack: options?.consumeBack ?? true,
  };
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class MetaWearablesError extends Error {
  readonly domain: string;
  readonly code: string;

  constructor(domain: string, code: string, message: string) {
    super(message);
    this.name = 'MetaWearablesError';
    this.domain = domain;
    this.code = code;
  }
}

export abstract class MetaWearablesMockBase {
  abstract isEnabled(): boolean;
  abstract enable(config?: MockDeviceKitConfig): void;
  abstract disable(): Promise<void>;
  abstract pairGlasses(model?: MockGlassesModel): Promise<string>;
  abstract unpairDevice(deviceId: string): Promise<void>;
  abstract getPairedDeviceIds(): string[];
  abstract powerOn(deviceId: string): void;
  abstract powerOff(deviceId: string): void;
  abstract unfold(deviceId: string): void;
  abstract fold(deviceId: string): void;
  abstract don(deviceId: string): void;
  abstract doff(deviceId: string): void;
  abstract setBatteryLevel(deviceId: string, level: number | null): void;
  abstract setChargingState(deviceId: string, state: 'unknown' | 'charging' | 'notCharging'): void;
  abstract setThermalLevel(
    deviceId: string,
    level: 'unknown' | 'none' | 'light' | 'moderate' | 'severe' | 'critical' | 'emergency' | 'shutdown'
  ): void;
  abstract setPermission(permission: WearablePermission, status: PermissionStatus): void;
  abstract setPermissionRequestResult(permission: WearablePermission, result: PermissionStatus): void;
  abstract setCameraFeedFile(deviceId: string, fileUri: string): void;
  abstract setCameraFeedDeviceCamera(deviceId: string, facing: 'front' | 'back'): void;
  abstract setCapturedImageFile(deviceId: string, fileUri: string): void;
  abstract setCapturedPhotoFile(deviceId: string, fileUri: string): void;
  abstract tapCaptouch(deviceId: string): void;
  abstract tapAndHoldCaptouch(deviceId: string): void;
  abstract simulateInput(deviceId: string, input: MockInputSimulation): void;
  abstract simulateMotionFeed(deviceId: string, samples: MockMotionSampleInput[], loop?: boolean): void;
  abstract simulateSpeech(deviceId: string, text: string, isFinal?: boolean, confidence?: number): void;
  abstract simulateSpeechLocale(deviceId: string, locale: string): void;
  abstract simulateVoiceLaunch(deviceId: string): string | null;
}

export abstract class MetaGlassesBase {
  protected readonly options: Required<MetaGlassesOptions>;
  private readonly listeners = new Map<MetaGlassesEventName, Set<Function>>();
  protected _sessionState: SessionState = 'idle';
  protected _registrationState: RegistrationState = 'unavailable';

  abstract readonly mock: MetaWearablesMockBase;

  constructor(options?: MetaGlassesOptions) {
    this.options = {
      autoConfigure: options?.autoConfigure ?? true,
      autoHookUrlCallbacks: options?.autoHookUrlCallbacks ?? true,
    };
  }

  get isConnected(): boolean {
    return this._sessionState === 'started';
  }

  getSessionState(): SessionState {
    return this._sessionState;
  }

  getRegistrationState(): RegistrationState {
    return this._registrationState;
  }

  on<K extends MetaGlassesEventName>(event: K, listener: MetaGlassesEventListener<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set<Function>();
      this.listeners.set(event, set);
    }
    set.add(listener);
    return () => this.off(event, listener);
  }

  once<K extends MetaGlassesEventName>(event: K, listener: MetaGlassesEventListener<K>): () => void {
    const wrapper: MetaGlassesEventListener<K> = (payload) => {
      this.off(event, wrapper);
      listener(payload);
    };
    return this.on(event, wrapper);
  }

  off<K extends MetaGlassesEventName>(event: K, listener?: MetaGlassesEventListener<K>): void {
    if (!listener) {
      this.listeners.delete(event);
      return;
    }
    const set = this.listeners.get(event);
    if (set) {
      set.delete(listener);
      if (set.size === 0) {
        this.listeners.delete(event);
      }
    }
  }

  removeAllListeners(event?: MetaGlassesEventName): void {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }

  listenerCount(event: MetaGlassesEventName): number {
    return this.listeners.get(event)?.size ?? 0;
  }

  protected emit<K extends MetaGlassesEventName>(event: K, payload: MetaGlassesEventMap[K]): void {
    if (event === 'sessionState') {
      this._sessionState = payload as SessionState;
    } else if (event === 'registrationState') {
      this._registrationState = payload as RegistrationState;
    }

    const set = this.listeners.get(event);
    if (!set || set.size === 0) return;

    // Snapshot to allow listeners to unsubscribe during dispatch
    for (const fn of Array.from(set)) {
      try {
        (fn as MetaGlassesEventListener<K>)(payload);
      } catch (err) {
        console.error(`[MetaGlasses] Uncaught error in "${event}" listener:`, err);
      }
    }
  }

  // Lifecycle & Registration
  abstract configure(): void;
  abstract handleUrl(url: string): Promise<boolean>;
  abstract register(): Promise<void>;
  abstract unregister(): Promise<void>;
  abstract openFirmwareUpdate(): Promise<void>;
  abstract openGlassesAppUpdate(): Promise<void>;

  // Devices & Permissions
  abstract getDevices(): WearableDevice[];
  abstract getDevice(deviceId: string): WearableDevice | null;
  abstract getConnectedDevice(): WearableDevice | null;
  abstract checkPermission(permission: WearablePermission): Promise<PermissionStatus>;
  abstract requestPermission(permission: WearablePermission): Promise<PermissionStatus>;

  // Session
  abstract connect(options?: ConnectOptions): Promise<WearableDevice | null>;
  abstract pause(): void;
  abstract resume(): void;
  abstract disconnect(): Promise<void>;

  // Camera & Photo
  abstract startCamera(options?: CameraOptions): Promise<void>;
  abstract stopCamera(): Promise<void>;
  abstract capturePhoto(options?: InStreamPhotoOptions): Promise<CapturedPhoto>;
  abstract captureHighResPhoto(options?: HighResPhotoOptions): Promise<HighResPhoto>;

  // Motion
  abstract startMotion(options?: MotionOptions): Promise<void>;
  abstract stopMotion(): Promise<void>;

  // Inputs
  abstract startInputs(options?: InputsOptions): Promise<void>;
  abstract stopInputs(): Promise<void>;

  // Speech
  abstract startSpeech(): Promise<void>;
  abstract stopSpeech(): Promise<void>;

  // Voice Invocations
  abstract startVoiceInvocations(deviceId?: string): Promise<void>;
  abstract stopVoiceInvocations(): Promise<void>;
  abstract isVoiceInvocationIntent(intent?: unknown): boolean;

  // Display (Meta Ray-Ban Display)
  abstract startDisplay(): Promise<void>;
  abstract stopDisplay(): Promise<void>;
  abstract sendDisplayView(view: DisplayFlexBoxNode): Promise<void>;
  abstract clearDisplay(): Promise<void>;
  abstract playDisplayVideo(url: string): Promise<void>;
  abstract stopDisplayVideo(): Promise<void>;

  /**
   * Disconnects any active session and removes all listeners.
   */
  async dispose(): Promise<void> {
    try {
      await this.disconnect();
    } finally {
      this.removeAllListeners();
    }
  }
}
