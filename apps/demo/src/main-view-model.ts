import { ImageSource, Observable } from '@nativescript/core';
import { MetaGlasses } from '@nstudio/nativescript-meta-wearables';

export class MainViewModel extends Observable {
  private readonly glasses = new MetaGlasses();
  private mockDeviceId: string | null = null;
  private motionRunning = false;
  private inputsRunning = false;
  private speechRunning = false;

  registrationState = 'unavailable';
  sessionState = 'idle';
  streamState = 'stopped';
  statusText = 'Ready. Use Register + Connect, or tap Setup Mock Glasses.';
  frameCount = 0;
  previewImage: ImageSource | null = null;
  motionText = '—';
  inputText = '—';
  speechText = '—';

  constructor() {
    super();
    this.wireEvents();
  }

  private wireEvents(): void {
    this.glasses.on('registrationState', (state) => {
      this.set('registrationState', state);
    });

    this.glasses.on('sessionState', (state) => {
      this.set('sessionState', state);
    });

    this.glasses.on('streamState', (state) => {
      this.set('streamState', state);
    });

    this.glasses.on('cameraFrame', (frame) => {
      this.set('frameCount', this.frameCount + 1);
      const img = frame.toImageSource();
      if (img) {
        this.set('previewImage', img);
      }
    });

    this.glasses.on('motion', (event) => {
      const acc = event.accelerometer
        ? `acc(${event.accelerometer.x.toFixed(2)}, ${event.accelerometer.y.toFixed(2)}, ${event.accelerometer.z.toFixed(2)})`
        : '';
      const ori = event.orientation
        ? `q(${event.orientation.x.toFixed(2)}, ${event.orientation.y.toFixed(2)}, ${event.orientation.z.toFixed(2)}, ${event.orientation.w.toFixed(2)})`
        : '';
      this.set('motionText', `${event.source} ${acc} ${ori}`.trim());
    });

    this.glasses.on('input', (event) => {
      this.set('inputText', JSON.stringify(event));
    });

    this.glasses.on('speech', (event) => {
      this.set('speechText', `${event.isFinal ? '[FINAL]' : '[partial]'} ${event.text} (${event.confidence.toFixed(2)})`);
    });

    this.glasses.on('error', (err) => {
      this.set('statusText', `[${err.domain}] ${err.message}`);
    });
  }

  async onRegister(): Promise<void> {
    try {
      await this.glasses.register();
      this.set('statusText', 'Registration flow launched in Meta AI.');
    } catch (e: any) {
      this.set('statusText', `Register failed: ${e?.message ?? e}`);
    }
  }

  async onRequestCameraPermission(): Promise<void> {
    try {
      const status = await this.glasses.requestPermission('camera');
      this.set('statusText', `Camera permission: ${status}`);
    } catch (e: any) {
      this.set('statusText', `Permission error: ${e?.message ?? e}`);
    }
  }

  async onConnect(): Promise<void> {
    try {
      this.set('statusText', 'Connecting to glasses...');
      const device = await this.glasses.connect();
      this.set('statusText', `Connected: ${device?.name ?? 'glasses'}`);
    } catch (e: any) {
      this.set('statusText', `Connect failed: ${e?.message ?? e}`);
    }
  }

  async onDisconnect(): Promise<void> {
    await this.glasses.disconnect();
    this.motionRunning = false;
    this.inputsRunning = false;
    this.speechRunning = false;
    this.set('statusText', 'Disconnected.');
  }

  async onStartCamera(): Promise<void> {
    try {
      await this.glasses.startCamera({ resolution: 'medium', frameRate: 24, frameEncoding: 'jpeg' });
      this.set('statusText', 'Camera stream started.');
    } catch (e: any) {
      this.set('statusText', `Start camera failed: ${e?.message ?? e}`);
    }
  }

  async onStopCamera(): Promise<void> {
    await this.glasses.stopCamera();
    this.set('statusText', 'Camera stream stopped.');
  }

  async onCapturePhoto(): Promise<void> {
    try {
      const photo = await this.glasses.capturePhoto({ format: 'jpeg' });
      const img = photo.toImageSource();
      if (img) this.set('previewImage', img);
      this.set('statusText', `Captured ${photo.format} photo (${photo.data.byteLength} bytes).`);
    } catch (e: any) {
      this.set('statusText', `Capture failed: ${e?.message ?? e}`);
    }
  }

  async onToggleMotion(): Promise<void> {
    try {
      if (this.motionRunning) {
        await this.glasses.stopMotion();
        this.motionRunning = false;
        this.set('statusText', 'Motion stopped.');
      } else {
        await this.glasses.startMotion({ samplingRate: 30 });
        this.motionRunning = true;
        this.set('statusText', 'Motion started at 30 Hz.');
      }
    } catch (e: any) {
      this.set('statusText', `Motion error: ${e?.message ?? e}`);
    }
  }

  async onToggleInputs(): Promise<void> {
    try {
      if (this.inputsRunning) {
        await this.glasses.stopInputs();
        this.inputsRunning = false;
        this.set('statusText', 'Inputs stopped.');
      } else {
        await this.glasses.startInputs({ consumeBack: true });
        this.inputsRunning = true;
        this.set('statusText', 'Inputs active.');
      }
    } catch (e: any) {
      this.set('statusText', `Inputs error: ${e?.message ?? e}`);
    }
  }

  async onToggleSpeech(): Promise<void> {
    try {
      if (this.speechRunning) {
        await this.glasses.stopSpeech();
        this.speechRunning = false;
        this.set('statusText', 'Speech stopped.');
      } else {
        await this.glasses.startSpeech();
        this.speechRunning = true;
        this.set('statusText', 'Speech listening...');
      }
    } catch (e: any) {
      this.set('statusText', `Speech error: ${e?.message ?? e}`);
    }
  }

  async onSetupMock(): Promise<void> {
    try {
      this.glasses.mock.enable({ initiallyRegistered: true, initialPermissionsGranted: true });
      const id = await this.glasses.mock.pairGlasses('rayBanMeta');
      this.mockDeviceId = id;
      this.glasses.mock.powerOn(id);
      this.glasses.mock.unfold(id);
      this.glasses.mock.don(id);
      this.glasses.mock.setBatteryLevel(id, 88);
      this.set('statusText', `Mock Ray-Ban Meta paired (${id}). Tap Connect!`);
    } catch (e: any) {
      this.set('statusText', `Mock setup failed: ${e?.message ?? e}`);
    }
  }

  onSimulateSpeech(): void {
    if (!this.mockDeviceId) return;
    this.glasses.mock.simulateSpeech(this.mockDeviceId, 'Hey glasses, identify what I am looking at', true, 0.96);
  }

  onSimulateMotion(): void {
    if (!this.mockDeviceId) return;
    this.glasses.mock.simulateMotionFeed(this.mockDeviceId, [
      {
        accelerometer: { x: 0.12, y: 9.79, z: -0.05 },
        gyroscope: { x: 0.01, y: -0.02, z: 0.0 },
        orientation: { x: 0, y: 0, z: 0, w: 1 },
      },
    ]);
  }

  onSimulateInput(): void {
    if (!this.mockDeviceId) return;
    this.glasses.mock.simulateInput(this.mockDeviceId, { type: 'nav', direction: 'right' });
  }
}
