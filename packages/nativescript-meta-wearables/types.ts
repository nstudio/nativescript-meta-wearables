import type { ImageSource } from '@nativescript/core';

// ---------------------------------------------------------------------------
// Core & Device Types
// ---------------------------------------------------------------------------

export type RegistrationState = 'unavailable' | 'available' | 'registering' | 'registered';

export type WearablePermission = 'camera' | 'microphone';

export type PermissionStatus = 'granted' | 'denied';

export type DeviceType =
  | 'unknown'
  | 'rayBanMeta'
  | 'oakleyMetaHSTN'
  | 'oakleyMetaVanguard'
  | 'metaRayBanDisplay'
  | 'rayBanMetaOptics'
  | 'metaGlasses';

export type LinkState = 'disconnected' | 'connecting' | 'connected';

export type DeviceCompatibility = 'undefined' | 'compatible' | 'deviceUpdateRequired' | 'sdkUpdateRequired';

export type ChargingState = 'unknown' | 'charging' | 'notCharging';

export type DonState = 'unknown' | 'doffed' | 'donned';

export type HingeState = 'unknown' | 'closed' | 'open';

export type ThermalLevel =
  | 'unknown'
  | 'none'
  | 'light'
  | 'moderate'
  | 'severe'
  | 'critical'
  | 'emergency'
  | 'shutdown';

export interface WearableDevice {
  id: string;
  name: string;
  deviceType: DeviceType;
  linkState: LinkState;
  compatibility: DeviceCompatibility;
  supportsDisplay: boolean;
  batteryLevel?: number | null;
  chargingState?: ChargingState;
  donState?: DonState;
  hingeState?: HingeState;
  thermalLevel?: ThermalLevel;
}

export type SessionState = 'idle' | 'starting' | 'started' | 'paused' | 'stopping' | 'stopped';

export interface MetaGlassesOptions {
  /**
   * Automatically initialize the native Wearables SDK when needed.
   * @default true
   */
  autoConfigure?: boolean;
  /**
   * On iOS, automatically forward incoming Meta AI deep-link URLs to Wearables.shared.handleUrl.
   * @default true
   */
  autoHookUrlCallbacks?: boolean;
}

export interface ConnectOptions {
  /**
   * Connect to a specific paired device identifier. If omitted, automatically selects an eligible device.
   */
  deviceId?: string;
  /**
   * Only select devices that support the Display capability (Meta Ray-Ban Display).
   * @default false
   */
  requireDisplay?: boolean;
  /**
   * Maximum time in milliseconds to wait for the session to reach `started`.
   * @default 30000
   */
  timeoutMs?: number;
}

// ---------------------------------------------------------------------------
// Camera, Audio & Photo Capture Types
// ---------------------------------------------------------------------------

export type CameraResolution = 'low' | 'medium' | 'high';

export type CameraFrameRate = 2 | 7 | 15 | 24 | 30;

export type VideoCodec = 'raw' | 'hevc';

export type AudioSampleRate = 16000 | 44100 | 48000;

export type CameraState = 'starting' | 'started' | 'stopping' | 'stopped';

export type StreamState = 'stopped' | 'waitingForDevice' | 'starting' | 'started' | 'streaming' | 'paused' | 'stopping' | 'closed';

export interface AudioStreamOptions {
  /**
   * PCM sample rate in Hz.
   * @default 16000
   */
  sampleRate?: AudioSampleRate;
  /**
   * Number of audio channels (1 = mono, 2 = stereo).
   * @default 1
   */
  channels?: 1 | 2;
}

export interface CameraOptions {
  /**
   * Video stream resolution:
   * - `low`: 360x640
   * - `medium`: 504x896
   * - `high`: 720x1280
   * @default 'medium'
   */
  resolution?: CameraResolution;
  /**
   * Target frames per second. Valid values: 2, 7, 15, 24, 30.
   * @default 24
   */
  frameRate?: CameraFrameRate;
  /**
   * Video codec:
   * - `raw`: Decoded pixel frames (pauses when app backgrounds on iOS)
   * - `hevc`: Compressed H.265/HEVC buffers (continues in background on iOS)
   * @default 'raw'
   */
  codec?: VideoCodec;
  /**
   * Optional synchronized PCM audio streaming configuration (experimental; requires microphone permission).
   */
  audio?: AudioStreamOptions;
  /**
   * Whether to copy raw frame bytes into `frame.data` (`Uint8Array`) for each `cameraFrame` event.
   * Set to `false` if you only need `nativeFrame` or `toImageSource()` to avoid per-frame copies.
   * @default true
   */
  includeFrameBytes?: boolean;
  /**
   * JPEG quality (0.0 - 1.0) when encoding raw frames on iOS/Android if `frameEncoding` is `'jpeg'`.
   * @default 0.8
   */
  jpegQuality?: number;
  /**
   * Pixel encoding delivered in `frame.data` when `codec === 'raw'`:
   * - `'raw'`: Native decoded pixel bytes (BGRA on iOS, I420/YUV420 on Android)
   * - `'jpeg'`: JPEG-compressed bytes suitable for immediate AI/VLM APIs or image display
   * @default 'raw'
   */
  frameEncoding?: 'raw' | 'jpeg';
}

export type CameraFrameFormat = 'bgra' | 'rgba' | 'yuv420' | 'hevc' | 'jpeg' | 'unknown';

export interface CameraFrameEvent {
  width: number;
  height: number;
  timestampMs: number;
  format: CameraFrameFormat;
  isCompressed: boolean;
  isCodecConfig: boolean;
  /**
   * Frame bytes as a Uint8Array (populated when `includeFrameBytes` is true).
   * Ready for WebGPU textures, ONNX/TFLite inference, or VLM vision APIs.
   */
  data?: Uint8Array;
  /**
   * Underlying native frame object (iOS: `UIImage` or `NSData`; Android: `ByteArray` or `android.graphics.Bitmap`).
   */
  nativeFrame?: any;
  /**
   * Lazily converts this frame to a NativeScript `ImageSource` for rendering in an `<Image>` view.
   */
  toImageSource: () => ImageSource | null;
}

export interface AudioFrameEvent {
  data: Uint8Array;
  sampleRate: number;
  channels: number;
  presentationTimeUs: number;
}

export type PhotoFormat = 'jpeg' | 'heic';

export interface InStreamPhotoOptions {
  /**
   * Output image format for in-stream photo capture.
   * @default 'jpeg'
   */
  format?: PhotoFormat;
}

export interface CapturedPhoto {
  data: Uint8Array;
  format: PhotoFormat;
  toImageSource: () => ImageSource | null;
}

export type HighResPhotoResolution = 'small' | 'medium' | 'large' | 'full';
export type HighResPhotoQuality = 'low' | 'medium' | 'high';

export interface HighResPhotoOptions {
  /**
   * @default 'medium'
   */
  resolution?: HighResPhotoResolution;
  /**
   * @default 'medium'
   */
  quality?: HighResPhotoQuality;
}

export interface HighResPhoto {
  data: Uint8Array;
  metadata?: Uint8Array;
  timestampMs: number;
  toImageSource: () => ImageSource | null;
}

export interface PhotoTransferProgress {
  bytesReceived: number;
  totalBytes: number;
  fraction: number;
}

// ---------------------------------------------------------------------------
// Motion Types (Experimental)
// ---------------------------------------------------------------------------

export type MotionSamplingRate = 5 | 10 | 15 | 24 | 30 | 60;

export type MotionState = 'stopped' | 'starting' | 'started' | 'paused' | 'stopping';

export type MotionSource = 'glasses' | 'neuralBand' | 'unknown';

export interface MotionOptions {
  /**
   * Target IMU sampling rate in Hz. Valid values: 5, 10, 15, 24, 30, 60.
   * @default 10
   */
  samplingRate?: MotionSamplingRate;
}

export interface MotionVector3 {
  x: number;
  y: number;
  z: number;
}

export interface MotionQuaternion {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface MotionEvent {
  timestampNs: number;
  source: MotionSource;
  /** Acceleration in m/s² */
  accelerometer?: MotionVector3;
  /** Angular velocity in rad/s */
  gyroscope?: MotionVector3;
  /** Magnetic field in µT */
  magnetometer?: MotionVector3;
  /** Unit orientation quaternion */
  orientation?: MotionQuaternion;
}

// ---------------------------------------------------------------------------
// Inputs Types (Experimental)
// ---------------------------------------------------------------------------

export type InputSource = 'captouch' | 'neuralBand' | 'captureButton' | 'actionButton' | 'neuralBandDrag' | 'unknown';

export type NavDirection = 'up' | 'down' | 'left' | 'right';

export type InputButtonType = 'action';

export type CapturePressType = 'shortPress' | 'hold' | 'doublePress';

export type DragAction = 'down' | 'move' | 'up';

export type InputsState = 'inactive' | 'activating' | 'active' | 'deactivating';

export interface InputsOptions {
  /**
   * Input sources to subscribe to. Defaults to all known sources.
   */
  sources?: InputSource[];
  /**
   * Whether the app consumes Back gestures (true) or lets the glasses OS handle them (false).
   * @default true
   */
  consumeBack?: boolean;
}

export type InputEvent =
  | { type: 'nav'; direction: NavDirection; source: InputSource; timestampMs: number }
  | { type: 'select'; source: InputSource; timestampMs: number }
  | { type: 'back'; source: InputSource; timestampMs: number }
  | { type: 'button'; button: InputButtonType; source: InputSource; timestampMs: number }
  | { type: 'capture'; pressType: CapturePressType; source: InputSource; timestampMs: number }
  | {
      type: 'drag';
      action: DragAction;
      x: number;
      y: number;
      dx: number;
      dy: number;
      source: InputSource;
      timestampMs: number;
    };

// ---------------------------------------------------------------------------
// Speech Types (Experimental)
// ---------------------------------------------------------------------------

export type SpeechState = 'starting' | 'started' | 'stopping' | 'stopped';

export interface SpeechEvent {
  text: string;
  isFinal: boolean;
  /**
   * Recognition confidence in [0.0, 1.0], or -1 when unavailable.
   */
  confidence: number;
}

// ---------------------------------------------------------------------------
// Voice Invocations Types (Experimental)
// ---------------------------------------------------------------------------

export interface VoiceInvocationEvent {
  id: string;
  type: 'launchApp';
  deviceId?: string;
  /**
   * Acknowledge the invocation as handled successfully. Must be called once per invocation.
   */
  respondSuccess: (actionOutput?: string) => Promise<boolean>;
  /**
   * Acknowledge the invocation as failed. Must be called once per invocation.
   */
  respondFailure: (actionOutput?: string) => Promise<boolean>;
}

// ---------------------------------------------------------------------------
// Display Types (Meta Ray-Ban Display)
// ---------------------------------------------------------------------------

export type DisplayState = 'starting' | 'started' | 'stopping' | 'stopped';

export type DisplayDirection = 'row' | 'column';
export type DisplayAlignment = 'start' | 'center' | 'end' | 'stretch' | 'spaceBetween' | 'spaceAround' | 'spaceEvenly';
export type DisplayTextStyle = 'heading' | 'body' | 'meta';
export type DisplayTextColor = 'primary' | 'secondary';
export type DisplayButtonStyle = 'primary' | 'secondary' | 'outline';
export type DisplayBackground = 'none' | 'card';

export interface DisplayTextNode {
  type: 'text';
  text: string;
  style?: DisplayTextStyle;
  color?: DisplayTextColor;
  maxLines?: number;
}

export interface DisplayButtonNode {
  type: 'button';
  id: string;
  label: string;
  style?: DisplayButtonStyle;
  iconName?: string;
}

export interface DisplayImageNode {
  type: 'image';
  uri: string;
  size?: 'small' | 'medium' | 'large' | 'full';
}

export interface DisplayIconNode {
  type: 'icon';
  name: string;
}

export interface DisplayFlexBoxNode {
  type: 'flexBox';
  id?: string;
  direction?: DisplayDirection;
  gap?: number;
  padding?: number;
  background?: DisplayBackground;
  alignItems?: DisplayAlignment;
  justifyContent?: DisplayAlignment;
  children: DisplayNode[];
}

export type DisplayNode =
  | DisplayFlexBoxNode
  | DisplayTextNode
  | DisplayButtonNode
  | DisplayImageNode
  | DisplayIconNode;

export interface DisplayActionEvent {
  id: string;
}

export interface DisplayVideoEvent {
  type: 'unknown' | 'started' | 'ended' | 'stopped' | 'error';
  errorType?: 'unknown' | 'urlInvalid' | 'alreadyPlaying' | 'playbackFailed';
}

// ---------------------------------------------------------------------------
// Errors & Events Map
// ---------------------------------------------------------------------------

export type WearablesErrorDomain =
  | 'core'
  | 'registration'
  | 'permission'
  | 'session'
  | 'camera'
  | 'stream'
  | 'photo'
  | 'motion'
  | 'inputs'
  | 'speech'
  | 'voiceInvocation'
  | 'display'
  | 'mock';

export interface WearablesErrorEvent {
  domain: WearablesErrorDomain;
  code: string;
  message: string;
}

export interface MetaGlassesEventMap {
  registrationState: RegistrationState;
  devicesChanged: WearableDevice[];
  deviceState: WearableDevice;
  sessionState: SessionState;
  cameraState: CameraState;
  streamState: StreamState;
  cameraFrame: CameraFrameEvent;
  audioFrame: AudioFrameEvent;
  photoProgress: PhotoTransferProgress;
  motion: MotionEvent;
  motionState: MotionState;
  input: InputEvent;
  inputsState: InputsState;
  speech: SpeechEvent;
  speechState: SpeechState;
  speechLocale: string;
  voiceInvocation: VoiceInvocationEvent;
  displayState: DisplayState;
  displayAction: DisplayActionEvent;
  displayVideoEvent: DisplayVideoEvent;
  error: WearablesErrorEvent;
}

export type MetaGlassesEventName = keyof MetaGlassesEventMap;

export type MetaGlassesEventListener<K extends MetaGlassesEventName> = (event: MetaGlassesEventMap[K]) => void;

// ---------------------------------------------------------------------------
// MockDeviceKit Types
// ---------------------------------------------------------------------------

export type MockGlassesModel =
  | 'rayBanMeta'
  | 'oakleyMetaHSTN'
  | 'oakleyMetaVanguard'
  | 'rayBanMetaOptics'
  | 'metaGlasses'
  | 'metaRayBanDisplay';

export interface MockDeviceKitConfig {
  /**
   * @default true
   */
  initiallyRegistered?: boolean;
  /**
   * @default true
   */
  initialPermissionsGranted?: boolean;
}

export interface MockMotionSampleInput {
  timestampNs?: number;
  accelerometer?: MotionVector3;
  gyroscope?: MotionVector3;
  magnetometer?: MotionVector3;
  orientation?: MotionQuaternion;
  source?: MotionSource;
}

export interface MockInputSimulation {
  type: 'nav' | 'select' | 'back' | 'button' | 'capture' | 'drag';
  direction?: NavDirection;
  pressType?: CapturePressType;
  action?: DragAction;
  x?: number;
  y?: number;
  dx?: number;
  dy?: number;
  source?: InputSource;
}
