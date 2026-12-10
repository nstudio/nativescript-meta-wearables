import { Application, ImageSource } from '@nativescript/core';
import {
  MetaGlassesBase,
  MetaWearablesError,
  MetaWearablesMockBase,
  normalizeCameraOptions,
  normalizeInputsOptions,
  normalizeMotionOptions,
  safeJsonParse,
} from './common';
import type {
  CameraFrameEvent,
  CameraFrameFormat,
  CameraOptions,
  CapturedPhoto,
  ConnectOptions,
  DisplayFlexBoxNode,
  HighResPhoto,
  HighResPhotoOptions,
  InputsOptions,
  InStreamPhotoOptions,
  MetaGlassesOptions,
  MockDeviceKitConfig,
  MockGlassesModel,
  MockInputSimulation,
  MockMotionSampleInput,
  MotionOptions,
  PermissionStatus,
  PhotoFormat,
  RegistrationState,
  WearableDevice,
  WearablePermission,
} from './types';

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

declare class NSCMetaWearables extends NSObject {
  static alloc(): NSCMetaWearables;
  init(): this;

  onEvent: (eventName: string, jsonPayload: string) => void;
  onCameraFrame: (
    width: number,
    height: number,
    timestampMs: number,
    format: string,
    isCompressed: boolean,
    isCodecConfig: boolean,
    data: NSData | null,
    uiImage: UIImage | null
  ) => void;
  onAudioFrame: (data: NSData, sampleRate: number, channels: number, presentationTimeUs: number) => void;

  configureAndReturnError(): boolean;
  handleUrlCompletion(urlString: string, completion: (handled: boolean, error: string | null) => void): void;
  getRegistrationState(): string;
  startRegistration(completion: (error: string | null) => void): void;
  startUnregistration(completion: (error: string | null) => void): void;
  openFirmwareUpdate(completion: (error: string | null) => void): void;
  openDATGlassesAppUpdate(completion: (error: string | null) => void): void;

  getDevicesJson(): string;
  getDeviceJson(deviceId: string): string | null;
  getConnectedDeviceJson(): string | null;

  checkPermissionCompletion(
    permissionName: string,
    completion: (status: string | null, error: string | null) => void
  ): void;
  requestPermissionCompletion(
    permissionName: string,
    completion: (status: string | null, error: string | null) => void
  ): void;

  connectWithDeviceIdRequireDisplayTimeoutMsCompletion(
    deviceId: string | null,
    requireDisplay: boolean,
    timeoutMs: number,
    completion: (deviceJson: string | null, error: string | null) => void
  ): void;
  pauseSession(): void;
  resumeSession(): void;
  disconnect(): void;

  startCameraWithResolutionFrameRateCodecAudioEnabledAudioSampleRateAudioChannelsIncludeFrameBytesJpegQualityFrameEncodingError(
    resolution: string,
    frameRate: number,
    codec: string,
    audioEnabled: boolean,
    audioSampleRate: number,
    audioChannels: number,
    includeFrameBytes: boolean,
    jpegQuality: number,
    frameEncoding: string
  ): boolean;
  stopCamera(): void;
  capturePhotoWithFormatCompletion(
    format: string,
    completion: (data: NSData | null, format: string | null, error: string | null) => void
  ): void;
  captureHighResPhotoWithResolutionQualityCompletion(
    resolution: string,
    quality: string,
    completion: (data: NSData | null, metadata: NSData | null, timestampMs: number, error: string | null) => void
  ): void;

  startMotionWithSamplingRateError(samplingRate: number): boolean;
  stopMotion(): void;

  startInputsWithSourcesConsumeBackError(sources: NSArray<string> | string[], consumeBack: boolean): boolean;
  stopInputs(): void;

  startSpeechAndReturnError(): boolean;
  stopSpeech(): void;

  startVoiceInvocationsWithDeviceIdCompletion(deviceId: string | null, completion: (error: string | null) => void): void;
  stopVoiceInvocations(): void;
  respondToVoiceInvocationWithInvocationIdSuccessActionOutputCompletion(
    invocationId: string,
    success: boolean,
    actionOutput: string | null,
    completion: (delivered: boolean) => void
  ): void;

  startDisplayAndReturnError(): boolean;
  stopDisplay(): void;
  sendDisplayViewJsonCompletion(jsonString: string, completion: (error: string | null) => void): void;
  clearDisplay(completion: (error: string | null) => void): void;
  playDisplayVideoCompletion(urlString: string, completion: (error: string | null) => void): void;
  stopDisplayVideo(completion: () => void): void;

  mockIsEnabled(): boolean;
  mockEnableWithInitiallyRegisteredInitialPermissionsGranted(
    initiallyRegistered: boolean,
    initialPermissionsGranted: boolean
  ): void;
  mockDisable(completion: () => void): void;
  mockPairGlassesWithModelCompletion(
    model: string,
    completion: (deviceId: string | null, error: string | null) => void
  ): void;
  mockUnpairDeviceCompletion(deviceId: string, completion: () => void): void;
  mockGetPairedDeviceIds(): NSArray<string>;
  mockPowerOn(deviceId: string): void;
  mockPowerOff(deviceId: string): void;
  mockUnfold(deviceId: string): void;
  mockFold(deviceId: string): void;
  mockDon(deviceId: string): void;
  mockDoff(deviceId: string): void;
  mockSetBatteryLevelLevel(deviceId: string, level: number | null): void;
  mockSetChargingStateState(deviceId: string, state: string): void;
  mockSetThermalLevelLevel(deviceId: string, level: string): void;
  mockSetPermissionStatus(permissionName: string, status: string): void;
  mockSetPermissionRequestResultResult(permissionName: string, result: string): void;
  mockSetCameraFeedFileFileUri(deviceId: string, fileUri: string): void;
  mockSetCameraFeedDeviceCameraFacing(deviceId: string, facing: string): void;
  mockSetCapturedImageFileFileUri(deviceId: string, fileUri: string): void;
  mockSetCapturedPhotoFileFileUri(deviceId: string, fileUri: string): void;
  mockTapCaptouch(deviceId: string): void;
  mockTapAndHoldCaptouch(deviceId: string): void;
  mockSimulateInputJsonJsonString(deviceId: string, jsonString: string): void;
  mockSimulateMotionFeedJsonJsonString(deviceId: string, jsonString: string): void;
  mockSimulateSpeechTextIsFinalConfidence(
    deviceId: string,
    text: string,
    isFinal: boolean,
    confidence: number
  ): void;
  mockSimulateSpeechLocaleLocale(deviceId: string, locale: string): void;
  mockSimulateVoiceLaunch(deviceId: string): string | null;
}

function nsDataToUint8Array(data: NSData | null | undefined): Uint8Array | undefined {
  if (!data || data.length === 0) return undefined;
  const buf = interop.bufferFromData(data);
  return new Uint8Array(buf.slice(0));
}

function nsDataToImageSource(data: NSData | null | undefined, uiImage?: UIImage | null): ImageSource | null {
  if (uiImage) {
    return new ImageSource(uiImage);
  }
  if (!data || data.length === 0) return null;
  const img = UIImage.imageWithData(data);
  return img ? new ImageSource(img) : null;
}

export class MetaWearablesMock extends MetaWearablesMockBase {
  constructor(private readonly native: NSCMetaWearables, private readonly ensureConfigured: () => void) {
    super();
  }

  isEnabled(): boolean {
    return this.native.mockIsEnabled();
  }

  enable(config?: MockDeviceKitConfig): void {
    this.ensureConfigured();
    this.native.mockEnableWithInitiallyRegisteredInitialPermissionsGranted(
      config?.initiallyRegistered ?? true,
      config?.initialPermissionsGranted ?? true
    );
  }

  disable(): Promise<void> {
    return new Promise((resolve) => {
      this.native.mockDisable(() => resolve());
    });
  }

  pairGlasses(model: MockGlassesModel = 'rayBanMeta'): Promise<string> {
    return new Promise((resolve, reject) => {
      this.native.mockPairGlassesWithModelCompletion(model, (deviceId, error) => {
        if (error || !deviceId) {
          reject(new MetaWearablesError('mock', 'pairFailed', error || 'Failed to pair mock glasses.'));
        } else {
          resolve(deviceId);
        }
      });
    });
  }

  unpairDevice(deviceId: string): Promise<void> {
    return new Promise((resolve) => {
      this.native.mockUnpairDeviceCompletion(deviceId, () => resolve());
    });
  }

  getPairedDeviceIds(): string[] {
    const arr = this.native.mockGetPairedDeviceIds();
    const out: string[] = [];
    if (arr) {
      for (let i = 0; i < arr.count; i++) {
        out.push(arr.objectAtIndex(i));
      }
    }
    return out;
  }

  powerOn(deviceId: string): void {
    this.native.mockPowerOn(deviceId);
  }

  powerOff(deviceId: string): void {
    this.native.mockPowerOff(deviceId);
  }

  unfold(deviceId: string): void {
    this.native.mockUnfold(deviceId);
  }

  fold(deviceId: string): void {
    this.native.mockFold(deviceId);
  }

  don(deviceId: string): void {
    this.native.mockDon(deviceId);
  }

  doff(deviceId: string): void {
    this.native.mockDoff(deviceId);
  }

  setBatteryLevel(deviceId: string, level: number | null): void {
    this.native.mockSetBatteryLevelLevel(deviceId, level);
  }

  setChargingState(deviceId: string, state: 'unknown' | 'charging' | 'notCharging'): void {
    this.native.mockSetChargingStateState(deviceId, state);
  }

  setThermalLevel(
    deviceId: string,
    level: 'unknown' | 'none' | 'light' | 'moderate' | 'severe' | 'critical' | 'emergency' | 'shutdown'
  ): void {
    this.native.mockSetThermalLevelLevel(deviceId, level);
  }

  setPermission(permission: WearablePermission, status: PermissionStatus): void {
    this.native.mockSetPermissionStatus(permission, status);
  }

  setPermissionRequestResult(permission: WearablePermission, result: PermissionStatus): void {
    this.native.mockSetPermissionRequestResultResult(permission, result);
  }

  setCameraFeedFile(deviceId: string, fileUri: string): void {
    this.native.mockSetCameraFeedFileFileUri(deviceId, fileUri);
  }

  setCameraFeedDeviceCamera(deviceId: string, facing: 'front' | 'back'): void {
    this.native.mockSetCameraFeedDeviceCameraFacing(deviceId, facing);
  }

  setCapturedImageFile(deviceId: string, fileUri: string): void {
    this.native.mockSetCapturedImageFileFileUri(deviceId, fileUri);
  }

  setCapturedPhotoFile(deviceId: string, fileUri: string): void {
    this.native.mockSetCapturedPhotoFileFileUri(deviceId, fileUri);
  }

  tapCaptouch(deviceId: string): void {
    this.native.mockTapCaptouch(deviceId);
  }

  tapAndHoldCaptouch(deviceId: string): void {
    this.native.mockTapAndHoldCaptouch(deviceId);
  }

  simulateInput(deviceId: string, input: MockInputSimulation): void {
    this.native.mockSimulateInputJsonJsonString(deviceId, JSON.stringify(input));
  }

  simulateMotionFeed(deviceId: string, samples: MockMotionSampleInput[]): void {
    this.native.mockSimulateMotionFeedJsonJsonString(deviceId, JSON.stringify(samples));
  }

  simulateSpeech(deviceId: string, text: string, isFinal = true, confidence = 0.95): void {
    this.native.mockSimulateSpeechTextIsFinalConfidence(deviceId, text, isFinal, confidence);
  }

  simulateSpeechLocale(deviceId: string, locale: string): void {
    this.native.mockSimulateSpeechLocaleLocale(deviceId, locale);
  }

  simulateVoiceLaunch(deviceId: string): string | null {
    return this.native.mockSimulateVoiceLaunch(deviceId);
  }
}

export class MetaGlasses extends MetaGlassesBase {
  private readonly native: NSCMetaWearables;
  private configured = false;
  readonly mock: MetaWearablesMock;

  constructor(options?: MetaGlassesOptions) {
    super(options);
    this.native = NSCMetaWearables.alloc().init();
    this.mock = new MetaWearablesMock(this.native, () => this.ensureConfigured());
    this.bindNativeCallbacks();

    if (this.options.autoHookUrlCallbacks) {
      this.hookOpenUrlEvent();
    }
  }

  private bindNativeCallbacks(): void {
    this.native.onEvent = (eventName: string, jsonPayload: string) => {
      this.handleNativeEvent(eventName, jsonPayload);
    };

    this.native.onCameraFrame = (
      width: number,
      height: number,
      timestampMs: number,
      format: string,
      isCompressed: boolean,
      isCodecConfig: boolean,
      data: NSData | null,
      uiImage: UIImage | null
    ) => {
      const frame: CameraFrameEvent = {
        width,
        height,
        timestampMs,
        format: (format as CameraFrameFormat) || 'unknown',
        isCompressed,
        isCodecConfig,
        data: nsDataToUint8Array(data),
        nativeFrame: uiImage || data || undefined,
        toImageSource: () => nsDataToImageSource(data, uiImage),
      };
      this.emit('cameraFrame', frame);
    };

    this.native.onAudioFrame = (data: NSData, sampleRate: number, channels: number, presentationTimeUs: number) => {
      this.emit('audioFrame', {
        data: nsDataToUint8Array(data) ?? new Uint8Array(0),
        sampleRate,
        channels,
        presentationTimeUs,
      });
    };
  }

  private hookOpenUrlEvent(): void {
    // Allow apps using NativeScript's openUrl event or custom delegates to forward Meta AI callbacks automatically
    Application.on('openUrl' as any, (args: any) => {
      const url: string | undefined = typeof args?.url === 'string' ? args.url : args?.object?.absoluteString;
      if (url && url.includes('metaWearablesAction=')) {
        this.handleUrl(url).catch((err) => {
          this.emit('error', {
            domain: 'registration',
            code: 'handleUrlError',
            message: err instanceof Error ? err.message : String(err),
          });
        });
      }
    });
  }

  private handleNativeEvent(eventName: string, jsonPayload: string): void {
    const parsed = safeJsonParse<any>(jsonPayload, {});
    switch (eventName) {
      case 'registrationState':
        this.emit('registrationState', parsed.state as RegistrationState);
        break;
      case 'devicesChanged':
        this.emit('devicesChanged', Array.isArray(parsed) ? parsed : []);
        break;
      case 'deviceState':
        this.emit('deviceState', parsed as WearableDevice);
        break;
      case 'sessionState':
        this.emit('sessionState', parsed.state);
        break;
      case 'cameraState':
        this.emit('cameraState', parsed.state);
        break;
      case 'streamState':
        this.emit('streamState', parsed.state);
        break;
      case 'photoProgress':
        this.emit('photoProgress', parsed);
        break;
      case 'motion':
        this.emit('motion', parsed);
        break;
      case 'motionState':
        this.emit('motionState', parsed.state);
        break;
      case 'input':
        this.emit('input', parsed);
        break;
      case 'inputsState':
        this.emit('inputsState', parsed.state);
        break;
      case 'speech':
        this.emit('speech', parsed);
        break;
      case 'speechState':
        this.emit('speechState', parsed.state);
        break;
      case 'speechLocale':
        this.emit('speechLocale', parsed.locale);
        break;
      case 'voiceInvocation':
        this.emit('voiceInvocation', {
          id: parsed.id,
          type: 'launchApp',
          deviceId: parsed.deviceId,
          respondSuccess: (actionOutput?: string) =>
            new Promise<boolean>((resolve) => {
              this.native.respondToVoiceInvocationWithInvocationIdSuccessActionOutputCompletion(
                parsed.id,
                true,
                actionOutput ?? null,
                (ok) => resolve(ok)
              );
            }),
          respondFailure: (actionOutput?: string) =>
            new Promise<boolean>((resolve) => {
              this.native.respondToVoiceInvocationWithInvocationIdSuccessActionOutputCompletion(
                parsed.id,
                false,
                actionOutput ?? null,
                (ok) => resolve(ok)
              );
            }),
        });
        break;
      case 'displayState':
        this.emit('displayState', parsed.state);
        break;
      case 'displayAction':
        this.emit('displayAction', parsed);
        break;
      case 'displayVideoEvent':
        this.emit('displayVideoEvent', parsed);
        break;
      case 'error':
        this.emit('error', parsed);
        break;
    }
  }

  private ensureConfigured(): void {
    if (!this.configured && this.options.autoConfigure) {
      this.configure();
    }
  }

  configure(): void {
    if (this.configured) return;
    this.native.configureAndReturnError();
    this.configured = true;
    this._registrationState = this.native.getRegistrationState() as RegistrationState;
  }

  handleUrl(url: string): Promise<boolean> {
    this.ensureConfigured();
    return new Promise((resolve, reject) => {
      this.native.handleUrlCompletion(url, (handled, error) => {
        if (error) {
          reject(new MetaWearablesError('registration', 'handleUrlFailed', error));
        } else {
          resolve(handled);
        }
      });
    });
  }

  override getRegistrationState(): RegistrationState {
    if (this.configured) {
      this._registrationState = this.native.getRegistrationState() as RegistrationState;
    }
    return this._registrationState;
  }

  register(): Promise<void> {
    this.ensureConfigured();
    return new Promise((resolve, reject) => {
      this.native.startRegistration((error) => {
        if (error) {
          reject(new MetaWearablesError('registration', 'registerFailed', error));
        } else {
          resolve();
        }
      });
    });
  }

  unregister(): Promise<void> {
    this.ensureConfigured();
    return new Promise((resolve, reject) => {
      this.native.startUnregistration((error) => {
        if (error) {
          reject(new MetaWearablesError('registration', 'unregisterFailed', error));
        } else {
          resolve();
        }
      });
    });
  }

  openFirmwareUpdate(): Promise<void> {
    this.ensureConfigured();
    return new Promise((resolve, reject) => {
      this.native.openFirmwareUpdate((error) => {
        if (error) {
          reject(new MetaWearablesError('core', 'navigationFailed', error));
        } else {
          resolve();
        }
      });
    });
  }

  openGlassesAppUpdate(): Promise<void> {
    this.ensureConfigured();
    return new Promise((resolve, reject) => {
      this.native.openDATGlassesAppUpdate((error) => {
        if (error) {
          reject(new MetaWearablesError('core', 'navigationFailed', error));
        } else {
          resolve();
        }
      });
    });
  }

  getDevices(): WearableDevice[] {
    this.ensureConfigured();
    return safeJsonParse<WearableDevice[]>(this.native.getDevicesJson(), []);
  }

  getDevice(deviceId: string): WearableDevice | null {
    this.ensureConfigured();
    const json = this.native.getDeviceJson(deviceId);
    return json ? safeJsonParse<WearableDevice | null>(json, null) : null;
  }

  getConnectedDevice(): WearableDevice | null {
    const json = this.native.getConnectedDeviceJson();
    return json ? safeJsonParse<WearableDevice | null>(json, null) : null;
  }

  checkPermission(permission: WearablePermission): Promise<PermissionStatus> {
    this.ensureConfigured();
    return new Promise((resolve, reject) => {
      this.native.checkPermissionCompletion(permission, (status, error) => {
        if (error || !status) {
          reject(new MetaWearablesError('permission', 'checkFailed', error || 'Permission check failed.'));
        } else {
          resolve(status as PermissionStatus);
        }
      });
    });
  }

  requestPermission(permission: WearablePermission): Promise<PermissionStatus> {
    this.ensureConfigured();
    return new Promise((resolve, reject) => {
      this.native.requestPermissionCompletion(permission, (status, error) => {
        if (error || !status) {
          reject(new MetaWearablesError('permission', 'requestFailed', error || 'Permission request failed.'));
        } else {
          resolve(status as PermissionStatus);
        }
      });
    });
  }

  connect(options?: ConnectOptions): Promise<WearableDevice | null> {
    this.ensureConfigured();
    return new Promise((resolve, reject) => {
      this.native.connectWithDeviceIdRequireDisplayTimeoutMsCompletion(
        options?.deviceId ?? null,
        options?.requireDisplay ?? false,
        options?.timeoutMs ?? 30000,
        (deviceJson, error) => {
          if (error) {
            reject(new MetaWearablesError('session', 'connectFailed', error));
          } else {
            resolve(deviceJson ? safeJsonParse<WearableDevice | null>(deviceJson, null) : null);
          }
        }
      );
    });
  }

  pause(): void {
    this.native.pauseSession();
  }

  resume(): void {
    this.native.resumeSession();
  }

  async disconnect(): Promise<void> {
    this.native.disconnect();
  }

  async startCamera(options?: CameraOptions): Promise<void> {
    const cfg = normalizeCameraOptions(options);
    this.native.startCameraWithResolutionFrameRateCodecAudioEnabledAudioSampleRateAudioChannelsIncludeFrameBytesJpegQualityFrameEncodingError(
      cfg.resolution,
      cfg.frameRate,
      cfg.codec,
      cfg.audioEnabled,
      cfg.audioSampleRate,
      cfg.audioChannels,
      cfg.includeFrameBytes,
      cfg.jpegQuality,
      cfg.frameEncoding
    );
  }

  async stopCamera(): Promise<void> {
    this.native.stopCamera();
  }

  capturePhoto(options?: InStreamPhotoOptions): Promise<CapturedPhoto> {
    const fmt: PhotoFormat = options?.format ?? 'jpeg';
    return new Promise((resolve, reject) => {
      this.native.capturePhotoWithFormatCompletion(fmt, (data, format, error) => {
        if (error || !data) {
          reject(new MetaWearablesError('camera', 'capturePhotoFailed', error || 'Photo capture failed.'));
          return;
        }
        const bytes = nsDataToUint8Array(data) ?? new Uint8Array(0);
        resolve({
          data: bytes,
          format: (format as PhotoFormat) || fmt,
          toImageSource: () => nsDataToImageSource(data),
        });
      });
    });
  }

  captureHighResPhoto(options?: HighResPhotoOptions): Promise<HighResPhoto> {
    return new Promise((resolve, reject) => {
      this.native.captureHighResPhotoWithResolutionQualityCompletion(
        options?.resolution ?? 'medium',
        options?.quality ?? 'medium',
        (data, metadata, timestampMs, error) => {
          if (error || !data) {
            reject(new MetaWearablesError('photo', 'highResCaptureFailed', error || 'High-res capture failed.'));
            return;
          }
          resolve({
            data: nsDataToUint8Array(data) ?? new Uint8Array(0),
            metadata: nsDataToUint8Array(metadata),
            timestampMs,
            toImageSource: () => nsDataToImageSource(data),
          });
        }
      );
    });
  }

  async startMotion(options?: MotionOptions): Promise<void> {
    const cfg = normalizeMotionOptions(options);
    this.native.startMotionWithSamplingRateError(cfg.samplingRate);
  }

  async stopMotion(): Promise<void> {
    this.native.stopMotion();
  }

  async startInputs(options?: InputsOptions): Promise<void> {
    const cfg = normalizeInputsOptions(options);
    this.native.startInputsWithSourcesConsumeBackError(cfg.sources, cfg.consumeBack);
  }

  async stopInputs(): Promise<void> {
    this.native.stopInputs();
  }

  async startSpeech(): Promise<void> {
    this.native.startSpeechAndReturnError();
  }

  async stopSpeech(): Promise<void> {
    this.native.stopSpeech();
  }

  startVoiceInvocations(deviceId?: string): Promise<void> {
    this.ensureConfigured();
    return new Promise((resolve, reject) => {
      this.native.startVoiceInvocationsWithDeviceIdCompletion(deviceId ?? null, (error) => {
        if (error) {
          reject(new MetaWearablesError('voiceInvocation', 'startFailed', error));
        } else {
          resolve();
        }
      });
    });
  }

  async stopVoiceInvocations(): Promise<void> {
    this.native.stopVoiceInvocations();
  }

  isVoiceInvocationIntent(): boolean {
    return false;
  }

  async startDisplay(): Promise<void> {
    this.native.startDisplayAndReturnError();
  }

  async stopDisplay(): Promise<void> {
    this.native.stopDisplay();
  }

  sendDisplayView(view: DisplayFlexBoxNode): Promise<void> {
    return new Promise((resolve, reject) => {
      this.native.sendDisplayViewJsonCompletion(JSON.stringify(view), (error) => {
        if (error) {
          reject(new MetaWearablesError('display', 'sendFailed', error));
        } else {
          resolve();
        }
      });
    });
  }

  clearDisplay(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.native.clearDisplay((error) => {
        if (error) {
          reject(new MetaWearablesError('display', 'clearFailed', error));
        } else {
          resolve();
        }
      });
    });
  }

  playDisplayVideo(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.native.playDisplayVideoCompletion(url, (error) => {
        if (error) {
          reject(new MetaWearablesError('display', 'videoFailed', error));
        } else {
          resolve();
        }
      });
    });
  }

  stopDisplayVideo(): Promise<void> {
    return new Promise((resolve) => {
      this.native.stopDisplayVideo(() => resolve());
    });
  }
}
