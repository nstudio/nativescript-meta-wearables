import { Application, ImageSource, Utils } from '@nativescript/core';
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

declare const io: any;

function getNativeBridgeClass(): any {
  return io.nstudio.plugins.metawearables.NSCMetaWearables;
}

function getCurrentActivity(): android.app.Activity | null {
  return Application.android.foregroundActivity || Application.android.startActivity || null;
}

function javaBytesToUint8Array(byteArray: androidNative.Array<number> | null | undefined): Uint8Array | undefined {
  if (!byteArray) return undefined;
  const len = byteArray.length;
  if (len === 0) return new Uint8Array(0);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = byteArray[i] & 0xff;
  }
  return out;
}

function bytesOrBitmapToImageSource(
  byteArray: androidNative.Array<number> | null | undefined,
  bitmap?: android.graphics.Bitmap | null
): ImageSource | null {
  if (bitmap) {
    return new ImageSource(bitmap);
  }
  if (!byteArray || byteArray.length === 0) return null;
  const decoded = android.graphics.BitmapFactory.decodeByteArray(byteArray, 0, byteArray.length);
  return decoded ? new ImageSource(decoded) : null;
}

export class MetaWearablesMock extends MetaWearablesMockBase {
  constructor(private readonly native: any, private readonly ensureConfigured: () => void) {
    super();
  }

  isEnabled(): boolean {
    return Boolean(this.native.mockIsEnabled());
  }

  enable(config?: MockDeviceKitConfig): void {
    this.ensureConfigured();
    this.native.mockEnable(
      config?.initiallyRegistered ?? true,
      config?.initialPermissionsGranted ?? true
    );
  }

  async disable(): Promise<void> {
    this.native.mockDisable();
  }

  pairGlasses(model: MockGlassesModel = 'rayBanMeta'): Promise<string> {
    const Native = getNativeBridgeClass();
    return new Promise((resolve, reject) => {
      this.native.mockPairGlasses(
        model,
        new Native.StringResultCallback({
          onResult(deviceId: string | null, error: string | null) {
            if (error || !deviceId) {
              reject(new MetaWearablesError('mock', 'pairFailed', error || 'Failed to pair mock glasses.'));
            } else {
              resolve(deviceId);
            }
          },
        })
      );
    });
  }

  async unpairDevice(deviceId: string): Promise<void> {
    this.native.mockUnpairDevice(deviceId);
  }

  getPairedDeviceIds(): string[] {
    return safeJsonParse<string[]>(this.native.mockGetPairedDeviceIdsJson(), []);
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
    this.native.mockSetBatteryLevel(deviceId, level == null ? -1 : level);
  }

  setChargingState(deviceId: string, state: 'unknown' | 'charging' | 'notCharging'): void {
    this.native.mockSetChargingState(deviceId, state);
  }

  setThermalLevel(
    deviceId: string,
    level: 'unknown' | 'none' | 'light' | 'moderate' | 'severe' | 'critical' | 'emergency' | 'shutdown'
  ): void {
    this.native.mockSetThermalLevel(deviceId, level);
  }

  setPermission(permission: WearablePermission, status: PermissionStatus): void {
    this.native.mockSetPermission(permission, status);
  }

  setPermissionRequestResult(permission: WearablePermission, result: PermissionStatus): void {
    this.native.mockSetPermissionRequestResult(permission, result);
  }

  setCameraFeedFile(deviceId: string, fileUri: string): void {
    this.native.mockSetCameraFeedFile(deviceId, fileUri);
  }

  setCameraFeedDeviceCamera(deviceId: string, facing: 'front' | 'back'): void {
    this.native.mockSetCameraFeedDeviceCamera(deviceId, facing);
  }

  setCapturedImageFile(deviceId: string, fileUri: string): void {
    this.native.mockSetCapturedImageFile(deviceId, fileUri);
  }

  setCapturedPhotoFile(deviceId: string, fileUri: string): void {
    this.native.mockSetCapturedPhotoFile(deviceId, fileUri);
  }

  tapCaptouch(deviceId: string): void {
    this.native.mockTapCaptouch(deviceId);
  }

  tapAndHoldCaptouch(deviceId: string): void {
    this.native.mockTapAndHoldCaptouch(deviceId);
  }

  simulateInput(deviceId: string, input: MockInputSimulation): void {
    this.native.mockSimulateInputJson(deviceId, JSON.stringify(input));
  }

  simulateMotionFeed(deviceId: string, samples: MockMotionSampleInput[], loop = true): void {
    this.native.mockSimulateMotionFeedJson(deviceId, JSON.stringify(samples), loop);
  }

  simulateSpeech(deviceId: string, text: string, isFinal = true, confidence = 0.95): void {
    this.native.mockSimulateSpeech(deviceId, text, isFinal, confidence);
  }

  simulateSpeechLocale(deviceId: string, locale: string): void {
    this.native.mockSimulateSpeechLocale(deviceId, locale);
  }

  simulateVoiceLaunch(deviceId: string): string | null {
    return this.native.mockSimulateVoiceLaunch(deviceId);
  }
}

export class MetaGlasses extends MetaGlassesBase {
  private readonly native: any;
  private configured = false;
  readonly mock: MetaWearablesMock;

  constructor(options?: MetaGlassesOptions) {
    super(options);
    const Native = getNativeBridgeClass();
    this.native = new Native(Utils.android.getApplicationContext());
    this.mock = new MetaWearablesMock(this.native, () => this.ensureConfigured());
    this.bindNativeCallbacks();
  }

  private bindNativeCallbacks(): void {
    const Native = getNativeBridgeClass();

    this.native.setEventListener(
      new Native.EventListener({
        onEvent: (eventName: string, jsonPayload: string) => {
          this.handleNativeEvent(eventName, jsonPayload);
        },
      })
    );

    this.native.setCameraFrameListener(
      new Native.CameraFrameListener({
        onFrame: (
          width: number,
          height: number,
          timestampMs: number,
          format: string,
          isCompressed: boolean,
          isCodecConfig: boolean,
          data: androidNative.Array<number> | null,
          bitmap: android.graphics.Bitmap | null
        ) => {
          const frame: CameraFrameEvent = {
            width,
            height,
            timestampMs,
            format: (format as CameraFrameFormat) || 'unknown',
            isCompressed,
            isCodecConfig,
            data: javaBytesToUint8Array(data),
            nativeFrame: bitmap || data || undefined,
            toImageSource: () => bytesOrBitmapToImageSource(data, bitmap),
          };
          this.emit('cameraFrame', frame);
        },
      })
    );

    this.native.setAudioFrameListener(
      new Native.AudioFrameListener({
        onAudioFrame: (
          data: androidNative.Array<number>,
          sampleRate: number,
          channels: number,
          presentationTimeUs: number
        ) => {
          this.emit('audioFrame', {
            data: javaBytesToUint8Array(data) ?? new Uint8Array(0),
            sampleRate,
            channels,
            presentationTimeUs,
          });
        },
      })
    );
  }

  private handleNativeEvent(eventName: string, jsonPayload: string): void {
    const Native = getNativeBridgeClass();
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
              this.native.respondToVoiceInvocation(
                parsed.id,
                true,
                actionOutput ?? null,
                new Native.BoolCallback({
                  onResult(delivered: boolean) {
                    resolve(delivered);
                  },
                })
              );
            }),
          respondFailure: (actionOutput?: string) =>
            new Promise<boolean>((resolve) => {
              this.native.respondToVoiceInvocation(
                parsed.id,
                false,
                actionOutput ?? null,
                new Native.BoolCallback({
                  onResult(delivered: boolean) {
                    resolve(delivered);
                  },
                })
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

  private requireActivity(action: string): android.app.Activity {
    const activity = getCurrentActivity();
    if (!activity) {
      throw new MetaWearablesError('core', 'noActivity', `An active Android Activity is required to ${action}.`);
    }
    return activity;
  }

  private voidCallback(
    domain: string,
    code: string,
    resolve: () => void,
    reject: (err: Error) => void
  ): any {
    const Native = getNativeBridgeClass();
    return new Native.VoidCallback({
      onComplete(error: string | null) {
        if (error) {
          reject(new MetaWearablesError(domain, code, error));
        } else {
          resolve();
        }
      },
    });
  }

  configure(): void {
    if (this.configured) return;
    this.native.configure();
    this.configured = true;
    this._registrationState = this.native.getRegistrationState() as RegistrationState;
  }

  async handleUrl(): Promise<boolean> {
    // Android receives Meta AI deep-link callbacks via Activity intent filters automatically
    return false;
  }

  override getRegistrationState(): RegistrationState {
    if (this.configured) {
      this._registrationState = this.native.getRegistrationState() as RegistrationState;
    }
    return this._registrationState;
  }

  register(): Promise<void> {
    this.ensureConfigured();
    const activity = this.requireActivity('start registration');
    return new Promise((resolve, reject) => {
      this.native.startRegistration(activity, this.voidCallback('registration', 'registerFailed', resolve, reject));
    });
  }

  unregister(): Promise<void> {
    this.ensureConfigured();
    const activity = this.requireActivity('start unregistration');
    return new Promise((resolve, reject) => {
      this.native.startUnregistration(activity, this.voidCallback('registration', 'unregisterFailed', resolve, reject));
    });
  }

  openFirmwareUpdate(): Promise<void> {
    this.ensureConfigured();
    const activity = this.requireActivity('open firmware update');
    return new Promise((resolve, reject) => {
      this.native.openFirmwareUpdate(activity, this.voidCallback('core', 'navigationFailed', resolve, reject));
    });
  }

  openGlassesAppUpdate(): Promise<void> {
    this.ensureConfigured();
    const activity = this.requireActivity('open glasses app update');
    return new Promise((resolve, reject) => {
      this.native.openDATGlassesAppUpdate(activity, this.voidCallback('core', 'navigationFailed', resolve, reject));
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
    const Native = getNativeBridgeClass();
    return new Promise((resolve, reject) => {
      this.native.checkPermission(
        permission,
        new Native.StringResultCallback({
          onResult(status: string | null, error: string | null) {
            if (error || !status) {
              reject(new MetaWearablesError('permission', 'checkFailed', error || 'Permission check failed.'));
            } else {
              resolve(status as PermissionStatus);
            }
          },
        })
      );
    });
  }

  requestPermission(permission: WearablePermission): Promise<PermissionStatus> {
    this.ensureConfigured();
    const activity = this.requireActivity('request DAT permissions');
    const Native = getNativeBridgeClass();
    return new Promise((resolve, reject) => {
      this.native.requestPermission(
        activity,
        permission,
        new Native.StringResultCallback({
          onResult(status: string | null, error: string | null) {
            if (error || !status) {
              reject(new MetaWearablesError('permission', 'requestFailed', error || 'Permission request failed.'));
            } else {
              resolve(status as PermissionStatus);
            }
          },
        })
      );
    });
  }

  connect(options?: ConnectOptions): Promise<WearableDevice | null> {
    this.ensureConfigured();
    const Native = getNativeBridgeClass();
    return new Promise((resolve, reject) => {
      this.native.connect(
        options?.deviceId ?? null,
        options?.requireDisplay ?? false,
        options?.timeoutMs ?? 30000,
        new Native.StringResultCallback({
          onResult(deviceJson: string | null, error: string | null) {
            if (error) {
              reject(new MetaWearablesError('session', 'connectFailed', error));
            } else {
              resolve(deviceJson ? safeJsonParse<WearableDevice | null>(deviceJson, null) : null);
            }
          },
        })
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

  startCamera(options?: CameraOptions): Promise<void> {
    const cfg = normalizeCameraOptions(options);
    return new Promise((resolve, reject) => {
      this.native.startCamera(
        cfg.resolution,
        cfg.frameRate,
        cfg.codec,
        cfg.audioEnabled,
        cfg.audioSampleRate,
        cfg.audioChannels,
        cfg.includeFrameBytes,
        cfg.jpegQuality,
        cfg.frameEncoding,
        this.voidCallback('camera', 'startCameraFailed', resolve, reject)
      );
    });
  }

  async stopCamera(): Promise<void> {
    this.native.stopCamera();
  }

  capturePhoto(_options?: InStreamPhotoOptions): Promise<CapturedPhoto> {
    const Native = getNativeBridgeClass();
    return new Promise((resolve, reject) => {
      this.native.capturePhoto(
        new Native.PhotoCallback({
          onResult(data: androidNative.Array<number> | null, format: string | null, error: string | null) {
            if (error || !data) {
              reject(new MetaWearablesError('camera', 'capturePhotoFailed', error || 'Photo capture failed.'));
              return;
            }
            resolve({
              data: javaBytesToUint8Array(data) ?? new Uint8Array(0),
              format: (format as PhotoFormat) || 'jpeg',
              toImageSource: () => bytesOrBitmapToImageSource(data),
            });
          },
        })
      );
    });
  }

  captureHighResPhoto(options?: HighResPhotoOptions): Promise<HighResPhoto> {
    const Native = getNativeBridgeClass();
    return new Promise((resolve, reject) => {
      this.native.captureHighResPhoto(
        options?.resolution ?? 'medium',
        options?.quality ?? 'medium',
        new Native.HighResPhotoCallback({
          onResult(
            data: androidNative.Array<number> | null,
            metadata: androidNative.Array<number> | null,
            timestampMs: number,
            error: string | null
          ) {
            if (error || !data) {
              reject(new MetaWearablesError('photo', 'highResCaptureFailed', error || 'High-res capture failed.'));
              return;
            }
            resolve({
              data: javaBytesToUint8Array(data) ?? new Uint8Array(0),
              metadata: javaBytesToUint8Array(metadata),
              timestampMs,
              toImageSource: () => bytesOrBitmapToImageSource(data),
            });
          },
        })
      );
    });
  }

  startMotion(options?: MotionOptions): Promise<void> {
    const cfg = normalizeMotionOptions(options);
    return new Promise((resolve, reject) => {
      this.native.startMotion(cfg.samplingRate, this.voidCallback('motion', 'startMotionFailed', resolve, reject));
    });
  }

  async stopMotion(): Promise<void> {
    this.native.stopMotion();
  }

  startInputs(options?: InputsOptions): Promise<void> {
    const cfg = normalizeInputsOptions(options);
    const javaArr = Array.create(java.lang.String, cfg.sources.length);
    for (let i = 0; i < cfg.sources.length; i++) {
      javaArr[i] = cfg.sources[i];
    }
    return new Promise((resolve, reject) => {
      this.native.startInputs(javaArr, cfg.consumeBack, this.voidCallback('inputs', 'startInputsFailed', resolve, reject));
    });
  }

  async stopInputs(): Promise<void> {
    this.native.stopInputs();
  }

  startSpeech(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.native.startSpeech(this.voidCallback('speech', 'startSpeechFailed', resolve, reject));
    });
  }

  async stopSpeech(): Promise<void> {
    this.native.stopSpeech();
  }

  startVoiceInvocations(deviceId?: string): Promise<void> {
    this.ensureConfigured();
    return new Promise((resolve, reject) => {
      this.native.startVoiceInvocations(
        deviceId ?? null,
        this.voidCallback('voiceInvocation', 'startFailed', resolve, reject)
      );
    });
  }

  async stopVoiceInvocations(): Promise<void> {
    this.native.stopVoiceInvocations();
  }

  isVoiceInvocationIntent(intent?: unknown): boolean {
    const Native = getNativeBridgeClass();
    const targetIntent = intent ?? getCurrentActivity()?.getIntent();
    return Boolean(Native.isVoiceInvocationIntent(targetIntent));
  }

  startDisplay(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.native.startDisplay(this.voidCallback('display', 'startDisplayFailed', resolve, reject));
    });
  }

  async stopDisplay(): Promise<void> {
    this.native.stopDisplay();
  }

  sendDisplayView(view: DisplayFlexBoxNode): Promise<void> {
    return new Promise((resolve, reject) => {
      this.native.sendDisplayViewJson(
        JSON.stringify(view),
        this.voidCallback('display', 'sendFailed', resolve, reject)
      );
    });
  }

  clearDisplay(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.native.clearDisplay(this.voidCallback('display', 'clearFailed', resolve, reject));
    });
  }

  playDisplayVideo(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.native.playDisplayVideo(url, this.voidCallback('display', 'videoFailed', resolve, reject));
    });
  }

  stopDisplayVideo(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.native.stopDisplayVideo(this.voidCallback('display', 'stopVideoFailed', resolve, reject));
    });
  }

  override async dispose(): Promise<void> {
    try {
      this.native.dispose();
    } finally {
      this.removeAllListeners();
    }
  }
}
