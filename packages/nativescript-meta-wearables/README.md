# @nstudio/nativescript-meta-wearables

NativeScript plugin for the **Meta Wearables Device Access Toolkit (DAT) SDK `1.1.1`** on **iOS** and **Android** — build hands-free Meta AI Glasses (Ray-Ban Meta, Oakley Meta, Meta Ray-Ban Display) apps directly in NativeScript.

## Features

- **Cross-platform `MetaGlasses` API** with full TypeScript types & typed event listeners
- **Camera & Audio Streaming**: live video frames (`Uint8Array` + lazy `ImageSource` for WebGPU, computer vision, AI inference, or UI preview), HEVC or decoded raw frames, synchronized PCM audio streaming, in-stream photo capture, and standalone high-resolution photo capture
- **Motion Sensors (IMU)**: accelerometer, gyroscope, magnetometer, and orientation quaternion telemetry (5–60 Hz)
- **Inputs**: navigation, select, back, action button, capture button, and neural band drag events
- **Speech**: on-device speech recognition with partial/final transcripts, confidence, and locale events
- **Voice Invocations**: receive and acknowledge `"Hey Meta, start <app>"` launches
- **Display**: render UI cards (`FlexBox`, `Text`, `Button`, `Image`) and video playback on Meta Ray-Ban Display glasses
- **MockDeviceKit**: full simulated glasses API for testing without physical hardware

## Native SDKs Included (v1.1.1)

- **iOS** (via `nativescript.config.ts` Swift Package Manager — `https://github.com/meta/meta-wearables-dat-ios`, `1.1.1`):
  - `MWDATCore`, `MWDATCamera`, `MWDATMotion`, `MWDATInputs`, `MWDATSpeech`, `MWDATDisplay`, `MWDATMockDevice`
  - Minimum iOS deployment target: **17.2**
- **Android** (via Maven Central in `platforms/android/include.gradle`, `1.1.1`):
  - `com.meta.wearable:mwdat-core:1.1.1`
  - `com.meta.wearable:mwdat-camera:1.1.1`
  - `com.meta.wearable:mwdat-motion:1.1.1`
  - `com.meta.wearable:mwdat-inputs:1.1.1`
  - `com.meta.wearable:mwdat-speech:1.1.1`
  - `com.meta.wearable:mwdat-display:1.1.1`
  - `com.meta.wearable:mwdat-mockdevice:1.1.1`
  - Minimum Android SDK: **API 31** (Android 12), `compileSdk` **36**

## Installation

```bash
npm install @nstudio/nativescript-meta-wearables
```

## Quick Start

```ts
import { MetaGlasses } from '@nstudio/nativescript-meta-wearables';

const glasses = new MetaGlasses();

await glasses.connect();

glasses.on('cameraFrame', (frame) => {
  // frame.data (Uint8Array), frame.width, frame.height, frame.format
  // Computer vision, WebGPU, AI inference, or frame.toImageSource() for UI preview
});

glasses.on('motion', (event) => {
  // Head orientation (quaternion) and IMU movement (accelerometer, gyroscope, magnetometer)
});

glasses.on('speech', (event) => {
  // Voice-driven interactions (event.text, event.isFinal, event.confidence)
});

await glasses.startCamera({ resolution: 'medium', frameRate: 24 });
await glasses.startMotion({ samplingRate: 30 });
await glasses.startSpeech();
```

## Platform Configuration

### iOS (`App_Resources/iOS/Info.plist` & Entitlements)

1. Add a custom URL scheme (`CFBundleURLTypes`) and matching `MWDAT` dictionary:

```xml
<key>CFBundleURLTypes</key>
<array>
  <dict>
    <key>CFBundleTypeRole</key><string>Editor</string>
    <key>CFBundleURLSchemes</key>
    <array><string>myapp</string></array>
  </dict>
</array>

<key>MWDAT</key>
<dict>
  <key>AppLinkURLScheme</key><string>myapp://</string>
  <key>MetaAppID</key><string>0</string> <!-- Use "0" for Developer Mode, or your WDC App ID -->
  <key>ClientToken</key><string>YOUR_CLIENT_TOKEN</string>
  <key>TeamID</key><string>YOUR_APPLE_TEAM_ID</string>
</dict>

<key>UIBackgroundModes</key>
<array>
  <string>processing</string>
  <string>bluetooth-central</string>
  <string>bluetooth-peripheral</string>
</array>
<key>NSBluetoothAlwaysUsageDescription</key>
<string>Needed to connect to Meta AI Glasses.</string>
<key>NSLocalNetworkUsageDescription</key>
<string>Allows your phone to connect to Meta AI Glasses over Wi-Fi for camera streaming.</string>
<key>NSBonjourServices</key>
<array><string>_bonjour._tcp</string></array>
```

2. Add entitlements for Wi-Fi camera streaming (`App_Resources/iOS/app.entitlements`):
   - `com.apple.developer.networking.HotspotConfiguration` = `true`
   - `com.apple.developer.networking.wifi-info` = `true`

3. Forward incoming Meta AI callback URLs in your iOS `UIApplicationDelegate` (or emit NativeScript's `openUrl` event) to `glasses.handleUrl(url)`.

### Android (`App_Resources/Android/app.gradle` & `AndroidManifest.xml`)

1. Set `minSdkVersion 31`, `compileSdkVersion 36`, and `manifestPlaceholders` in `App_Resources/Android/app.gradle`:

```groovy
android {
  compileSdkVersion 36
  defaultConfig {
    minSdkVersion 31
    targetSdkVersion 36
    manifestPlaceholders = [
      mwdat_application_id: "0", // Replace with WDC Application ID for production
      mwdat_client_token: "0"    // Replace with WDC Client Token for production
    ]
  }
}
```

2. Add the `<meta-data>` entries and callback `<intent-filter>` in `App_Resources/Android/src/main/AndroidManifest.xml`:

```xml
<meta-data
    android:name="com.meta.wearable.mwdat.APPLICATION_ID"
    android:value="${mwdat_application_id}" />
<meta-data
    android:name="com.meta.wearable.mwdat.CLIENT_TOKEN"
    android:value="${mwdat_client_token}" />
```

## Testing Without Hardware (`MockDeviceKit`)

```ts
glasses.mock.enable({ initiallyRegistered: true, initialPermissionsGranted: true });
const deviceId = await glasses.mock.pairGlasses('rayBanMeta');
glasses.mock.powerOn(deviceId);
glasses.mock.unfold(deviceId);
glasses.mock.don(deviceId);

await glasses.connect({ deviceId });
await glasses.startSpeech();
glasses.mock.simulateSpeech(deviceId, 'take a photo', true, 0.95);
```

## License

Apache-2.0 — see [LICENSE](LICENSE).
