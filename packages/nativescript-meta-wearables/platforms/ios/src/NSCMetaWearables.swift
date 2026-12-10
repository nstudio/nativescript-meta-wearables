import Foundation
import UIKit
import CoreMedia
import CoreVideo
import AVFoundation
import MWDATCore
import MWDATCamera
#if canImport(MWDATMotion)
import MWDATMotion
#endif
#if canImport(MWDATInputs)
import MWDATInputs
#endif
#if canImport(MWDATSpeech)
import MWDATSpeech
#endif
#if canImport(MWDATDisplay)
import MWDATDisplay
#endif
#if canImport(MWDATMockDevice)
import MWDATMockDevice
#endif

@objcMembers
@objc(NSCMetaWearables)
public final class NSCMetaWearables: NSObject, @unchecked Sendable {

    // MARK: - Callbacks (always invoked on DispatchQueue.main)

    /// Generic JSON event callback: (eventName, jsonPayload)
    public var onEvent: (@Sendable (String, String) -> Void)?

    /// High-throughput camera frame callback:
    /// (width, height, timestampMs, format, isCompressed, isCodecConfig, frameData, uiImage)
    public var onCameraFrame: (@Sendable (Int, Int, Double, String, Bool, Bool, Data?, UIImage?) -> Void)?

    /// Synchronized PCM audio frame callback:
    /// (pcmData, sampleRate, channels, presentationTimeUs)
    public var onAudioFrame: (@Sendable (Data, Int, Int, Int64) -> Void)?

    // MARK: - Internal State

    private let lock = NSLock()
    private static let configuredState = AtomicFlag()

    private var coreTokens: [any AnyListenerToken] = []
    private var deviceTokens: [String: any AnyListenerToken] = [:]
    private var sessionTokens: [any AnyListenerToken] = []
    private var cameraTokens: [any AnyListenerToken] = []
    private var photoTokens: [any AnyListenerToken] = []
    private var motionTokens: [any AnyListenerToken] = []
    private var inputsTokens: [any AnyListenerToken] = []
    private var speechTokens: [any AnyListenerToken] = []
    private var displayTokens: [any AnyListenerToken] = []
    private var voiceInvocationTokens: [any AnyListenerToken] = []

    private var session: DeviceSession?
    private var camera: Camera?
    private var activeCameraConfig: (includeBytes: Bool, jpegQuality: CGFloat, frameEncoding: String, isHevc: Bool, audioSampleRate: Int, audioChannels: Int) = (true, 0.8, "raw", false, 16000, 1)

    private var pendingPhotoCallback: (@Sendable (Data?, String?, String?) -> Void)?
    private var pendingHighResPhotoCallback: (@Sendable (Data?, Data?, Double, String?) -> Void)?

    #if canImport(MWDATMotion)
    private var motion: Motion?
    private var motionTask: Task<Void, Never>?
    #endif

    #if canImport(MWDATInputs)
    private var inputs: Inputs?
    private var inputsTask: Task<Void, Never>?
    #endif

    #if canImport(MWDATSpeech)
    private var speech: Speech?
    #endif

    #if canImport(MWDATDisplay)
    private var display: Display?
    #endif

    private var voiceInvocationsStream: VoiceInvocationsStream?
    private var voiceResponseHandles: [String: any ResponseHandle] = [:]

    #if canImport(MWDATMockDevice)
    private var mockDevices: [String: any MockGlasses] = [:]
    #endif

    private var coreObserversStarted = false

    public override init() {
        super.init()
    }

    // MARK: - Helpers

    private func emitEvent(_ name: String, payload: Any) {
        let jsonString: String
        if let str = payload as? String {
            jsonString = str
        } else if JSONSerialization.isValidJSONObject(payload),
                  let data = try? JSONSerialization.data(withJSONObject: payload, options: []),
                  let str = String(data: data, encoding: .utf8) {
            jsonString = str
        } else {
            jsonString = "{}"
        }
        DispatchQueue.main.async { [weak self] in
            self?.onEvent?(name, jsonString)
        }
    }

    private func emitError(domain: String, code: String, message: String) {
        emitEvent("error", payload: [
            "domain": domain,
            "code": code,
            "message": message,
        ])
    }

    private func encodeJson(_ object: Any) -> String {
        guard JSONSerialization.isValidJSONObject(object),
              let data = try? JSONSerialization.data(withJSONObject: object, options: []),
              let str = String(data: data, encoding: .utf8) else {
            return "{}"
        }
        return str
    }

    private func cancelTokens(_ tokens: inout [any AnyListenerToken]) {
        let copy = tokens
        tokens.removeAll()
        if copy.isEmpty { return }
        Task {
            for token in copy {
                await token.cancel()
            }
        }
    }

    // MARK: - Configure & Core Observers

    public func configure() throws {
        if !Self.configuredState.get() {
            do {
                try Wearables.configure()
                Self.configuredState.set(true)
            } catch {
                if error == .alreadyConfigured {
                    Self.configuredState.set(true)
                } else {
                    throw NSError(domain: "NSCMetaWearables.core", code: error.rawValue, userInfo: [NSLocalizedDescriptionKey: error.description])
                }
            }
        }

        startCoreObserversIfNeeded()
    }

    private func startCoreObserversIfNeeded() {
        lock.lock()
        if coreObserversStarted {
            lock.unlock()
            return
        }
        coreObserversStarted = true
        lock.unlock()

        let wearables = Wearables.shared
        let regToken = wearables.addRegistrationStateListener { [weak self] state in
            self?.emitEvent("registrationState", payload: ["state": Self.mapRegistrationState(state)])
        }
        let devToken = wearables.addDevicesListener { [weak self] deviceIds in
            guard let self else { return }
            self.syncDeviceStateListeners(deviceIds: deviceIds)
            let list = self.buildDevicesList()
            self.emitEvent("devicesChanged", payload: list)
        }

        lock.lock()
        coreTokens.append(regToken)
        coreTokens.append(devToken)
        lock.unlock()

        emitEvent("registrationState", payload: ["state": Self.mapRegistrationState(wearables.registrationState)])
        syncDeviceStateListeners(deviceIds: wearables.devices)
    }

    private func syncDeviceStateListeners(deviceIds: [DeviceIdentifier]) {
        let idSet = Set(deviceIds)
        let wearables = Wearables.shared

        var toCancel: [any AnyListenerToken] = []
        lock.lock()
        for (existingId, token) in deviceTokens where !idSet.contains(existingId) {
            toCancel.append(token)
            deviceTokens.removeValue(forKey: existingId)
        }
        lock.unlock()

        if !toCancel.isEmpty {
            Task {
                for token in toCancel { await token.cancel() }
            }
        }

        for id in deviceIds {
            lock.lock()
            let exists = deviceTokens[id] != nil
            lock.unlock()
            if exists { continue }

            guard let device = wearables.deviceForIdentifier(id) else { continue }
            let token = device.addDeviceStateListener { [weak self] state in
                guard let self else { return }
                let dict = Self.serializeDevice(device, state: state)
                self.emitEvent("deviceState", payload: dict)
            }
            lock.lock()
            deviceTokens[id] = token
            lock.unlock()
        }
    }

    // MARK: - URL Handling & Registration

    public func handleUrl(_ urlString: String, completion: @escaping @Sendable (Bool, String?) -> Void) {
        guard let url = URL(string: urlString) else {
            DispatchQueue.main.async { completion(false, "Invalid URL") }
            return
        }
        Task {
            do {
                let handled = try await Wearables.shared.handleUrl(url)
                DispatchQueue.main.async { completion(handled, nil) }
            } catch {
                DispatchQueue.main.async { completion(false, error.localizedDescription) }
            }
        }
    }

    public func getRegistrationState() -> String {
        return Self.mapRegistrationState(Wearables.shared.registrationState)
    }

    public func startRegistration(_ completion: @escaping @Sendable (String?) -> Void) {
        Task {
            do {
                try await Wearables.shared.startRegistration()
                DispatchQueue.main.async { completion(nil) }
            } catch {
                DispatchQueue.main.async { completion(error.localizedDescription) }
            }
        }
    }

    public func startUnregistration(_ completion: @escaping @Sendable (String?) -> Void) {
        Task {
            do {
                try await Wearables.shared.startUnregistration()
                DispatchQueue.main.async { completion(nil) }
            } catch {
                DispatchQueue.main.async { completion(error.localizedDescription) }
            }
        }
    }

    public func openFirmwareUpdate(_ completion: @escaping @Sendable (String?) -> Void) {
        Task {
            do {
                try await Wearables.shared.openFirmwareUpdate()
                DispatchQueue.main.async { completion(nil) }
            } catch {
                DispatchQueue.main.async { completion(error.localizedDescription) }
            }
        }
    }

    public func openDATGlassesAppUpdate(_ completion: @escaping @Sendable (String?) -> Void) {
        Task {
            do {
                try await Wearables.shared.openDATGlassesAppUpdate()
                DispatchQueue.main.async { completion(nil) }
            } catch {
                DispatchQueue.main.async { completion(error.localizedDescription) }
            }
        }
    }

    // MARK: - Devices

    private func buildDevicesList() -> [[String: Any]] {
        let wearables = Wearables.shared
        return wearables.devices.compactMap { id -> [String: Any]? in
            guard let device = wearables.deviceForIdentifier(id) else { return nil }
            return Self.serializeDevice(device, state: nil)
        }
    }

    public func getDevicesJson() -> String {
        return encodeJson(buildDevicesList())
    }

    public func getDeviceJson(_ deviceId: String) -> String? {
        guard let device = Wearables.shared.deviceForIdentifier(deviceId) else { return nil }
        return encodeJson(Self.serializeDevice(device, state: nil))
    }

    public func getConnectedDeviceJson() -> String? {
        lock.lock()
        let activeSession = session
        lock.unlock()
        guard let device = activeSession?.device else { return nil }
        return encodeJson(Self.serializeDevice(device, state: nil))
    }

    // MARK: - Permissions

    public func checkPermission(_ permissionName: String, completion: @escaping @Sendable (String?, String?) -> Void) {
        guard let perm = Self.parsePermission(permissionName) else {
            DispatchQueue.main.async { completion(nil, "Unknown permission: \(permissionName)") }
            return
        }
        Task {
            do {
                let status = try await Wearables.shared.checkPermissionStatus(perm)
                DispatchQueue.main.async { completion(Self.mapPermissionStatus(status), nil) }
            } catch {
                DispatchQueue.main.async { completion(nil, error.localizedDescription) }
            }
        }
    }

    public func requestPermission(_ permissionName: String, completion: @escaping @Sendable (String?, String?) -> Void) {
        guard let perm = Self.parsePermission(permissionName) else {
            DispatchQueue.main.async { completion(nil, "Unknown permission: \(permissionName)") }
            return
        }
        Task {
            do {
                let status = try await Wearables.shared.requestPermission(perm)
                DispatchQueue.main.async { completion(Self.mapPermissionStatus(status), nil) }
            } catch {
                DispatchQueue.main.async { completion(nil, error.localizedDescription) }
            }
        }
    }

    // MARK: - Session Connect / Lifecycle

    public func connect(
        deviceId: String?,
        requireDisplay: Bool,
        timeoutMs: Int,
        completion: @escaping @Sendable (String?, String?) -> Void
    ) {
        let cb = UncheckedSendable(completion)
        Task { [weak self] in
            guard let self else { return }
            let wearables = Wearables.shared

            // Resolve selector synchronously when possible to avoid AutoDeviceSelector race.
            let selector: any DeviceSelector
            if let deviceId = deviceId, !deviceId.isEmpty {
                selector = SpecificDeviceSelector(device: deviceId)
            } else {
                let matchingId = wearables.devices.first { id in
                    guard let dev = wearables.deviceForIdentifier(id) else { return false }
                    return !requireDisplay || dev.supportsDisplay()
                }
                if let matchingId {
                    selector = SpecificDeviceSelector(device: matchingId)
                } else {
                    let auto = requireDisplay
                        ? AutoDeviceSelector(wearables: wearables, filter: { $0.supportsDisplay() })
                        : AutoDeviceSelector(wearables: wearables)
                    selector = auto
                }
            }

            let createdSession: DeviceSession
            do {
                createdSession = try wearables.createSession(deviceSelector: selector)
            } catch {
                DispatchQueue.main.async { cb.value(nil, error.localizedDescription) }
                return
            }

            let previous = self.lock.withLock { () -> DeviceSession? in
                let prev = self.session
                self.session = createdSession
                return prev
            }
            previous?.stop()

            let finishState = CompletionBox()

            let stateToken = createdSession.statePublisher.listen { [weak self] state in
                guard let self else { return }
                let stateStr = Self.mapSessionState(state)
                self.emitEvent("sessionState", payload: ["state": stateStr])

                if state == .started {
                    if finishState.tryFinish() {
                        let devJson = createdSession.device.map { self.encodeJson(Self.serializeDevice($0, state: nil)) }
                        DispatchQueue.main.async { cb.value(devJson, nil) }
                    }
                } else if state == .stopped {
                    if finishState.tryFinish() {
                        DispatchQueue.main.async { cb.value(nil, "Session stopped before reaching started state.") }
                    }
                }
            }

            let errorToken = createdSession.errorPublisher.listen { [weak self] err in
                guard let self else { return }
                self.emitError(domain: "session", code: "\(err)", message: err.description)
                if finishState.tryFinish() {
                    DispatchQueue.main.async { cb.value(nil, err.description) }
                }
            }

            self.lock.withLock {
                self.cancelTokens(&self.sessionTokens)
                self.sessionTokens = [stateToken, errorToken]
            }

            do {
                try createdSession.start()
            } catch {
                let message = (error as? any DatError)?.description ?? error.localizedDescription
                if finishState.tryFinish() {
                    DispatchQueue.main.async { cb.value(nil, message) }
                }
                return
            }

            if timeoutMs > 0 {
                let ns = UInt64(timeoutMs) * 1_000_000
                try? await Task.sleep(nanoseconds: ns)
                if finishState.tryFinish() {
                    DispatchQueue.main.async { cb.value(nil, "Timed out waiting for glasses session to start.") }
                }
            }
        }
    }

    public func pauseSession() {
        lock.lock()
        let activeSession = session
        lock.unlock()
        activeSession?.pause()
    }

    public func resumeSession() {
        lock.lock()
        let activeSession = session
        lock.unlock()
        activeSession?.resume()
    }

    public func disconnect() {
        stopCamera()
        stopMotion()
        stopInputs()
        stopSpeech()
        stopDisplay()

        lock.lock()
        let activeSession = session
        session = nil
        cancelTokens(&sessionTokens)
        lock.unlock()

        activeSession?.stop()
    }

    // MARK: - Camera & Audio Streaming

    public func startCamera(
        resolution: String,
        frameRate: Int,
        codec: String,
        audioEnabled: Bool,
        audioSampleRate: Int,
        audioChannels: Int,
        includeFrameBytes: Bool,
        jpegQuality: Double,
        frameEncoding: String
    ) throws {
        lock.lock()
        let activeSession = session
        lock.unlock()

        guard let activeSession else {
            throw NSError(domain: "NSCMetaWearables.camera", code: 1, userInfo: [NSLocalizedDescriptionKey: "No active device session. Call connect() first."])
        }

        // Detach any existing camera before re-attaching
        stopCamera()

        let streamRes: StreamingResolution
        switch resolution {
        case "high": streamRes = .high
        case "low": streamRes = .low
        default: streamRes = .medium
        }

        let isHevc = (codec == "hevc")
        let videoCodec: MWDATCamera.VideoCodec = isHevc ? .hvc1 : .raw
        let audioCodec: MWDATCamera.AudioCodec?
        if audioEnabled {
            let sr: AudioSampleRate
            switch audioSampleRate {
            case 44100: sr = .rate44100
            case 48000: sr = .rate48000
            default: sr = .rate16000
            }
            audioCodec = .pcm(sampleRate: sr, numberOfChannels: UInt32(max(1, audioChannels)))
        } else {
            audioCodec = nil
        }

        let config = StreamConfiguration(
            videoCodec: videoCodec,
            audioCodec: audioCodec,
            resolution: streamRes,
            frameRate: UInt(max(2, frameRate))
        )

        let addedCamera: Camera?
        do {
            addedCamera = try activeSession.addCamera(config: config)
        } catch {
            throw NSError(domain: "NSCMetaWearables.camera", code: 2, userInfo: [NSLocalizedDescriptionKey: error.description])
        }

        guard let cam = addedCamera else {
            throw NSError(domain: "NSCMetaWearables.camera", code: 3, userInfo: [NSLocalizedDescriptionKey: "Session is not in started state; cannot attach camera."])
        }

        lock.lock()
        self.camera = cam
        self.activeCameraConfig = (includeFrameBytes, CGFloat(jpegQuality), frameEncoding, isHevc, audioSampleRate, audioChannels)
        lock.unlock()

        let camStateToken = cam.statePublisher.listen { [weak self] state in
            self?.emitEvent("cameraState", payload: ["state": Self.mapCameraState(state)])
        }

        let stream: MWDATCamera.Stream = cam.stream

        let streamStateToken = stream.statePublisher.listen { [weak self] state in
            self?.emitEvent("streamState", payload: ["state": Self.mapStreamState(state)])
        }

        let streamErrorToken = stream.errorPublisher.listen { [weak self] err in
            self?.emitError(domain: "stream", code: "\(err)", message: err.description)
            if case .photoCaptureFailed = err {
                self?.resolvePendingPhoto(data: nil, format: nil, error: err.description)
            }
        }

        let photoToken = stream.photoDataPublisher.listen { [weak self] photoData in
            let fmt = (photoData.format == .heic) ? "heic" : "jpeg"
            self?.resolvePendingPhoto(data: photoData.data, format: fmt, error: nil)
        }

        let videoToken = stream.videoFramePublisher.listen { [weak self] videoFrame in
            guard let self else { return }
            self.handleVideoFrame(videoFrame)
        }

        var tokens: [any AnyListenerToken] = [camStateToken, streamStateToken, streamErrorToken, photoToken, videoToken]

        if audioEnabled {
            let audioToken = stream.audioFramePublisher.listen { [weak self] audioFrame in
                guard let self else { return }
                self.handleAudioFrame(audioFrame)
            }
            tokens.append(audioToken)
        }

        lock.lock()
        self.cameraTokens = tokens
        lock.unlock()

        stream.start()
    }

    private func handleVideoFrame(_ videoFrame: VideoFrame) {
        lock.lock()
        let cfg = activeCameraConfig
        lock.unlock()

        let sampleBuffer = videoFrame.sampleBuffer
        let pts = CMSampleBufferGetPresentationTimeStamp(sampleBuffer)
        let timestampMs = pts.isNumeric ? (CMTimeGetSeconds(pts) * 1000.0) : (Date().timeIntervalSince1970 * 1000.0)

        var width = 0
        var height = 0
        var format = "unknown"
        var data: Data? = nil
        var uiImage: UIImage? = nil
        let isCompressed = cfg.isHevc
        let isCodecConfig = false

        if isCompressed {
            format = "hevc"
            if let formatDesc = CMSampleBufferGetFormatDescription(sampleBuffer) {
                let dims = CMVideoFormatDescriptionGetDimensions(formatDesc)
                width = Int(dims.width)
                height = Int(dims.height)
            }
            if cfg.includeBytes, let blockBuffer = CMSampleBufferGetDataBuffer(sampleBuffer) {
                var length = 0
                var dataPointer: UnsafeMutablePointer<Int8>?
                if CMBlockBufferGetDataPointer(blockBuffer, atOffset: 0, lengthAtOffsetOut: nil, totalLengthOut: &length, dataPointerOut: &dataPointer) == kCMBlockBufferNoErr,
                   let ptr = dataPointer, length > 0 {
                    data = Data(bytes: ptr, count: length)
                }
            }
        } else {
            if let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) {
                width = CVPixelBufferGetWidth(pixelBuffer)
                height = CVPixelBufferGetHeight(pixelBuffer)

                if cfg.frameEncoding == "jpeg" {
                    format = "jpeg"
                    let img = videoFrame.makeUIImage()
                    uiImage = img
                    if cfg.includeBytes, let img {
                        data = img.jpegData(compressionQuality: cfg.jpegQuality)
                    }
                } else {
                    format = "bgra"
                    if cfg.includeBytes {
                        CVPixelBufferLockBaseAddress(pixelBuffer, .readOnly)
                        if let base = CVPixelBufferGetBaseAddress(pixelBuffer) {
                            let bytesPerRow = CVPixelBufferGetBytesPerRow(pixelBuffer)
                            let total = bytesPerRow * height
                            if total > 0 {
                                data = Data(bytes: base, count: total)
                            }
                        }
                        CVPixelBufferUnlockBaseAddress(pixelBuffer, .readOnly)
                    }
                    uiImage = videoFrame.makeUIImage()
                }
            } else {
                let img = videoFrame.makeUIImage()
                uiImage = img
                if let img {
                    width = Int(img.size.width * img.scale)
                    height = Int(img.size.height * img.scale)
                    if cfg.includeBytes {
                        format = "jpeg"
                        data = img.jpegData(compressionQuality: cfg.jpegQuality)
                    }
                }
            }
        }

        let capturedData = data
        let capturedImage = uiImage
        let capturedWidth = width
        let capturedHeight = height
        let capturedFormat = format

        DispatchQueue.main.async { [weak self] in
            self?.onCameraFrame?(
                capturedWidth,
                capturedHeight,
                timestampMs,
                capturedFormat,
                isCompressed,
                isCodecConfig,
                capturedData,
                capturedImage
            )
        }
    }

    private func handleAudioFrame(_ audioFrame: AudioFrame) {
        lock.lock()
        let cfg = activeCameraConfig
        lock.unlock()

        let pcmBuffer = audioFrame.pcmBuffer
        let frameLength = Int(pcmBuffer.frameLength)
        let channels = Int(pcmBuffer.format.channelCount)
        let sampleRate = Int(pcmBuffer.format.sampleRate)
        let pts = audioFrame.presentationTimeStamp
        let ptsUs: Int64 = pts.isNumeric ? Int64(CMTimeGetSeconds(pts) * 1_000_000.0) : 0

        var bytes = Data()
        if let int16Ptr = pcmBuffer.int16ChannelData {
            let count = frameLength * max(1, channels) * MemoryLayout<Int16>.size
            bytes = Data(bytes: int16Ptr[0], count: count)
        } else if let floatPtr = pcmBuffer.floatChannelData {
            let count = frameLength * max(1, channels) * MemoryLayout<Float>.size
            bytes = Data(bytes: floatPtr[0], count: count)
        }

        let outData = bytes
        let outRate = sampleRate > 0 ? sampleRate : cfg.audioSampleRate
        let outChannels = channels > 0 ? channels : cfg.audioChannels

        DispatchQueue.main.async { [weak self] in
            self?.onAudioFrame?(outData, outRate, outChannels, ptsUs)
        }
    }

    public func stopCamera() {
        lock.lock()
        let cam = camera
        camera = nil
        cancelTokens(&cameraTokens)
        cancelTokens(&photoTokens)
        lock.unlock()

        cam?.stop()
        resolvePendingPhoto(data: nil, format: nil, error: "Camera stopped before photo capture completed.")
    }

    public func capturePhoto(format: String, completion: @escaping @Sendable (Data?, String?, String?) -> Void) {
        lock.lock()
        guard let cam = camera else {
            lock.unlock()
            DispatchQueue.main.async { completion(nil, nil, "Camera stream is not active.") }
            return
        }
        if pendingPhotoCallback != nil {
            lock.unlock()
            DispatchQueue.main.async { completion(nil, nil, "A photo capture is already in progress.") }
            return
        }
        pendingPhotoCallback = completion
        lock.unlock()

        let captureFormat: PhotoCaptureFormat = (format == "heic") ? .heic : .jpeg
        let started = cam.stream.capturePhoto(format: captureFormat)
        if !started {
            resolvePendingPhoto(data: nil, format: nil, error: "Could not start photo capture; ensure camera stream is active.")
        }
    }

    private func resolvePendingPhoto(data: Data?, format: String?, error: String?) {
        lock.lock()
        let cb = pendingPhotoCallback
        pendingPhotoCallback = nil
        lock.unlock()

        guard let cb else { return }
        DispatchQueue.main.async { cb(data, format, error) }
    }

    // MARK: - Standalone High-Res Photo Capture

    public func captureHighResPhoto(
        resolution: String,
        quality: String,
        completion: @escaping @Sendable (Data?, Data?, Double, String?) -> Void
    ) {
        lock.lock()
        let activeSession = session
        var cam = camera
        lock.unlock()

        guard let activeSession else {
            DispatchQueue.main.async { completion(nil, nil, 0, "No active device session. Call connect() first.") }
            return
        }

        // Stop any active stream since Stream and Photo compete for camera hardware.
        if let existingCam = cam {
            existingCam.stream.stop()
        } else {
            do {
                cam = try activeSession.addCamera(config: StreamConfiguration())
                lock.lock()
                camera = cam
                lock.unlock()
            } catch {
                DispatchQueue.main.async { completion(nil, nil, 0, error.description) }
                return
            }
        }

        guard let activeCam = cam else {
            DispatchQueue.main.async { completion(nil, nil, 0, "Session is not in started state.") }
            return
        }

        lock.lock()
        if pendingHighResPhotoCallback != nil {
            lock.unlock()
            DispatchQueue.main.async { completion(nil, nil, 0, "A high-res photo capture is already in progress.") }
            return
        }
        pendingHighResPhotoCallback = completion
        cancelTokens(&photoTokens)
        lock.unlock()

        let photo = activeCam.photo
        let photoRes: PhotoResolution
        switch resolution {
        case "small": photoRes = .small
        case "large": photoRes = .large
        case "full": photoRes = .full
        default: photoRes = .medium
        }

        let photoQual: PhotoQuality
        switch quality {
        case "low": photoQual = .low
        case "high": photoQual = .high
        default: photoQual = .medium
        }

        let triggerOnce = CompletionBox()

        let stateToken = photo.statePublisher.listen { state in
            if state == .started && triggerOnce.tryFinish() {
                photo.capturePhoto(resolution: photoRes, quality: photoQual)
            }
        }

        let progressToken = photo.transferProgressPublisher.listen { [weak self] progress in
            self?.emitEvent("photoProgress", payload: [
                "bytesReceived": progress.bytesReceived,
                "totalBytes": progress.totalBytes,
                "fraction": progress.fraction,
            ])
        }

        let dataToken = photo.photoDataPublisher.listen { [weak self] capture in
            self?.resolvePendingHighResPhoto(
                data: capture.imageData,
                metadata: capture.metadata,
                timestampMs: capture.timestamp.timeIntervalSince1970 * 1000.0,
                error: nil
            )
            photo.stop()
        }

        let errToken = photo.errorPublisher.listen { [weak self] err in
            self?.emitError(domain: "photo", code: "\(err)", message: err.description)
            self?.resolvePendingHighResPhoto(data: nil, metadata: nil, timestampMs: 0, error: err.description)
            photo.stop()
        }

        lock.lock()
        photoTokens = [stateToken, progressToken, dataToken, errToken]
        lock.unlock()

        photo.start()
    }

    private func resolvePendingHighResPhoto(data: Data?, metadata: Data?, timestampMs: Double, error: String?) {
        lock.lock()
        let cb = pendingHighResPhotoCallback
        pendingHighResPhotoCallback = nil
        cancelTokens(&photoTokens)
        lock.unlock()

        guard let cb else { return }
        DispatchQueue.main.async { cb(data, metadata, timestampMs, error) }
    }

    // MARK: - Motion

    public func startMotion(samplingRate: Int) throws {
        #if canImport(MWDATMotion)
        lock.lock()
        let activeSession = session
        lock.unlock()

        guard let activeSession else {
            throw NSError(domain: "NSCMetaWearables.motion", code: 1, userInfo: [NSLocalizedDescriptionKey: "No active device session. Call connect() first."])
        }

        stopMotion()

        let rate: MotionSamplingRate
        switch samplingRate {
        case 5: rate = .hz5
        case 15: rate = .hz15
        case 24: rate = .hz24
        case 30: rate = .hz30
        case 60: rate = .hz60
        default: rate = .hz10
        }

        let addedMotion: Motion?
        do {
            addedMotion = try activeSession.addMotion(configuration: MotionConfiguration(samplingRate: rate))
        } catch {
            throw NSError(domain: "NSCMetaWearables.motion", code: 2, userInfo: [NSLocalizedDescriptionKey: error.description])
        }

        guard let m = addedMotion else {
            throw NSError(domain: "NSCMetaWearables.motion", code: 3, userInfo: [NSLocalizedDescriptionKey: "Session is not started; cannot attach motion."])
        }

        let stateToken = m.statePublisher.listen { [weak self] state in
            self?.emitEvent("motionState", payload: ["state": Self.mapMotionState(state)])
        }

        let errorToken = m.errorPublisher.listen { [weak self] err in
            self?.emitError(domain: "motion", code: "\(err)", message: err.description)
        }

        let sampleTask = Task { [weak self] in
            for await sample in m.samples {
                if Task.isCancelled { break }
                guard let self else { break }
                var dict: [String: Any] = [
                    "timestampNs": sample.timestampNs,
                    "source": Self.mapMotionSource(sample.source),
                ]
                if let acc = sample.accelerometer {
                    dict["accelerometer"] = ["x": acc.x, "y": acc.y, "z": acc.z]
                }
                if let gyro = sample.gyroscope {
                    dict["gyroscope"] = ["x": gyro.x, "y": gyro.y, "z": gyro.z]
                }
                if let mag = sample.magnetometer {
                    dict["magnetometer"] = ["x": mag.x, "y": mag.y, "z": mag.z]
                }
                if let ori = sample.orientation {
                    dict["orientation"] = ["x": ori.x, "y": ori.y, "z": ori.z, "w": ori.w]
                }
                self.emitEvent("motion", payload: dict)
            }
        }

        lock.lock()
        motion = m
        motionTokens = [stateToken, errorToken]
        motionTask = sampleTask
        lock.unlock()

        m.start()
        #else
        throw NSError(domain: "NSCMetaWearables.motion", code: 99, userInfo: [NSLocalizedDescriptionKey: "MWDATMotion is not linked in this build."])
        #endif
    }

    public func stopMotion() {
        #if canImport(MWDATMotion)
        lock.lock()
        let activeSession = session
        let activeMotion = motion
        let task = motionTask
        motion = nil
        motionTask = nil
        cancelTokens(&motionTokens)
        lock.unlock()

        task?.cancel()
        activeMotion?.stop()
        if activeMotion != nil {
            try? activeSession?.removeMotion()
        }
        #endif
    }

    // MARK: - Inputs

    public func startInputs(sources: [String], consumeBack: Bool) throws {
        #if canImport(MWDATInputs)
        lock.lock()
        let activeSession = session
        lock.unlock()

        guard let activeSession else {
            throw NSError(domain: "NSCMetaWearables.inputs", code: 1, userInfo: [NSLocalizedDescriptionKey: "No active device session. Call connect() first."])
        }

        stopInputs()

        var mappedSources = Set<MWDATInputs.InputSource>()
        for s in sources {
            switch s {
            case "captouch": mappedSources.insert(.captouch)
            case "neuralBand": mappedSources.insert(.neuralBand)
            case "captureButton": mappedSources.insert(.captureButton)
            case "actionButton": mappedSources.insert(.actionButton)
            case "neuralBandDrag": mappedSources.insert(.neuralBandDrag)
            default: break
            }
        }
        let config = mappedSources.isEmpty
            ? InputsConfiguration(consumeBack: consumeBack)
            : InputsConfiguration(sources: mappedSources, consumeBack: consumeBack)

        let addedInputs: Inputs?
        do {
            addedInputs = try activeSession.addInputs(configuration: config)
        } catch {
            throw NSError(domain: "NSCMetaWearables.inputs", code: 2, userInfo: [NSLocalizedDescriptionKey: error.description])
        }

        guard let inp = addedInputs else {
            throw NSError(domain: "NSCMetaWearables.inputs", code: 3, userInfo: [NSLocalizedDescriptionKey: "Session is not started; cannot attach inputs."])
        }

        let stateToken = inp.statePublisher.listen { [weak self] state in
            self?.emitEvent("inputsState", payload: ["state": Self.mapInputsState(state)])
        }

        let errorToken = inp.errorPublisher.listen { [weak self] err in
            self?.emitError(domain: "inputs", code: "\(err)", message: err.description)
        }

        let eventTask = Task { [weak self] in
            for await event in inp.events {
                if Task.isCancelled { break }
                guard let self else { break }
                self.emitEvent("input", payload: Self.serializeInputEvent(event))
            }
        }

        lock.lock()
        inputs = inp
        inputsTokens = [stateToken, errorToken]
        inputsTask = eventTask
        lock.unlock()
        #else
        throw NSError(domain: "NSCMetaWearables.inputs", code: 99, userInfo: [NSLocalizedDescriptionKey: "MWDATInputs is not linked in this build."])
        #endif
    }

    public func stopInputs() {
        #if canImport(MWDATInputs)
        lock.lock()
        let activeSession = session
        let activeInputs = inputs
        let task = inputsTask
        inputs = nil
        inputsTask = nil
        cancelTokens(&inputsTokens)
        lock.unlock()

        task?.cancel()
        if activeInputs != nil {
            try? activeSession?.removeInputs()
        }
        #endif
    }

    // MARK: - Speech

    public func startSpeech() throws {
        #if canImport(MWDATSpeech)
        lock.lock()
        let activeSession = session
        lock.unlock()

        guard let activeSession else {
            throw NSError(domain: "NSCMetaWearables.speech", code: 1, userInfo: [NSLocalizedDescriptionKey: "No active device session. Call connect() first."])
        }

        stopSpeech()

        let addedSpeech: Speech?
        do {
            addedSpeech = try activeSession.addSpeech()
        } catch {
            throw NSError(domain: "NSCMetaWearables.speech", code: 2, userInfo: [NSLocalizedDescriptionKey: error.description])
        }

        guard let sp = addedSpeech else {
            throw NSError(domain: "NSCMetaWearables.speech", code: 3, userInfo: [NSLocalizedDescriptionKey: "Session is not started; cannot attach speech."])
        }

        let stateToken = sp.statePublisher.listen { [weak self] state in
            self?.emitEvent("speechState", payload: ["state": Self.mapSpeechState(state)])
        }

        let localeToken = sp.localePublisher.listen { [weak self] locale in
            self?.emitEvent("speechLocale", payload: ["locale": locale])
        }

        let errorToken = sp.errorPublisher.listen { [weak self] err in
            self?.emitError(domain: "speech", code: "\(err)", message: err.description)
        }

        let transToken = sp.transcriptionPublisher.listen { [weak self] result in
            self?.emitEvent("speech", payload: [
                "text": result.text,
                "isFinal": result.isFinal,
                "confidence": result.confidence,
            ])
        }

        lock.lock()
        speech = sp
        speechTokens = [stateToken, localeToken, errorToken, transToken]
        lock.unlock()

        sp.start()
        #else
        throw NSError(domain: "NSCMetaWearables.speech", code: 99, userInfo: [NSLocalizedDescriptionKey: "MWDATSpeech is not linked in this build."])
        #endif
    }

    public func stopSpeech() {
        #if canImport(MWDATSpeech)
        lock.lock()
        let activeSession = session
        let activeSpeech = speech
        speech = nil
        cancelTokens(&speechTokens)
        lock.unlock()

        activeSpeech?.stop()
        if activeSpeech != nil {
            try? activeSession?.removeSpeech()
        }
        #endif
    }

    // MARK: - Voice Invocations (MWDATCore, @MainActor)

    public func startVoiceInvocations(deviceId: String?, completion: @escaping @Sendable (String?) -> Void) {
        Task { @MainActor [weak self] in
            guard let self else { return }
            let targetDeviceId = deviceId ?? Wearables.shared.devices.first
            guard let targetDeviceId else {
                completion("No paired device available for voice invocations.")
                return
            }

            do {
                let stream: VoiceInvocationsStream
                if let existing = self.voiceInvocationsStream {
                    stream = existing
                } else {
                    stream = try VoiceInvocationsStream(wearables: Wearables.shared)
                    self.voiceInvocationsStream = stream

                    let invToken = stream.invocationsPublisher.listen { [weak self] invocation in
                        guard let self else { return }
                        if let launch = invocation as? LaunchApp {
                            let id = UUID().uuidString
                            self.lock.lock()
                            self.voiceResponseHandles[id] = launch.responseHandle
                            self.lock.unlock()
                            self.emitEvent("voiceInvocation", payload: [
                                "id": id,
                                "type": "launchApp",
                                "deviceId": launch.deviceIdentifier,
                            ])
                        }
                    }

                    let errToken = stream.errorPublisher.listen { [weak self] err in
                        self?.emitError(domain: "voiceInvocation", code: "\(err)", message: err.description)
                    }

                    self.lock.withLock {
                        self.voiceInvocationTokens = [invToken, errToken]
                    }
                }

                try stream.start(deviceIdentifier: targetDeviceId)
                completion(nil)
            } catch {
                completion(error.localizedDescription)
            }
        }
    }

    public func stopVoiceInvocations() {
        Task { @MainActor [weak self] in
            guard let self else { return }
            self.voiceInvocationsStream?.stop()
            self.voiceInvocationsStream = nil
            self.lock.withLock {
                self.cancelTokens(&self.voiceInvocationTokens)
                self.voiceResponseHandles.removeAll()
            }
        }
    }

    public func respondToVoiceInvocation(
        invocationId: String,
        success: Bool,
        actionOutput: String?,
        completion: @escaping @Sendable (Bool) -> Void
    ) {
        lock.lock()
        let handle = voiceResponseHandles.removeValue(forKey: invocationId)
        lock.unlock()

        guard let handle else {
            DispatchQueue.main.async { completion(false) }
            return
        }

        Task {
            let delivered = success
                ? await handle.sendSuccess(actionOutput: actionOutput)
                : await handle.sendFailure(actionOutput: actionOutput)
            DispatchQueue.main.async { completion(delivered) }
        }
    }

    // MARK: - Display (Meta Ray-Ban Display)

    public func startDisplay() throws {
        #if canImport(MWDATDisplay)
        lock.lock()
        let activeSession = session
        lock.unlock()

        guard let activeSession else {
            throw NSError(domain: "NSCMetaWearables.display", code: 1, userInfo: [NSLocalizedDescriptionKey: "No active device session. Call connect() first."])
        }

        stopDisplay()

        let disp: Display
        do {
            disp = try activeSession.addDisplay()
        } catch {
            throw NSError(domain: "NSCMetaWearables.display", code: 2, userInfo: [NSLocalizedDescriptionKey: error.description])
        }

        let stateToken = disp.statePublisher.listen { [weak self] state in
            self?.emitEvent("displayState", payload: ["state": Self.mapDisplayState(state)])
        }

        disp.onPlaybackEvent = { [weak self] evt in
            self?.emitEvent("displayVideoEvent", payload: [
                "type": "\(evt.type)",
                "errorType": "\(evt.errorType)",
            ])
        }

        lock.lock()
        display = disp
        displayTokens = [stateToken]
        lock.unlock()

        disp.start()
        #else
        throw NSError(domain: "NSCMetaWearables.display", code: 99, userInfo: [NSLocalizedDescriptionKey: "MWDATDisplay is not linked in this build."])
        #endif
    }

    public func stopDisplay() {
        #if canImport(MWDATDisplay)
        lock.lock()
        let disp = display
        display = nil
        cancelTokens(&displayTokens)
        lock.unlock()

        disp?.stop()
        #endif
    }

    public func sendDisplayViewJson(_ jsonString: String, completion: @escaping @Sendable (String?) -> Void) {
        #if canImport(MWDATDisplay)
        lock.lock()
        let disp = display
        lock.unlock()

        guard let disp else {
            DispatchQueue.main.async { completion("Display capability is not active.") }
            return
        }

        guard let data = jsonString.data(using: .utf8),
              let dict = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
            DispatchQueue.main.async { completion("Invalid Display view JSON.") }
            return
        }

        let rootBox = buildDisplayFlexBox(dict)
        Task {
            do {
                try await disp.send(rootBox)
                DispatchQueue.main.async { completion(nil) }
            } catch {
                DispatchQueue.main.async { completion(error.localizedDescription) }
            }
        }
        #else
        DispatchQueue.main.async { completion("MWDATDisplay is not linked in this build.") }
        #endif
    }

    public func clearDisplay(_ completion: @escaping @Sendable (String?) -> Void) {
        #if canImport(MWDATDisplay)
        lock.lock()
        let disp = display
        lock.unlock()
        guard let disp else {
            DispatchQueue.main.async { completion(nil) }
            return
        }
        Task {
            do {
                try await disp.clearDisplay()
                DispatchQueue.main.async { completion(nil) }
            } catch {
                DispatchQueue.main.async { completion(error.localizedDescription) }
            }
        }
        #else
        DispatchQueue.main.async { completion("MWDATDisplay is not linked in this build.") }
        #endif
    }

    public func playDisplayVideo(_ urlString: String, completion: @escaping @Sendable (String?) -> Void) {
        #if canImport(MWDATDisplay)
        lock.lock()
        let disp = display
        lock.unlock()
        guard let disp else {
            DispatchQueue.main.async { completion("Display capability is not active.") }
            return
        }
        let player = VideoPlayer(provider: .uri(urlString), codec: .mp4)
        Task {
            do {
                try await disp.send(player)
                DispatchQueue.main.async { completion(nil) }
            } catch {
                DispatchQueue.main.async { completion(error.localizedDescription) }
            }
        }
        #else
        DispatchQueue.main.async { completion("MWDATDisplay is not linked in this build.") }
        #endif
    }

    public func stopDisplayVideo(_ completion: @escaping @Sendable () -> Void) {
        #if canImport(MWDATDisplay)
        lock.lock()
        let disp = display
        lock.unlock()
        guard let disp else {
            DispatchQueue.main.async { completion() }
            return
        }
        Task {
            await disp.sendVideoStop()
            DispatchQueue.main.async { completion() }
        }
        #else
        DispatchQueue.main.async { completion() }
        #endif
    }

    #if canImport(MWDATDisplay)
    private func buildDisplayFlexBox(_ dict: [String: Any]) -> FlexBox {
        let direction: Direction = (dict["direction"] as? String) == "row" ? .row : .column
        let spacing = CGFloat((dict["gap"] as? NSNumber)?.doubleValue ?? 0)
        let paddingVal = (dict["padding"] as? NSNumber)?.doubleValue
        let padding: MWDATDisplay.EdgeInsets? = paddingVal.map { MWDATDisplay.EdgeInsets(all: CGFloat($0)) }
        let bg: Background = (dict["background"] as? String) == "card" ? .card : .none

        let rawChildren = (dict["children"] as? [[String: Any]]) ?? []
        let children: [any ViewComponent] = rawChildren.compactMap { child in
            let type = child["type"] as? String
            switch type {
            case "text":
                let content = (child["text"] as? String) ?? ""
                let style: TextStyle = {
                    switch child["style"] as? String {
                    case "heading": return .heading
                    case "meta", "caption": return .meta
                    default: return .body
                    }
                }()
                let color: TextColor = (child["color"] as? String) == "secondary" ? .secondary : .primary
                return MWDATDisplay.Text(content, style: style, color: color)
            case "button":
                let id = (child["id"] as? String) ?? UUID().uuidString
                let label = (child["label"] as? String) ?? ""
                let style: ButtonStyle = {
                    switch child["style"] as? String {
                    case "secondary": return .secondary
                    case "outline": return .outline
                    default: return .primary
                    }
                }()
                return MWDATDisplay.Button(label: label, style: style) { [weak self] in
                    self?.emitEvent("displayAction", payload: ["id": id])
                }
            case "image":
                if let uri = child["uri"] as? String {
                    return MWDATDisplay.Image(uri: uri)
                }
                return nil
            case "flexBox":
                return self.buildDisplayFlexBox(child)
            default:
                return nil
            }
        }

        var box = FlexBox(direction: direction, spacing: spacing, padding: padding) {
            for child in children {
                child
            }
        }
        if bg != .none {
            box = box.background(bg)
        }
        if let boxId = dict["id"] as? String {
            box = box.onTap { [weak self] in
                self?.emitEvent("displayAction", payload: ["id": boxId])
            }
        }
        return box
    }
    #endif

    // MARK: - MockDeviceKit

    public func mockIsEnabled() -> Bool {
        #if canImport(MWDATMockDevice)
        return MockDeviceKit.shared.isEnabled
        #else
        return false
        #endif
    }

    public func mockEnable(initiallyRegistered: Bool, initialPermissionsGranted: Bool) {
        #if canImport(MWDATMockDevice)
        startCoreObserversIfNeeded()
        MockDeviceKit.shared.enable(
            config: MockDeviceKitConfig(
                initiallyRegistered: initiallyRegistered,
                initialPermissionsGranted: initialPermissionsGranted
            )
        )
        #endif
    }

    public func mockDisable(_ completion: @escaping @Sendable () -> Void) {
        #if canImport(MWDATMockDevice)
        Task { [weak self] in
            await MockDeviceKit.shared.disable()
            self?.lock.withLock {
                self?.mockDevices.removeAll()
            }
            DispatchQueue.main.async { completion() }
        }
        #else
        DispatchQueue.main.async { completion() }
        #endif
    }

    public func mockPairGlasses(model: String, completion: @escaping @Sendable (String?, String?) -> Void) {
        #if canImport(MWDATMockDevice)
        let glassesModel: GlassesModel
        switch model {
        case "oakleyMetaHSTN": glassesModel = .oakleyMetaHSTN
        case "oakleyMetaVanguard": glassesModel = .oakleyMetaVanguard
        case "rayBanMetaOptics": glassesModel = .rayBanMetaOptics
        case "metaGlasses": glassesModel = .metaGlasses
        case "metaRayBanDisplay": glassesModel = .metaRayBanDisplay
        default: glassesModel = .rayBanMeta
        }

        do {
            let device = try MockDeviceKit.shared.pairGlasses(model: glassesModel)
            let id = device.deviceIdentifier
            lock.lock()
            mockDevices[id] = device
            lock.unlock()
            DispatchQueue.main.async { completion(id, nil) }
        } catch {
            DispatchQueue.main.async { completion(nil, error.description) }
        }
        #else
        DispatchQueue.main.async { completion(nil, "MWDATMockDevice is not linked in this build.") }
        #endif
    }

    public func mockUnpairDevice(_ deviceId: String, completion: @escaping @Sendable () -> Void) {
        #if canImport(MWDATMockDevice)
        lock.lock()
        let device = mockDevices.removeValue(forKey: deviceId)
        lock.unlock()
        Task {
            if let device {
                await MockDeviceKit.shared.unpairDevice(device)
            }
            DispatchQueue.main.async { completion() }
        }
        #else
        DispatchQueue.main.async { completion() }
        #endif
    }

    public func mockGetPairedDeviceIds() -> [String] {
        #if canImport(MWDATMockDevice)
        return MockDeviceKit.shared.pairedDevices.map { $0.deviceIdentifier }
        #else
        return []
        #endif
    }

    #if canImport(MWDATMockDevice)
    private func getMockGlasses(_ deviceId: String) -> (any MockGlasses)? {
        lock.lock()
        let dev = mockDevices[deviceId]
        lock.unlock()
        return dev
    }
    #endif

    public func mockPowerOn(_ deviceId: String) {
        #if canImport(MWDATMockDevice)
        getMockGlasses(deviceId)?.powerOn()
        #endif
    }

    public func mockPowerOff(_ deviceId: String) {
        #if canImport(MWDATMockDevice)
        getMockGlasses(deviceId)?.powerOff()
        #endif
    }

    public func mockUnfold(_ deviceId: String) {
        #if canImport(MWDATMockDevice)
        getMockGlasses(deviceId)?.unfold()
        #endif
    }

    public func mockFold(_ deviceId: String) {
        #if canImport(MWDATMockDevice)
        getMockGlasses(deviceId)?.fold()
        #endif
    }

    public func mockDon(_ deviceId: String) {
        #if canImport(MWDATMockDevice)
        getMockGlasses(deviceId)?.don()
        #endif
    }

    public func mockDoff(_ deviceId: String) {
        #if canImport(MWDATMockDevice)
        getMockGlasses(deviceId)?.doff()
        #endif
    }

    public func mockSetBatteryLevel(_ deviceId: String, level: NSNumber?) {
        #if canImport(MWDATMockDevice)
        getMockGlasses(deviceId)?.setBatteryLevel(level?.intValue)
        #endif
    }

    public func mockSetChargingState(_ deviceId: String, state: String) {
        #if canImport(MWDATMockDevice)
        let mapped: ChargingState
        switch state {
        case "charging": mapped = .charging
        case "notCharging": mapped = .notCharging
        default: mapped = .unknown
        }
        getMockGlasses(deviceId)?.setChargingState(mapped)
        #endif
    }

    public func mockSetThermalLevel(_ deviceId: String, level: String) {
        #if canImport(MWDATMockDevice)
        let mapped: ThermalLevel
        switch level {
        case "none": mapped = .none
        case "light": mapped = .light
        case "moderate": mapped = .moderate
        case "severe": mapped = .severe
        case "critical": mapped = .critical
        case "emergency": mapped = .emergency
        case "shutdown": mapped = .shutdown
        default: mapped = .unknown
        }
        getMockGlasses(deviceId)?.setThermalLevel(mapped)
        #endif
    }

    public func mockSetPermission(_ permissionName: String, status: String) {
        #if canImport(MWDATMockDevice)
        guard let perm = Self.parsePermission(permissionName) else { return }
        let st: PermissionStatus = (status == "granted") ? .granted : .denied
        MockDeviceKit.shared.permissions.set(perm, st)
        #endif
    }

    public func mockSetPermissionRequestResult(_ permissionName: String, result: String) {
        #if canImport(MWDATMockDevice)
        guard let perm = Self.parsePermission(permissionName) else { return }
        let st: PermissionStatus = (result == "granted") ? .granted : .denied
        MockDeviceKit.shared.permissions.setRequestResult(perm, result: st)
        #endif
    }

    public func mockSetCameraFeedFile(_ deviceId: String, fileUri: String) {
        #if canImport(MWDATMockDevice)
        let url = fileUri.hasPrefix("file://") ? URL(string: fileUri) : URL(fileURLWithPath: fileUri)
        if let url {
            getMockGlasses(deviceId)?.services.camera.setCameraFeed(fileURL: url)
        }
        #endif
    }

    public func mockSetCameraFeedDeviceCamera(_ deviceId: String, facing: String) {
        #if canImport(MWDATMockDevice)
        let camFacing: CameraFacing = (facing == "front") ? .front : .back
        getMockGlasses(deviceId)?.services.camera.setCameraFeed(cameraFacing: camFacing)
        #endif
    }

    public func mockSetCapturedImageFile(_ deviceId: String, fileUri: String) {
        #if canImport(MWDATMockDevice)
        let url = fileUri.hasPrefix("file://") ? URL(string: fileUri) : URL(fileURLWithPath: fileUri)
        if let url {
            getMockGlasses(deviceId)?.services.camera.setCapturedImage(fileURL: url)
        }
        #endif
    }

    public func mockSetCapturedPhotoFile(_ deviceId: String, fileUri: String) {
        #if canImport(MWDATMockDevice)
        let url = fileUri.hasPrefix("file://") ? URL(string: fileUri) : URL(fileURLWithPath: fileUri)
        if let url {
            getMockGlasses(deviceId)?.services.cameraCapture.setCapturedPhoto(fileURL: url)
        }
        #endif
    }

    public func mockTapCaptouch(_ deviceId: String) {
        #if canImport(MWDATMockDevice)
        getMockGlasses(deviceId)?.services.captouch.tap()
        #endif
    }

    public func mockTapAndHoldCaptouch(_ deviceId: String) {
        #if canImport(MWDATMockDevice)
        getMockGlasses(deviceId)?.services.captouch.tapAndHold()
        #endif
    }

    public func mockSimulateInputJson(_ deviceId: String, jsonString: String) {
        #if canImport(MWDATMockDevice)
        guard let glasses = getMockGlasses(deviceId),
              let data = jsonString.data(using: .utf8),
              let dict = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let type = dict["type"] as? String else { return }

        let inputKit = glasses.services.input
        switch type {
        case "nav":
            switch dict["direction"] as? String {
            case "up": inputKit.navUp()
            case "down": inputKit.navDown()
            case "left": inputKit.navLeft()
            case "right": inputKit.navRight()
            default: break
            }
        case "select":
            inputKit.select()
        case "back":
            inputKit.back()
        case "button":
            inputKit.button(type: .action)
        case "capture":
            let press: MWDATMockDevice.CapturePressType
            switch dict["pressType"] as? String {
            case "hold": press = .hold
            case "doublePress": press = .doublePress
            default: press = .shortPress
            }
            inputKit.capture(pressType: press)
        case "drag":
            let action: MWDATMockDevice.DragAction
            switch dict["action"] as? String {
            case "down": action = .down
            case "up": action = .up
            default: action = .move
            }
            let x = Float((dict["x"] as? NSNumber)?.doubleValue ?? 0)
            let y = Float((dict["y"] as? NSNumber)?.doubleValue ?? 0)
            let dx = Float((dict["dx"] as? NSNumber)?.doubleValue ?? 0)
            let dy = Float((dict["dy"] as? NSNumber)?.doubleValue ?? 0)
            inputKit.drag(action: action, x: x, y: y, dx: dx, dy: dy)
        default:
            break
        }
        #endif
    }

    public func mockSimulateMotionFeedJson(_ deviceId: String, jsonString: String) {
        #if canImport(MWDATMockDevice)
        guard let glasses = getMockGlasses(deviceId),
              let data = jsonString.data(using: .utf8),
              let arr = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else { return }

        let samples: [MWDATMockDevice.MotionSample] = arr.map { item in
            let ts = (item["timestampNs"] as? NSNumber)?.int64Value ?? Int64(DispatchTime.now().uptimeNanoseconds)
            let acc = (item["accelerometer"] as? [String: NSNumber]).map {
                MWDATMockDevice.Vector3(x: $0["x"]?.floatValue ?? 0, y: $0["y"]?.floatValue ?? 0, z: $0["z"]?.floatValue ?? 0)
            }
            let gyro = (item["gyroscope"] as? [String: NSNumber]).map {
                MWDATMockDevice.Vector3(x: $0["x"]?.floatValue ?? 0, y: $0["y"]?.floatValue ?? 0, z: $0["z"]?.floatValue ?? 0)
            }
            let mag = (item["magnetometer"] as? [String: NSNumber]).map {
                MWDATMockDevice.Vector3(x: $0["x"]?.floatValue ?? 0, y: $0["y"]?.floatValue ?? 0, z: $0["z"]?.floatValue ?? 0)
            }
            let ori = (item["orientation"] as? [String: NSNumber]).map {
                MWDATMockDevice.Quaternion(x: $0["x"]?.floatValue ?? 0, y: $0["y"]?.floatValue ?? 0, z: $0["z"]?.floatValue ?? 0, w: $0["w"]?.floatValue ?? 1)
            }
            let src: MWDATMockDevice.MotionSource
            switch item["source"] as? String {
            case "neuralBand": src = .neuralBand
            case "unknown": src = .unknown
            default: src = .glasses
            }
            return MWDATMockDevice.MotionSample(
                timestampNs: ts,
                accelerometer: acc,
                gyroscope: gyro,
                magnetometer: mag,
                orientation: ori,
                source: src
            )
        }
        glasses.services.motion.setMotionFeed(samples)
        #endif
    }

    public func mockSimulateSpeech(_ deviceId: String, text: String, isFinal: Bool, confidence: Float) {
        #if canImport(MWDATMockDevice)
        getMockGlasses(deviceId)?.services.speech.simulateTranscription(
            text: text,
            isFinal: isFinal,
            confidence: confidence
        )
        #endif
    }

    public func mockSimulateSpeechLocale(_ deviceId: String, locale: String) {
        #if canImport(MWDATMockDevice)
        getMockGlasses(deviceId)?.services.speech.setLocale(locale)
        #endif
    }

    public func mockSimulateVoiceLaunch(_ deviceId: String) -> String? {
        #if canImport(MWDATMockDevice)
        return getMockGlasses(deviceId)?.services.voiceInvocation.simulateLaunchAppAction()
        #else
        return nil
        #endif
    }

    // MARK: - Enum Mappers

    private static func parsePermission(_ name: String) -> Permission? {
        switch name {
        case "camera": return .camera
        case "microphone": return .microphone
        default: return nil
        }
    }

    private static func mapPermissionStatus(_ status: PermissionStatus) -> String {
        switch status {
        case .granted: return "granted"
        case .denied: return "denied"
        @unknown default: return "denied"
        }
    }

    private static func mapRegistrationState(_ state: RegistrationState) -> String {
        switch state {
        case .unavailable: return "unavailable"
        case .available: return "available"
        case .registering: return "registering"
        case .registered: return "registered"
        @unknown default: return "unavailable"
        }
    }

    private static func mapSessionState(_ state: DeviceSessionState) -> String {
        switch state {
        case .idle: return "idle"
        case .starting: return "starting"
        case .started: return "started"
        case .paused: return "paused"
        case .stopping: return "stopping"
        case .stopped: return "stopped"
        @unknown default: return "idle"
        }
    }

    private static func mapCameraState(_ state: CameraState) -> String {
        switch state {
        case .starting: return "starting"
        case .started: return "started"
        case .stopping: return "stopping"
        case .stopped: return "stopped"
        @unknown default: return "stopped"
        }
    }

    private static func mapStreamState(_ state: StreamState) -> String {
        switch state {
        case .stopping: return "stopping"
        case .stopped: return "stopped"
        case .waitingForDevice: return "waitingForDevice"
        case .starting: return "starting"
        case .streaming: return "streaming"
        case .paused: return "paused"
        @unknown default: return "stopped"
        }
    }

    private static func mapDeviceType(_ type: DeviceType) -> String {
        switch type {
        case .rayBanMeta: return "rayBanMeta"
        case .oakleyMetaHSTN: return "oakleyMetaHSTN"
        case .oakleyMetaVanguard: return "oakleyMetaVanguard"
        case .metaRayBanDisplay: return "metaRayBanDisplay"
        case .rayBanMetaOptics: return "rayBanMetaOptics"
        case .metaGlasses: return "metaGlasses"
        case .unknown: return "unknown"
        @unknown default: return "unknown"
        }
    }

    private static func mapLinkState(_ state: LinkState) -> String {
        switch state {
        case .connected: return "connected"
        case .connecting: return "connecting"
        case .disconnected: return "disconnected"
        @unknown default: return "disconnected"
        }
    }

    private static func mapCompatibility(_ c: Compatibility) -> String {
        switch c {
        case .compatible: return "compatible"
        case .deviceUpdateRequired: return "deviceUpdateRequired"
        case .sdkUpdateRequired: return "sdkUpdateRequired"
        case .undefined: return "undefined"
        @unknown default: return "undefined"
        }
    }

    private static func mapChargingState(_ c: ChargingState) -> String {
        switch c {
        case .charging: return "charging"
        case .notCharging: return "notCharging"
        case .unknown: return "unknown"
        @unknown default: return "unknown"
        }
    }

    private static func mapDonState(_ d: DonState) -> String {
        switch d {
        case .donned: return "donned"
        case .doffed: return "doffed"
        case .unknown: return "unknown"
        @unknown default: return "unknown"
        }
    }

    private static func mapHingeState(_ h: HingeState) -> String {
        switch h {
        case .open: return "open"
        case .closed: return "closed"
        case .unknown: return "unknown"
        @unknown default: return "unknown"
        }
    }

    private static func mapThermalLevel(_ t: ThermalLevel) -> String {
        switch t {
        case .none: return "none"
        case .light: return "light"
        case .moderate: return "moderate"
        case .severe: return "severe"
        case .critical: return "critical"
        case .emergency: return "emergency"
        case .shutdown: return "shutdown"
        case .unknown: return "unknown"
        @unknown default: return "unknown"
        }
    }

    private static func serializeDevice(_ device: Device, state: DeviceState?) -> [String: Any] {
        let link = state?.linkState ?? device.linkState
        let compat = state?.compatibility ?? device.compatibility()
        let battery = state != nil ? state?.batteryLevel : device.batteryLevel
        let charging = state?.chargingState ?? device.chargingState
        let don = state?.donState ?? device.donState
        let hinge = state?.hingeState ?? device.hingeState
        let thermal = state?.thermalLevel ?? device.thermalLevel

        var dict: [String: Any] = [
            "id": device.identifier,
            "name": device.nameOrId(),
            "deviceType": mapDeviceType(device.deviceType()),
            "linkState": mapLinkState(link),
            "compatibility": mapCompatibility(compat),
            "supportsDisplay": device.supportsDisplay(),
            "chargingState": mapChargingState(charging),
            "donState": mapDonState(don),
            "hingeState": mapHingeState(hinge),
            "thermalLevel": mapThermalLevel(thermal),
        ]
        if let battery {
            dict["batteryLevel"] = battery
        }
        return dict
    }

    #if canImport(MWDATMotion)
    private static func mapMotionState(_ state: MotionState) -> String {
        switch state {
        case .stopped: return "stopped"
        case .starting: return "starting"
        case .started: return "started"
        case .stopping: return "stopping"
        @unknown default: return "stopped"
        }
    }

    private static func mapMotionSource(_ src: MWDATMotion.MotionSource) -> String {
        switch src {
        case .glasses: return "glasses"
        case .neuralBand: return "neuralBand"
        case .unknown: return "unknown"
        @unknown default: return "unknown"
        }
    }
    #endif

    #if canImport(MWDATInputs)
    private static func mapInputsState(_ state: InputsState) -> String {
        switch state {
        case .inactive: return "inactive"
        case .activating: return "activating"
        case .active: return "active"
        case .deactivating: return "deactivating"
        @unknown default: return "inactive"
        }
    }

    private static func mapInputSource(_ src: MWDATInputs.InputSource) -> String {
        switch src {
        case .captouch: return "captouch"
        case .neuralBand: return "neuralBand"
        case .captureButton: return "captureButton"
        case .actionButton: return "actionButton"
        case .neuralBandDrag: return "neuralBandDrag"
        case .unknown: return "unknown"
        @unknown default: return "unknown"
        }
    }

    private static func serializeInputEvent(_ event: InputEvent) -> [String: Any] {
        switch event {
        case .nav(let direction, let source, let timestampMs):
            let dir: String
            switch direction {
            case .up: dir = "up"
            case .down: dir = "down"
            case .left: dir = "left"
            case .right: dir = "right"
            @unknown default: dir = "up"
            }
            return ["type": "nav", "direction": dir, "source": mapInputSource(source), "timestampMs": timestampMs]
        case .select(let source, let timestampMs):
            return ["type": "select", "source": mapInputSource(source), "timestampMs": timestampMs]
        case .back(let source, let timestampMs):
            return ["type": "back", "source": mapInputSource(source), "timestampMs": timestampMs]
        case .button(_, let source, let timestampMs):
            return ["type": "button", "button": "action", "source": mapInputSource(source), "timestampMs": timestampMs]
        case .capture(let pressType, let source, let timestampMs):
            let pt: String
            switch pressType {
            case .shortPress: pt = "shortPress"
            case .hold: pt = "hold"
            case .doublePress: pt = "doublePress"
            @unknown default: pt = "shortPress"
            }
            return ["type": "capture", "pressType": pt, "source": mapInputSource(source), "timestampMs": timestampMs]
        case .drag(let action, let x, let y, let dx, let dy, let source, let timestampMs):
            let act: String
            switch action {
            case .down: act = "down"
            case .move: act = "move"
            case .up: act = "up"
            @unknown default: act = "move"
            }
            return [
                "type": "drag",
                "action": act,
                "x": x,
                "y": y,
                "dx": dx,
                "dy": dy,
                "source": mapInputSource(source),
                "timestampMs": timestampMs,
            ]
        @unknown default:
            return ["type": "unknown", "source": "unknown", "timestampMs": 0]
        }
    }
    #endif

    #if canImport(MWDATSpeech)
    private static func mapSpeechState(_ state: SpeechState) -> String {
        switch state {
        case .starting: return "starting"
        case .started: return "started"
        case .stopping: return "stopping"
        case .stopped: return "stopped"
        @unknown default: return "stopped"
        }
    }
    #endif

    #if canImport(MWDATDisplay)
    private static func mapDisplayState(_ state: DisplayState) -> String {
        switch state {
        case .starting: return "starting"
        case .started: return "started"
        case .stopping: return "stopping"
        case .stopped: return "stopped"
        @unknown default: return "stopped"
        }
    }
    #endif
}

private struct UncheckedSendable<T>: @unchecked Sendable {
    let value: T
    init(_ value: T) { self.value = value }
}

private final class AtomicFlag: @unchecked Sendable {
    private let lock = NSLock()
    private var value = false

    func get() -> Bool {
        lock.withLock { value }
    }

    func set(_ newValue: Bool) {
        lock.withLock { value = newValue }
    }
}

private final class CompletionBox: @unchecked Sendable {
    private let lock = NSLock()
    private var finished = false

    func tryFinish() -> Bool {
        lock.lock()
        defer { lock.unlock() }
        if finished { return false }
        finished = true
        return true
    }
}
