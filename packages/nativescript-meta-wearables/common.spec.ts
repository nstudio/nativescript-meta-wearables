import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_INPUT_SOURCES,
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
  MotionEvent,
  SpeechEvent,
  WearableDevice,
} from './types';

class StubMock extends MetaWearablesMockBase {
  isEnabled(): boolean {
    return false;
  }
  enable(): void {}
  async disable(): Promise<void> {}
  async pairGlasses(): Promise<string> {
    return 'mock-1';
  }
  async unpairDevice(): Promise<void> {}
  getPairedDeviceIds(): string[] {
    return [];
  }
  powerOn(): void {}
  powerOff(): void {}
  unfold(): void {}
  fold(): void {}
  don(): void {}
  doff(): void {}
  setBatteryLevel(): void {}
  setChargingState(): void {}
  setThermalLevel(): void {}
  setPermission(): void {}
  setPermissionRequestResult(): void {}
  setCameraFeedFile(): void {}
  setCameraFeedDeviceCamera(): void {}
  setCapturedImageFile(): void {}
  setCapturedPhotoFile(): void {}
  tapCaptouch(): void {}
  tapAndHoldCaptouch(): void {}
  simulateInput(): void {}
  simulateMotionFeed(): void {}
  simulateSpeech(): void {}
  simulateSpeechLocale(): void {}
  simulateVoiceLaunch(): string | null {
    return null;
  }
}

class TestMetaGlasses extends MetaGlassesBase {
  readonly mock = new StubMock();
  disconnected = false;

  trigger<K extends Parameters<MetaGlassesBase['emit']>[0]>(
    event: K,
    payload: Parameters<MetaGlassesBase['emit']>[1]
  ): void {
    this.emit(event, payload);
  }

  configure(): void {}
  async handleUrl(): Promise<boolean> {
    return false;
  }
  async register(): Promise<void> {}
  async unregister(): Promise<void> {}
  async openFirmwareUpdate(): Promise<void> {}
  async openGlassesAppUpdate(): Promise<void> {}
  getDevices(): WearableDevice[] {
    return [];
  }
  getDevice(): WearableDevice | null {
    return null;
  }
  getConnectedDevice(): WearableDevice | null {
    return null;
  }
  async checkPermission(): Promise<'granted' | 'denied'> {
    return 'denied';
  }
  async requestPermission(): Promise<'granted' | 'denied'> {
    return 'granted';
  }
  async connect(): Promise<WearableDevice | null> {
    this.emit('sessionState', 'started');
    return null;
  }
  pause(): void {}
  resume(): void {}
  async disconnect(): Promise<void> {
    this.disconnected = true;
    this.emit('sessionState', 'stopped');
  }
  async startCamera(): Promise<void> {}
  async stopCamera(): Promise<void> {}
  async capturePhoto(): Promise<any> {
    return null;
  }
  async captureHighResPhoto(): Promise<any> {
    return null;
  }
  async startMotion(): Promise<void> {}
  async stopMotion(): Promise<void> {}
  async startInputs(): Promise<void> {}
  async stopInputs(): Promise<void> {}
  async startSpeech(): Promise<void> {}
  async stopSpeech(): Promise<void> {}
  async startVoiceInvocations(): Promise<void> {}
  async stopVoiceInvocations(): Promise<void> {}
  isVoiceInvocationIntent(): boolean {
    return false;
  }
  async startDisplay(): Promise<void> {}
  async stopDisplay(): Promise<void> {}
  async sendDisplayView(): Promise<void> {}
  async clearDisplay(): Promise<void> {}
  async playDisplayVideo(): Promise<void> {}
  async stopDisplayVideo(): Promise<void> {}
}

describe('MetaGlassesBase', () => {
  it('supports typed event subscriptions for cameraFrame, motion, and speech', () => {
    const glasses = new TestMetaGlasses();
    const cameraSpy = vi.fn();
    const motionSpy = vi.fn();
    const speechSpy = vi.fn();

    const offCam = glasses.on('cameraFrame', cameraSpy);
    glasses.on('motion', motionSpy);
    glasses.on('speech', speechSpy);

    const frame: CameraFrameEvent = {
      width: 504,
      height: 896,
      timestampMs: 123456,
      format: 'bgra',
      isCompressed: false,
      isCodecConfig: false,
      data: new Uint8Array([1, 2, 3, 4]),
      toImageSource: () => null,
    };
    const motion: MotionEvent = {
      timestampNs: 999999,
      source: 'glasses',
      accelerometer: { x: 0, y: 9.81, z: 0 },
      orientation: { x: 0, y: 0, z: 0, w: 1 },
    };
    const speech: SpeechEvent = {
      text: 'take a picture',
      isFinal: true,
      confidence: 0.94,
    };

    glasses.trigger('cameraFrame', frame);
    glasses.trigger('motion', motion);
    glasses.trigger('speech', speech);

    expect(cameraSpy).toHaveBeenCalledWith(frame);
    expect(motionSpy).toHaveBeenCalledWith(motion);
    expect(speechSpy).toHaveBeenCalledWith(speech);

    offCam();
    glasses.trigger('cameraFrame', frame);
    expect(cameraSpy).toHaveBeenCalledTimes(1);
  });

  it('supports once listeners and tracks connection/registration state', async () => {
    const glasses = new TestMetaGlasses();
    const spy = vi.fn();

    glasses.once('registrationState', spy);
    glasses.trigger('registrationState', 'registering');
    glasses.trigger('registrationState', 'registered');

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith('registering');
    expect(glasses.getRegistrationState()).toBe('registered');

    expect(glasses.isConnected).toBe(false);
    await glasses.connect();
    expect(glasses.isConnected).toBe(true);
    expect(glasses.getSessionState()).toBe('started');

    await glasses.dispose();
    expect(glasses.disconnected).toBe(true);
    expect(glasses.isConnected).toBe(false);
    expect(glasses.listenerCount('motion')).toBe(0);
  });

  it('isolates exceptions thrown by individual listeners', () => {
    const glasses = new TestMetaGlasses();
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const second = vi.fn();

    glasses.on('speech', () => {
      throw new Error('boom');
    });
    glasses.on('speech', second);

    glasses.trigger('speech', { text: 'hello', isFinal: true, confidence: 1 });

    expect(second).toHaveBeenCalledTimes(1);
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });
});

describe('option normalizers & helpers', () => {
  it('normalizes camera options with sensible defaults', () => {
    expect(normalizeCameraOptions()).toEqual({
      resolution: 'medium',
      frameRate: 24,
      codec: 'raw',
      audioEnabled: false,
      audioSampleRate: 16000,
      audioChannels: 1,
      includeFrameBytes: true,
      jpegQuality: 0.8,
      frameEncoding: 'raw',
    });

    expect(
      normalizeCameraOptions({
        resolution: 'high',
        frameRate: 30,
        codec: 'hevc',
        audio: { sampleRate: 48000, channels: 2 },
        jpegQuality: 5,
        frameEncoding: 'jpeg',
      })
    ).toEqual({
      resolution: 'high',
      frameRate: 30,
      codec: 'hevc',
      audioEnabled: true,
      audioSampleRate: 48000,
      audioChannels: 2,
      includeFrameBytes: true,
      jpegQuality: 1,
      frameEncoding: 'jpeg',
    });
  });

  it('rejects unsupported camera frame rates and audio sample rates', () => {
    expect(() => normalizeCameraOptions({ frameRate: 60 as any })).toThrow(RangeError);
    expect(() => normalizeCameraOptions({ audio: { sampleRate: 8000 as any } })).toThrow(RangeError);
  });

  it('normalizes and validates motion sampling rates', () => {
    expect(normalizeMotionOptions()).toEqual({ samplingRate: 10 });
    expect(normalizeMotionOptions({ samplingRate: 60 })).toEqual({ samplingRate: 60 });
    expect(() => normalizeMotionOptions({ samplingRate: 120 as any })).toThrow(RangeError);
  });

  it('normalizes inputs options', () => {
    expect(normalizeInputsOptions()).toEqual({
      sources: [...DEFAULT_INPUT_SOURCES],
      consumeBack: true,
    });
    expect(normalizeInputsOptions({ sources: ['captouch'], consumeBack: false })).toEqual({
      sources: ['captouch'],
      consumeBack: false,
    });
  });

  it('parses JSON safely and constructs typed MetaWearablesError', () => {
    expect(safeJsonParse('{"a":1}', { a: 0 })).toEqual({ a: 1 });
    expect(safeJsonParse('invalid', { a: 0 })).toEqual({ a: 0 });
    expect(safeJsonParse(null, [])).toEqual([]);

    const err = new MetaWearablesError('session', 'notRegistered', 'Register first');
    expect(err.name).toBe('MetaWearablesError');
    expect(err.domain).toBe('session');
    expect(err.code).toBe('notRegistered');
    expect(err.message).toBe('Register first');
  });
});
