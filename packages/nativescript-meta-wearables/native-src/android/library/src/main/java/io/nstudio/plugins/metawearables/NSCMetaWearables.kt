package io.nstudio.plugins.metawearables

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageFormat
import android.graphics.Rect
import android.graphics.YuvImage
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import com.meta.wearable.dat.camera.Camera
import com.meta.wearable.dat.camera.addCamera
import com.meta.wearable.dat.camera.removeCamera
import com.meta.wearable.dat.camera.types.AudioCodec
import com.meta.wearable.dat.camera.types.AudioSampleRate
import com.meta.wearable.dat.camera.types.CameraState
import com.meta.wearable.dat.camera.types.PhotoData
import com.meta.wearable.dat.camera.photo.types.PhotoQuality
import com.meta.wearable.dat.camera.photo.types.PhotoResolution
import com.meta.wearable.dat.camera.photo.types.PhotoState
import com.meta.wearable.dat.camera.types.StreamConfiguration
import com.meta.wearable.dat.camera.types.StreamState
import com.meta.wearable.dat.camera.types.VideoFrame
import com.meta.wearable.dat.camera.types.VideoQuality
import com.meta.wearable.dat.core.Wearables
import com.meta.wearable.dat.core.selectors.AutoDeviceSelector
import com.meta.wearable.dat.core.selectors.SpecificDeviceSelector
import com.meta.wearable.dat.core.session.DeviceSession
import com.meta.wearable.dat.core.session.DeviceSessionState
import com.meta.wearable.dat.core.types.ChargingState
import com.meta.wearable.dat.core.types.Device
import com.meta.wearable.dat.core.types.DeviceCompatibility
import com.meta.wearable.dat.core.types.DeviceIdentifier
import com.meta.wearable.dat.core.types.DonState
import com.meta.wearable.dat.core.types.HingeState
import com.meta.wearable.dat.core.types.LinkState
import com.meta.wearable.dat.core.types.Permission
import com.meta.wearable.dat.core.types.PermissionStatus
import com.meta.wearable.dat.core.types.RegistrationState
import com.meta.wearable.dat.core.types.ThermalLevel
import com.meta.wearable.dat.core.voiceinvocations.VoiceInvocationsStream
import com.meta.wearable.dat.core.voiceinvocations.isVoiceInvocationsIntent
import com.meta.wearable.dat.core.voiceinvocations.startVoiceInvocationsStream
import com.meta.wearable.dat.core.voiceinvocations.types.actions.ResponseHandle
import com.meta.wearable.dat.core.voiceinvocations.types.actions.LaunchApp
import com.meta.wearable.dat.display.Display
import com.meta.wearable.dat.display.addDisplay
import com.meta.wearable.dat.display.removeDisplay
import com.meta.wearable.dat.display.types.DisplayState
import com.meta.wearable.dat.display.types.VideoCodec as DisplayVideoCodec
import com.meta.wearable.dat.display.types.VideoSource
import com.meta.wearable.dat.display.views.ButtonStyle
import com.meta.wearable.dat.display.views.Direction
import com.meta.wearable.dat.display.views.FlexBoxBackground
import com.meta.wearable.dat.display.views.FlexBoxScope
import com.meta.wearable.dat.display.views.TextColor
import com.meta.wearable.dat.display.views.TextStyle
import com.meta.wearable.dat.display.views.VideoPlayer
import com.meta.wearable.dat.inputs.Inputs
import com.meta.wearable.dat.inputs.addInputs
import com.meta.wearable.dat.inputs.removeInputs
import com.meta.wearable.dat.inputs.types.CapturePressType
import com.meta.wearable.dat.inputs.types.DragAction
import com.meta.wearable.dat.inputs.types.InputEvent
import com.meta.wearable.dat.inputs.types.InputSource
import com.meta.wearable.dat.inputs.types.InputsConfiguration
import com.meta.wearable.dat.inputs.types.InputsState
import com.meta.wearable.dat.inputs.types.NavDirection
import com.meta.wearable.dat.mockdevice.MockDeviceKit
import com.meta.wearable.dat.mockdevice.api.GlassesModel
import com.meta.wearable.dat.mockdevice.api.MockDeviceKitConfig
import com.meta.wearable.dat.mockdevice.api.MockGlasses
import com.meta.wearable.dat.mockdevice.api.camera.CameraFacing
import com.meta.wearable.dat.motion.Motion
import com.meta.wearable.dat.motion.addMotion
import com.meta.wearable.dat.motion.removeMotion
import com.meta.wearable.dat.motion.types.MotionConfiguration
import com.meta.wearable.dat.motion.types.MotionSample
import com.meta.wearable.dat.motion.types.MotionSamplingRate
import com.meta.wearable.dat.motion.types.MotionSource
import com.meta.wearable.dat.motion.types.MotionState
import com.meta.wearable.dat.motion.types.Quaternion
import com.meta.wearable.dat.motion.types.Vector3
import com.meta.wearable.dat.speech.Speech
import com.meta.wearable.dat.speech.addSpeech
import com.meta.wearable.dat.speech.removeSpeech
import com.meta.wearable.dat.speech.types.SpeechState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

class NSCMetaWearables(context: Context) {

    // -----------------------------------------------------------------------
    // Java-friendly callback interfaces for NativeScript V8 interop
    // -----------------------------------------------------------------------

    interface EventListener {
        fun onEvent(eventName: String, jsonPayload: String)
    }

    interface CameraFrameListener {
        fun onFrame(
            width: Int,
            height: Int,
            timestampMs: Double,
            format: String,
            isCompressed: Boolean,
            isCodecConfig: Boolean,
            data: ByteArray?,
            bitmap: Bitmap?,
        )
    }

    interface AudioFrameListener {
        fun onAudioFrame(
            data: ByteArray,
            sampleRate: Int,
            channels: Int,
            presentationTimeUs: Long,
        )
    }

    interface StringResultCallback {
        fun onResult(value: String?, error: String?)
    }

    interface VoidCallback {
        fun onComplete(error: String?)
    }

    interface BoolCallback {
        fun onResult(value: Boolean)
    }

    interface PhotoCallback {
        fun onResult(data: ByteArray?, format: String?, error: String?)
    }

    interface HighResPhotoCallback {
        fun onResult(data: ByteArray?, metadata: ByteArray?, timestampMs: Double, error: String?)
    }

    // -----------------------------------------------------------------------
    // Listeners & Internal State
    // -----------------------------------------------------------------------

    private val appContext: Context = context.applicationContext
    private val mainHandler = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    @Volatile var eventListener: EventListener? = null
    @Volatile var cameraFrameListener: CameraFrameListener? = null
    @Volatile var audioFrameListener: AudioFrameListener? = null

    private val coreObserversStarted = AtomicBoolean(false)
    private val coreJobs = mutableListOf<Job>()
    private val deviceMetadataJobs = ConcurrentHashMap<DeviceIdentifier, Job>()
    private val latestDevices = ConcurrentHashMap<DeviceIdentifier, Device>()

    private var session: DeviceSession? = null
    private val sessionJobs = mutableListOf<Job>()

    private var camera: Camera? = null
    private val cameraJobs = mutableListOf<Job>()
    private val photoJobs = mutableListOf<Job>()

    private var motion: Motion? = null
    private val motionJobs = mutableListOf<Job>()

    private var inputs: Inputs? = null
    private val inputsJobs = mutableListOf<Job>()

    private var speech: Speech? = null
    private val speechJobs = mutableListOf<Job>()

    private var display: Display? = null
    private var displayVideoPlayer: VideoPlayer? = null
    private val displayJobs = mutableListOf<Job>()
    private val displayVideoJobs = mutableListOf<Job>()

    private var voiceInvocationsStream: VoiceInvocationsStream? = null
    private val voiceJobs = mutableListOf<Job>()
    private val voiceHandles = ConcurrentHashMap<String, ResponseHandle>()

    private val mockDevices = ConcurrentHashMap<String, MockGlasses>()
    private val permissionReqSeq = AtomicInteger(0)

    private data class ActiveCameraConfig(
        val includeBytes: Boolean = true,
        val jpegQuality: Int = 80,
        val frameEncoding: String = "raw",
        val audioSampleRate: Int = 16000,
        val audioChannels: Int = 1,
    )

    @Volatile private var activeCameraConfig = ActiveCameraConfig()

    companion object {
        private val initialized = AtomicBoolean(false)

        @JvmStatic
        fun isVoiceInvocationIntent(intent: Intent?): Boolean {
            if (intent == null) return false
            return isVoiceInvocationsIntent(intent)
        }
    }

    // -----------------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------------

    private fun postMain(block: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            block()
        } else {
            mainHandler.post(block)
        }
    }

    private fun emitEvent(name: String, json: String) {
        postMain {
            eventListener?.onEvent(name, json)
        }
    }

    private fun emitError(domain: String, code: String, message: String) {
        val obj = JSONObject()
            .put("domain", domain)
            .put("code", code)
            .put("message", message)
        emitEvent("error", obj.toString())
    }

    private fun cancelJobList(list: MutableList<Job>) {
        synchronized(list) {
            list.forEach { it.cancel() }
            list.clear()
        }
    }

    // -----------------------------------------------------------------------
    // Configure & Core Observers
    // -----------------------------------------------------------------------

    fun configure() {
        if (initialized.compareAndSet(false, true)) {
            Wearables.initialize(appContext).onFailure { error, _ ->
                initialized.set(false)
                emitError("core", error.toString(), error.description)
            }
        }
        startCoreObserversIfNeeded()
    }

    private fun startCoreObserversIfNeeded() {
        if (!coreObserversStarted.compareAndSet(false, true)) return

        val regJob = scope.launch {
            Wearables.registrationState.collect { state ->
                emitEvent("registrationState", JSONObject().put("state", mapRegistrationState(state)).toString())
            }
        }

        val devJob = scope.launch {
            Wearables.devices.collect { deviceIds ->
                syncDeviceMetadataCollectors(deviceIds)
                emitEvent("devicesChanged", buildDevicesJsonArray(deviceIds).toString())
            }
        }

        synchronized(coreJobs) {
            coreJobs.add(regJob)
            coreJobs.add(devJob)
        }
    }

    private fun syncDeviceMetadataCollectors(deviceIds: Set<DeviceIdentifier>) {
        val removed = deviceMetadataJobs.keys.filter { !deviceIds.contains(it) }
        for (id in removed) {
            deviceMetadataJobs.remove(id)?.cancel()
            latestDevices.remove(id)
        }

        for (id in deviceIds) {
            if (deviceMetadataJobs.containsKey(id)) continue
            val flow = Wearables.devicesMetadata[id] ?: continue
            val job = scope.launch {
                flow.collect { device ->
                    latestDevices[id] = device
                    emitEvent("deviceState", serializeDevice(id.toString(), device).toString())
                }
            }
            deviceMetadataJobs[id] = job
        }
    }

    private fun buildDevicesJsonArray(deviceIds: Set<DeviceIdentifier>): JSONArray {
        val arr = JSONArray()
        for (id in deviceIds) {
            val device = latestDevices[id] ?: Wearables.devicesMetadata[id]?.value
            arr.put(serializeDevice(id.toString(), device))
        }
        return arr
    }

    // -----------------------------------------------------------------------
    // Registration & Updates
    // -----------------------------------------------------------------------

    fun getRegistrationState(): String {
        return mapRegistrationState(Wearables.registrationState.value)
    }

    fun startRegistration(activity: Activity, callback: VoidCallback) {
        try {
            Wearables.startRegistration(activity)
            postMain { callback.onComplete(null) }
        } catch (t: Throwable) {
            postMain { callback.onComplete(t.message ?: t.toString()) }
        }
    }

    fun startUnregistration(activity: Activity, callback: VoidCallback) {
        try {
            Wearables.startUnregistration(activity)
            postMain { callback.onComplete(null) }
        } catch (t: Throwable) {
            postMain { callback.onComplete(t.message ?: t.toString()) }
        }
    }

    fun openFirmwareUpdate(activity: Activity, callback: VoidCallback) {
        try {
            Wearables.openFirmwareUpdate(activity)
            postMain { callback.onComplete(null) }
        } catch (t: Throwable) {
            postMain { callback.onComplete(t.message ?: t.toString()) }
        }
    }

    fun openDATGlassesAppUpdate(activity: Activity, callback: VoidCallback) {
        try {
            Wearables.openDATGlassesAppUpdate(activity)
            postMain { callback.onComplete(null) }
        } catch (t: Throwable) {
            postMain { callback.onComplete(t.message ?: t.toString()) }
        }
    }

    // -----------------------------------------------------------------------
    // Devices
    // -----------------------------------------------------------------------

    fun getDevicesJson(): String {
        return buildDevicesJsonArray(Wearables.devices.value).toString()
    }

    fun getDeviceJson(deviceId: String): String? {
        val ids = Wearables.devices.value
        val match = ids.firstOrNull { it.toString() == deviceId } ?: return null
        val device = latestDevices[match] ?: Wearables.devicesMetadata[match]?.value
        return serializeDevice(match.toString(), device).toString()
    }

    fun getConnectedDeviceJson(): String? {
        val s = session ?: return null
        val device = s.deviceInfo.value
        val id = Wearables.devices.value.firstOrNull { latestDevices[it] == device }
            ?: Wearables.devices.value.firstOrNull()
        return if (id != null) {
            serializeDevice(id.toString(), device).toString()
        } else {
            serializeDevice("connected", device).toString()
        }
    }

    // -----------------------------------------------------------------------
    // Permissions
    // -----------------------------------------------------------------------

    fun checkPermission(permissionName: String, callback: StringResultCallback) {
        val perm = parsePermission(permissionName)
        if (perm == null) {
            postMain { callback.onResult(null, "Unknown permission: $permissionName") }
            return
        }
        scope.launch {
            Wearables.checkPermissionStatus(perm).fold(
                onSuccess = { status ->
                    postMain { callback.onResult(mapPermissionStatus(status), null) }
                },
                onFailure = { error, _ ->
                    postMain { callback.onResult(null, error.description) }
                },
            )
        }
    }

    fun requestPermission(activity: Activity, permissionName: String, callback: StringResultCallback) {
        val perm = parsePermission(permissionName)
        if (perm == null) {
            postMain { callback.onResult(null, "Unknown permission: $permissionName") }
            return
        }
        val componentActivity = activity as? ComponentActivity
        if (componentActivity == null) {
            postMain { callback.onResult(null, "Activity must extend androidx.activity.ComponentActivity to request DAT permissions.") }
            return
        }

        postMain {
            val key = "mwdat_perm_${permissionReqSeq.incrementAndGet()}"
            var launcher: ActivityResultLauncher<Permission>? = null
            launcher = componentActivity.activityResultRegistry.register(
                key,
                Wearables.RequestPermissionContract(),
            ) { result ->
                launcher?.unregister()
                result.fold(
                    onSuccess = { status ->
                        postMain { callback.onResult(mapPermissionStatus(status), null) }
                    },
                    onFailure = { error, _ ->
                        postMain { callback.onResult(null, error.description) }
                    },
                )
            }
            launcher.launch(perm)
        }
    }

    // -----------------------------------------------------------------------
    // Session Connect / Lifecycle
    // -----------------------------------------------------------------------

    fun connect(
        deviceId: String?,
        requireDisplay: Boolean,
        timeoutMs: Int,
        callback: StringResultCallback,
    ) {
        val selector = when {
            !deviceId.isNullOrEmpty() -> {
                val match = Wearables.devices.value.firstOrNull { it.toString() == deviceId }
                if (match != null) {
                    SpecificDeviceSelector(match)
                } else {
                    postMain { callback.onResult(null, "Device not found: $deviceId") }
                    return
                }
            }
            requireDisplay -> AutoDeviceSelector(filter = { it.isDisplayCapable() })
            else -> AutoDeviceSelector()
        }

        Wearables.createSession(selector).fold(
            onSuccess = { createdSession ->
                session?.stop()
                cancelJobList(sessionJobs)
                session = createdSession

                val finished = AtomicBoolean(false)

                val stateJob = scope.launch {
                    createdSession.state.collect { state ->
                        emitEvent("sessionState", JSONObject().put("state", mapSessionState(state)).toString())
                        if (state == DeviceSessionState.STARTED && finished.compareAndSet(false, true)) {
                            val dev = createdSession.deviceInfo.value
                            val devId = Wearables.devices.value.firstOrNull { latestDevices[it] == dev }?.toString()
                                ?: Wearables.devices.value.firstOrNull()?.toString()
                                ?: "connected"
                            val devJson = serializeDevice(devId, dev).toString()
                            postMain { callback.onResult(devJson, null) }
                        } else if (state == DeviceSessionState.STOPPED && finished.compareAndSet(false, true)) {
                            postMain { callback.onResult(null, "Session stopped before reaching started state.") }
                        }
                    }
                }

                val errJob = scope.launch {
                    createdSession.errors.collect { error ->
                        emitError("session", error.toString(), error.description)
                        if (finished.compareAndSet(false, true)) {
                            postMain { callback.onResult(null, error.description) }
                        }
                    }
                }

                synchronized(sessionJobs) {
                    sessionJobs.add(stateJob)
                    sessionJobs.add(errJob)
                }

                createdSession.start()

                if (timeoutMs > 0) {
                    scope.launch {
                        delay(timeoutMs.toLong())
                        if (finished.compareAndSet(false, true)) {
                            postMain { callback.onResult(null, "Timed out waiting for glasses session to start.") }
                        }
                    }
                }
            },
            onFailure = { error, _ ->
                postMain { callback.onResult(null, error.description) }
            },
        )
    }

    fun pauseSession() {
        session?.pause()
    }

    fun resumeSession() {
        session?.resume()
    }

    fun disconnect() {
        stopCamera()
        stopMotion()
        stopInputs()
        stopSpeech()
        stopDisplay()

        cancelJobList(sessionJobs)
        session?.stop()
        session = null
    }

    // -----------------------------------------------------------------------
    // Camera & Audio Streaming
    // -----------------------------------------------------------------------

    fun startCamera(
        resolution: String,
        frameRate: Int,
        codec: String,
        audioEnabled: Boolean,
        audioSampleRate: Int,
        audioChannels: Int,
        includeFrameBytes: Boolean,
        jpegQuality: Double,
        frameEncoding: String,
        callback: VoidCallback,
    ) {
        val activeSession = session
        if (activeSession == null) {
            postMain { callback.onComplete("No active device session. Call connect() first.") }
            return
        }

        stopCamera()

        val quality = when (resolution) {
            "high" -> VideoQuality.HIGH
            "low" -> VideoQuality.LOW
            else -> VideoQuality.MEDIUM
        }

        val compressVideo = (codec == "hevc")
        val audioCodec = if (audioEnabled) {
            val sr = when (audioSampleRate) {
                44100 -> AudioSampleRate.RATE_44100
                48000 -> AudioSampleRate.RATE_48000
                else -> AudioSampleRate.RATE_16000
            }
            AudioCodec.PCM(sampleRate = sr, numberOfChannels = audioChannels.coerceIn(1, 2))
        } else {
            null
        }

        val streamConfig = StreamConfiguration(
            videoQuality = quality,
            frameRate = frameRate,
            compressVideo = compressVideo,
            audioCodec = audioCodec,
        )

        activeCameraConfig = ActiveCameraConfig(
            includeBytes = includeFrameBytes,
            jpegQuality = (jpegQuality * 100).toInt().coerceIn(5, 100),
            frameEncoding = frameEncoding,
            audioSampleRate = audioSampleRate,
            audioChannels = audioChannels.coerceIn(1, 2),
        )

        activeSession.addCamera(streamConfig).fold(
            onSuccess = { addedCamera ->
                camera = addedCamera

                val camStateJob = scope.launch {
                    addedCamera.state.collect { state ->
                        emitEvent("cameraState", JSONObject().put("state", mapCameraState(state)).toString())
                    }
                }

                val streamStateJob = scope.launch {
                    addedCamera.stream.state.collect { state ->
                        emitEvent("streamState", JSONObject().put("state", mapStreamState(state)).toString())
                    }
                }

                val streamErrorJob = scope.launch {
                    addedCamera.stream.errorStream.collect { error ->
                        emitError("stream", error.toString(), error.description)
                    }
                }

                val videoJob = scope.launch(Dispatchers.Default) {
                    addedCamera.stream.videoStream.collect { frame ->
                        handleVideoFrame(frame)
                    }
                }

                synchronized(cameraJobs) {
                    cameraJobs.add(camStateJob)
                    cameraJobs.add(streamStateJob)
                    cameraJobs.add(streamErrorJob)
                    cameraJobs.add(videoJob)
                }

                if (audioEnabled) {
                    val audioJob = scope.launch(Dispatchers.IO) {
                        addedCamera.stream.audioStream.collect { frame ->
                            val bytes = copyByteBuffer(frame.buffer)
                            val cfg = activeCameraConfig
                            postMain {
                                audioFrameListener?.onAudioFrame(
                                    bytes,
                                    cfg.audioSampleRate,
                                    cfg.audioChannels,
                                    frame.presentationTimeUs,
                                )
                            }
                        }
                    }
                    synchronized(cameraJobs) { cameraJobs.add(audioJob) }
                }

                addedCamera.stream.start().fold(
                    onSuccess = { postMain { callback.onComplete(null) } },
                    onFailure = { error, _ -> postMain { callback.onComplete(error.description) } },
                )
            },
            onFailure = { error, _ ->
                postMain { callback.onComplete(error.description) }
            },
        )
    }

    private fun handleVideoFrame(frame: VideoFrame) {
        val cfg = activeCameraConfig
        val width = frame.width
        val height = frame.height
        val timestampMs = frame.presentationTimeUs / 1000.0
        val isCompressed = frame.isCompressed
        val isCodecConfig = frame.isCodecConfig

        var format = "unknown"
        var outBytes: ByteArray? = null
        var bitmap: Bitmap? = null

        if (isCompressed) {
            format = "hevc"
            if (cfg.includeBytes) {
                outBytes = copyByteBuffer(frame.buffer)
            }
        } else {
            val rawYuv = copyByteBuffer(frame.buffer)
            if (cfg.frameEncoding == "jpeg") {
                format = "jpeg"
                val jpeg = i420ToJpeg(rawYuv, width, height, cfg.jpegQuality)
                if (cfg.includeBytes) {
                    outBytes = jpeg
                }
                if (jpeg != null) {
                    bitmap = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.size)
                }
            } else {
                format = "yuv420"
                if (cfg.includeBytes) {
                    outBytes = rawYuv
                }
            }
        }

        val capturedBytes = outBytes
        val capturedBitmap = bitmap
        val capturedFormat = format

        postMain {
            cameraFrameListener?.onFrame(
                width,
                height,
                timestampMs,
                capturedFormat,
                isCompressed,
                isCodecConfig,
                capturedBytes,
                capturedBitmap,
            )
        }
    }

    fun stopCamera() {
        cancelJobList(cameraJobs)
        cancelJobList(photoJobs)
        val cam = camera
        camera = null
        cam?.stop()
        if (cam != null) {
            session?.removeCamera()
        }
    }

    fun capturePhoto(callback: PhotoCallback) {
        val cam = camera
        if (cam == null) {
            postMain { callback.onResult(null, null, "Camera stream is not active.") }
            return
        }
        scope.launch {
            cam.stream.capturePhoto().fold(
                onSuccess = { photoData ->
                    when (photoData) {
                        is PhotoData.Bitmap -> {
                            val baos = ByteArrayOutputStream()
                            photoData.bitmap.compress(Bitmap.CompressFormat.JPEG, 92, baos)
                            val bytes = baos.toByteArray()
                            postMain { callback.onResult(bytes, "jpeg", null) }
                        }
                        is PhotoData.HEIC -> {
                            val bytes = copyByteBuffer(photoData.data)
                            postMain { callback.onResult(bytes, "heic", null) }
                        }
                    }
                },
                onFailure = { error, _ ->
                    postMain { callback.onResult(null, null, error.description) }
                },
            )
        }
    }

    fun captureHighResPhoto(resolution: String, quality: String, callback: HighResPhotoCallback) {
        val activeSession = session
        if (activeSession == null) {
            postMain { callback.onResult(null, null, 0.0, "No active device session. Call connect() first.") }
            return
        }

        // Stop any running camera stream before high-res capture
        stopCamera()

        activeSession.addCamera(StreamConfiguration()).fold(
            onSuccess = { addedCam ->
                camera = addedCam
                val photo = addedCam.photo

                val photoRes = when (resolution) {
                    "small" -> PhotoResolution.SMALL
                    "large" -> PhotoResolution.LARGE
                    "full" -> PhotoResolution.FULL
                    else -> PhotoResolution.MEDIUM
                }
                val photoQual = when (quality) {
                    "low" -> PhotoQuality.LOW
                    "high" -> PhotoQuality.HIGH
                    else -> PhotoQuality.MEDIUM
                }

                val triggered = AtomicBoolean(false)
                val finished = AtomicBoolean(false)

                val stateJob = scope.launch {
                    photo.state.collect { state ->
                        if (state == PhotoState.STARTED && triggered.compareAndSet(false, true)) {
                            photo.capturePhoto(resolution = photoRes, quality = photoQual)
                        }
                    }
                }

                val progressJob = scope.launch {
                    photo.transferProgressStream.collect { progress ->
                        val frac = if (progress.totalBytes > 0) {
                            progress.bytesReceived.toDouble() / progress.totalBytes.toDouble()
                        } else {
                            0.0
                        }
                        emitEvent(
                            "photoProgress",
                            JSONObject()
                                .put("bytesReceived", progress.bytesReceived)
                                .put("totalBytes", progress.totalBytes)
                                .put("fraction", frac)
                                .toString(),
                        )
                    }
                }

                val dataJob = scope.launch {
                    photo.photoStream.collect { capture ->
                        if (finished.compareAndSet(false, true)) {
                            val imgBytes = capture.imageData
                            val metaBytes = capture.metadata
                            val tsMs = System.currentTimeMillis().toDouble()
                            photo.stop()
                            stopCamera()
                            postMain { callback.onResult(imgBytes, metaBytes, tsMs, null) }
                        }
                    }
                }

                val errJob = scope.launch {
                    photo.errors.collect { error ->
                        emitError("photo", error.toString(), error.description)
                        if (finished.compareAndSet(false, true)) {
                            photo.stop()
                            stopCamera()
                            postMain { callback.onResult(null, null, 0.0, error.description) }
                        }
                    }
                }

                synchronized(photoJobs) {
                    photoJobs.add(stateJob)
                    photoJobs.add(progressJob)
                    photoJobs.add(dataJob)
                    photoJobs.add(errJob)
                }
            },
            onFailure = { error, _ ->
                postMain { callback.onResult(null, null, 0.0, error.description) }
            },
        )
    }

    // -----------------------------------------------------------------------
    // Motion
    // -----------------------------------------------------------------------

    fun startMotion(samplingRate: Int, callback: VoidCallback) {
        val activeSession = session
        if (activeSession == null) {
            postMain { callback.onComplete("No active device session. Call connect() first.") }
            return
        }

        stopMotion()

        val rate = when (samplingRate) {
            5 -> MotionSamplingRate.HZ_5
            15 -> MotionSamplingRate.HZ_15
            24 -> MotionSamplingRate.HZ_24
            30 -> MotionSamplingRate.HZ_30
            60 -> MotionSamplingRate.HZ_60
            else -> MotionSamplingRate.HZ_10
        }

        activeSession.addMotion(MotionConfiguration(samplingRate = rate)).fold(
            onSuccess = { addedMotion ->
                motion = addedMotion

                val stateJob = scope.launch {
                    addedMotion.state.collect { state ->
                        emitEvent("motionState", JSONObject().put("state", mapMotionState(state)).toString())
                    }
                }

                val errJob = scope.launch {
                    addedMotion.errors.collect { error ->
                        error?.let { emitError("motion", it.toString(), it.description) }
                    }
                }

                val sampleJob = scope.launch {
                    addedMotion.samples.collect { sample ->
                        val obj = JSONObject()
                            .put("timestampNs", sample.timestampNs)
                            .put("source", mapMotionSource(sample.source))
                        sample.accelerometer?.let { v ->
                            obj.put("accelerometer", JSONObject().put("x", v.x).put("y", v.y).put("z", v.z))
                        }
                        sample.gyroscope?.let { v ->
                            obj.put("gyroscope", JSONObject().put("x", v.x).put("y", v.y).put("z", v.z))
                        }
                        sample.magnetometer?.let { v ->
                            obj.put("magnetometer", JSONObject().put("x", v.x).put("y", v.y).put("z", v.z))
                        }
                        sample.orientation?.let { q ->
                            obj.put("orientation", JSONObject().put("x", q.x).put("y", q.y).put("z", q.z).put("w", q.w))
                        }
                        emitEvent("motion", obj.toString())
                    }
                }

                synchronized(motionJobs) {
                    motionJobs.add(stateJob)
                    motionJobs.add(errJob)
                    motionJobs.add(sampleJob)
                }

                addedMotion.start()
                postMain { callback.onComplete(null) }
            },
            onFailure = { error, _ ->
                postMain { callback.onComplete(error.description) }
            },
        )
    }

    fun stopMotion() {
        cancelJobList(motionJobs)
        val m = motion
        motion = null
        m?.stop()
        if (m != null) {
            session?.removeMotion()
        }
    }

    // -----------------------------------------------------------------------
    // Inputs
    // -----------------------------------------------------------------------

    fun startInputs(sources: Array<String>, consumeBack: Boolean, callback: VoidCallback) {
        val activeSession = session
        if (activeSession == null) {
            postMain { callback.onComplete("No active device session. Call connect() first.") }
            return
        }

        stopInputs()

        val mapped = mutableSetOf<InputSource>()
        for (s in sources) {
            when (s) {
                "captouch" -> mapped.add(InputSource.CAPTOUCH)
                "neuralBand" -> mapped.add(InputSource.NEURAL_BAND)
                "captureButton" -> mapped.add(InputSource.CAPTURE_BUTTON)
                "actionButton" -> mapped.add(InputSource.ACTION_BUTTON)
                "neuralBandDrag" -> mapped.add(InputSource.NEURAL_BAND_DRAG)
            }
        }

        val config = if (mapped.isEmpty()) {
            InputsConfiguration(consumeBack = consumeBack)
        } else {
            InputsConfiguration(sources = mapped, consumeBack = consumeBack)
        }

        activeSession.addInputs(config).fold(
            onSuccess = { addedInputs ->
                inputs = addedInputs

                val stateJob = scope.launch {
                    addedInputs.state.collect { state ->
                        emitEvent("inputsState", JSONObject().put("state", mapInputsState(state)).toString())
                    }
                }

                val errJob = scope.launch {
                    addedInputs.errors.collect { error ->
                        error?.let { emitError("inputs", it.toString(), it.description) }
                    }
                }

                val eventJob = scope.launch {
                    addedInputs.events.collect { event ->
                        emitEvent("input", serializeInputEvent(event).toString())
                    }
                }

                synchronized(inputsJobs) {
                    inputsJobs.add(stateJob)
                    inputsJobs.add(errJob)
                    inputsJobs.add(eventJob)
                }

                postMain { callback.onComplete(null) }
            },
            onFailure = { error, _ ->
                postMain { callback.onComplete(error.description) }
            },
        )
    }

    fun stopInputs() {
        cancelJobList(inputsJobs)
        val inp = inputs
        inputs = null
        if (inp != null) {
            session?.removeInputs()
        }
    }

    // -----------------------------------------------------------------------
    // Speech
    // -----------------------------------------------------------------------

    fun startSpeech(callback: VoidCallback) {
        val activeSession = session
        if (activeSession == null) {
            postMain { callback.onComplete("No active device session. Call connect() first.") }
            return
        }

        stopSpeech()

        activeSession.addSpeech().fold(
            onSuccess = { addedSpeech ->
                speech = addedSpeech

                val stateJob = scope.launch {
                    addedSpeech.state.collect { state ->
                        emitEvent("speechState", JSONObject().put("state", mapSpeechState(state)).toString())
                    }
                }

                val localeJob = scope.launch {
                    addedSpeech.locale.collect { locale ->
                        locale?.let {
                            emitEvent("speechLocale", JSONObject().put("locale", it).toString())
                        }
                    }
                }

                val errJob = scope.launch {
                    addedSpeech.errors.collect { error ->
                        error?.let { emitError("speech", it.toString(), it.description) }
                    }
                }

                val transJob = scope.launch {
                    addedSpeech.transcriptions.collect { result ->
                        result ?: return@collect
                        emitEvent(
                            "speech",
                            JSONObject()
                                .put("text", result.text)
                                .put("isFinal", result.isFinal)
                                .put("confidence", result.confidence.toDouble())
                                .toString(),
                        )
                    }
                }

                synchronized(speechJobs) {
                    speechJobs.add(stateJob)
                    speechJobs.add(localeJob)
                    speechJobs.add(errJob)
                    speechJobs.add(transJob)
                }

                addedSpeech.start().fold(
                    onSuccess = { postMain { callback.onComplete(null) } },
                    onFailure = { error, _ -> postMain { callback.onComplete(error.description) } },
                )
            },
            onFailure = { error, _ ->
                postMain { callback.onComplete(error.description) }
            },
        )
    }

    fun stopSpeech() {
        cancelJobList(speechJobs)
        val sp = speech
        speech = null
        sp?.stop()
        if (sp != null) {
            session?.removeSpeech()
        }
    }

    // -----------------------------------------------------------------------
    // Voice Invocations
    // -----------------------------------------------------------------------

    fun startVoiceInvocations(deviceId: String?, callback: VoidCallback) {
        stopVoiceInvocations()

        val selector = if (!deviceId.isNullOrEmpty()) {
            val match = Wearables.devices.value.firstOrNull { it.toString() == deviceId }
            if (match != null) SpecificDeviceSelector(match) else AutoDeviceSelector()
        } else {
            AutoDeviceSelector()
        }

        val stream = Wearables.startVoiceInvocationsStream(selector)
        voiceInvocationsStream = stream

        val invJob = scope.launch {
            stream.invocations.collect { invocation ->
                when (invocation) {
                    is LaunchApp -> {
                        val id = UUID.randomUUID().toString()
                        voiceHandles[id] = invocation.responseHandle
                        emitEvent(
                            "voiceInvocation",
                            JSONObject()
                                .put("id", id)
                                .put("type", "launchApp")
                                .toString(),
                        )
                    }
                }
            }
        }

        val errJob = scope.launch {
            stream.errors.collect { error ->
                error?.let { emitError("voiceInvocation", it.toString(), it.description) }
            }
        }

        synchronized(voiceJobs) {
            voiceJobs.add(invJob)
            voiceJobs.add(errJob)
        }

        postMain { callback.onComplete(null) }
    }

    fun stopVoiceInvocations() {
        cancelJobList(voiceJobs)
        voiceHandles.clear()
        voiceInvocationsStream?.close()
        voiceInvocationsStream = null
    }

    fun respondToVoiceInvocation(
        invocationId: String,
        success: Boolean,
        actionOutput: String?,
        callback: BoolCallback,
    ) {
        val handle = voiceHandles.remove(invocationId)
        if (handle == null) {
            postMain { callback.onResult(false) }
            return
        }
        scope.launch {
            val delivered = if (success) {
                handle.sendSuccess(actionOutput = actionOutput)
            } else {
                handle.sendFailure(actionOutput = actionOutput)
            }
            postMain { callback.onResult(delivered) }
        }
    }

    // -----------------------------------------------------------------------
    // Display (Meta Ray-Ban Display)
    // -----------------------------------------------------------------------

    fun startDisplay(callback: VoidCallback) {
        val activeSession = session
        if (activeSession == null) {
            postMain { callback.onComplete("No active device session. Call connect() first.") }
            return
        }

        stopDisplay()

        activeSession.addDisplay().fold(
            onSuccess = { addedDisplay ->
                display = addedDisplay
                val stateJob = scope.launch {
                    addedDisplay.state.collect { state ->
                        emitEvent("displayState", JSONObject().put("state", mapDisplayState(state)).toString())
                    }
                }
                synchronized(displayJobs) { displayJobs.add(stateJob) }
                postMain { callback.onComplete(null) }
            },
            onFailure = { error, _ ->
                postMain { callback.onComplete(error.description) }
            },
        )
    }

    fun stopDisplay() {
        cancelJobList(displayVideoJobs)
        displayVideoPlayer = null
        cancelJobList(displayJobs)
        val disp = display
        display = null
        if (disp != null) {
            session?.removeDisplay()
        }
    }

    fun sendDisplayViewJson(jsonString: String, callback: VoidCallback) {
        val disp = display
        if (disp == null) {
            postMain { callback.onComplete("Display capability is not active.") }
            return
        }

        val root = try {
            JSONObject(jsonString)
        } catch (t: Throwable) {
            postMain { callback.onComplete("Invalid Display view JSON: ${t.message}") }
            return
        }

        scope.launch {
            try {
                disp.sendContent {
                    val dir = if (root.optString("direction") == "row") Direction.ROW else Direction.COLUMN
                    val gap = root.optInt("gap", 0)
                    val padding = root.optInt("padding", 0)
                    val bg = if (root.optString("background") == "card") FlexBoxBackground.CARD else FlexBoxBackground.NONE
                    flexBox(direction = dir, gap = gap, padding = padding, background = bg) {
                        populateFlexBoxChildren(this, root.optJSONArray("children"))
                    }
                }
                postMain { callback.onComplete(null) }
            } catch (t: Throwable) {
                postMain { callback.onComplete(t.message ?: t.toString()) }
            }
        }
    }

    private fun populateFlexBoxChildren(scope: FlexBoxScope, children: JSONArray?) {
        if (children == null) return
        for (i in 0 until children.length()) {
            val child = children.optJSONObject(i) ?: continue
            when (child.optString("type")) {
                "text" -> {
                    val content = child.optString("text", "")
                    val style = when (child.optString("style")) {
                        "heading" -> TextStyle.HEADING
                        "meta", "caption" -> TextStyle.META
                        else -> TextStyle.BODY
                    }
                    val color = if (child.optString("color") == "secondary") TextColor.SECONDARY else TextColor.PRIMARY
                    scope.text(content, style = style, color = color)
                }
                "button" -> {
                    val id = child.optString("id", UUID.randomUUID().toString())
                    val label = child.optString("label", "")
                    val style = when (child.optString("style")) {
                        "secondary" -> ButtonStyle.SECONDARY
                        "outline" -> ButtonStyle.OUTLINE
                        else -> ButtonStyle.PRIMARY
                    }
                    scope.button(label = label, style = style, onClick = {
                        emitEvent("displayAction", JSONObject().put("id", id).toString())
                    })
                }
                "flexBox" -> {
                    val dir = if (child.optString("direction") == "row") Direction.ROW else Direction.COLUMN
                    val gap = child.optInt("gap", 0)
                    val padding = child.optInt("padding", 0)
                    val bg = if (child.optString("background") == "card") FlexBoxBackground.CARD else FlexBoxBackground.NONE
                    scope.flexBox(direction = dir, gap = gap, padding = padding, background = bg) {
                        populateFlexBoxChildren(this, child.optJSONArray("children"))
                    }
                }
            }
        }
    }

    fun clearDisplay(callback: VoidCallback) {
        val disp = display
        if (disp == null) {
            postMain { callback.onComplete(null) }
            return
        }
        scope.launch {
            try {
                disp.clearDisplay()
                postMain { callback.onComplete(null) }
            } catch (t: Throwable) {
                postMain { callback.onComplete(t.message ?: t.toString()) }
            }
        }
    }

    fun playDisplayVideo(urlString: String, callback: VoidCallback) {
        val disp = display
        if (disp == null) {
            postMain { callback.onComplete("Display capability is not active.") }
            return
        }
        cancelJobList(displayVideoJobs)
        val player = VideoPlayer(source = VideoSource.Url(urlString), codec = DisplayVideoCodec.MP4)
        displayVideoPlayer = player

        val stateJob = scope.launch {
            player.state.collect { st ->
                emitEvent(
                    "displayVideoEvent",
                    JSONObject().put("type", st.name.lowercase()).toString(),
                )
            }
        }
        val errJob = scope.launch {
            player.error.collect { err ->
                err?.let {
                    emitEvent(
                        "displayVideoEvent",
                        JSONObject().put("type", "error").put("errorType", it.toString()).toString(),
                    )
                }
            }
        }
        synchronized(displayVideoJobs) {
            displayVideoJobs.add(stateJob)
            displayVideoJobs.add(errJob)
        }

        scope.launch {
            try {
                disp.sendContent { video(player = player) }
                player.play()
                postMain { callback.onComplete(null) }
            } catch (t: Throwable) {
                postMain { callback.onComplete(t.message ?: t.toString()) }
            }
        }
    }

    fun stopDisplayVideo(callback: VoidCallback) {
        cancelJobList(displayVideoJobs)
        displayVideoPlayer?.close()
        displayVideoPlayer = null
        postMain { callback.onComplete(null) }
    }

    // -----------------------------------------------------------------------
    // MockDeviceKit
    // -----------------------------------------------------------------------

    fun mockIsEnabled(): Boolean {
        return MockDeviceKit.getInstance(appContext).isEnabled
    }

    fun mockEnable(initiallyRegistered: Boolean, initialPermissionsGranted: Boolean) {
        startCoreObserversIfNeeded()
        MockDeviceKit.getInstance(appContext).enable(
            MockDeviceKitConfig(
                initiallyRegistered = initiallyRegistered,
                initialPermissionsGranted = initialPermissionsGranted,
            ),
        )
    }

    fun mockDisable() {
        MockDeviceKit.getInstance(appContext).disable()
        mockDevices.clear()
    }

    fun mockPairGlasses(model: String, callback: StringResultCallback) {
        val glassesModel = when (model) {
            "oakleyMetaHSTN" -> GlassesModel.OAKLEY_META_HSTN
            "oakleyMetaVanguard" -> GlassesModel.OAKLEY_META_VANGUARD
            "rayBanMetaOptics" -> GlassesModel.RAYBAN_META_OPTICS
            "metaGlasses" -> GlassesModel.META_GLASSES
            "metaRayBanDisplay" -> GlassesModel.META_RAYBAN_DISPLAY
            else -> GlassesModel.RAYBAN_META
        }
        MockDeviceKit.getInstance(appContext).pairGlasses(glassesModel).fold(
            onSuccess = { device ->
                val id = device.deviceIdentifier.toString()
                mockDevices[id] = device
                postMain { callback.onResult(id, null) }
            },
            onFailure = { error, _ ->
                postMain { callback.onResult(null, error.description) }
            },
        )
    }

    fun mockUnpairDevice(deviceId: String) {
        val device = mockDevices.remove(deviceId) ?: return
        MockDeviceKit.getInstance(appContext).unpairDevice(device)
    }

    fun mockGetPairedDeviceIdsJson(): String {
        val arr = JSONArray()
        for (id in mockDevices.keys) {
            arr.put(id)
        }
        return arr.toString()
    }

    fun mockPowerOn(deviceId: String) { mockDevices[deviceId]?.powerOn() }
    fun mockPowerOff(deviceId: String) { mockDevices[deviceId]?.powerOff() }
    fun mockUnfold(deviceId: String) { mockDevices[deviceId]?.unfold() }
    fun mockFold(deviceId: String) { mockDevices[deviceId]?.fold() }
    fun mockDon(deviceId: String) { mockDevices[deviceId]?.don() }
    fun mockDoff(deviceId: String) { mockDevices[deviceId]?.doff() }

    fun mockSetBatteryLevel(deviceId: String, level: Int) {
        if (level >= 0) {
            mockDevices[deviceId]?.setBatteryLevel(level.coerceIn(0, 100))
        }
    }

    fun mockSetChargingState(deviceId: String, state: String) {
        val mapped = when (state) {
            "charging" -> ChargingState.CHARGING
            "notCharging" -> ChargingState.NOT_CHARGING
            else -> ChargingState.UNKNOWN
        }
        mockDevices[deviceId]?.setChargingState(mapped)
    }

    fun mockSetThermalLevel(deviceId: String, level: String) {
        val mapped = when (level) {
            "none" -> ThermalLevel.NONE
            "light" -> ThermalLevel.LIGHT
            "moderate" -> ThermalLevel.MODERATE
            "severe" -> ThermalLevel.SEVERE
            "critical" -> ThermalLevel.CRITICAL
            "emergency" -> ThermalLevel.EMERGENCY
            "shutdown" -> ThermalLevel.SHUTDOWN
            else -> ThermalLevel.UNKNOWN
        }
        mockDevices[deviceId]?.setThermalLevel(mapped)
    }

    fun mockSetPermission(permissionName: String, status: String) {
        val perm = parsePermission(permissionName) ?: return
        val st = if (status == "granted") PermissionStatus.Granted else PermissionStatus.Denied
        MockDeviceKit.getInstance(appContext).permissions.set(perm, st)
    }

    fun mockSetPermissionRequestResult(permissionName: String, result: String) {
        val perm = parsePermission(permissionName) ?: return
        val st = if (result == "granted") PermissionStatus.Granted else PermissionStatus.Denied
        MockDeviceKit.getInstance(appContext).permissions.setRequestResult(perm, st)
    }

    fun mockSetCameraFeedFile(deviceId: String, fileUri: String) {
        mockDevices[deviceId]?.services?.camera?.setCameraFeed(Uri.parse(fileUri))
    }

    fun mockSetCameraFeedDeviceCamera(deviceId: String, facing: String) {
        val camFacing = if (facing == "front") CameraFacing.FRONT else CameraFacing.BACK
        mockDevices[deviceId]?.services?.camera?.setCameraFeed(camFacing)
    }

    fun mockSetCapturedImageFile(deviceId: String, fileUri: String) {
        mockDevices[deviceId]?.services?.camera?.setCapturedImage(Uri.parse(fileUri))
    }

    fun mockSetCapturedPhotoFile(deviceId: String, fileUri: String) {
        mockDevices[deviceId]?.services?.cameraCapture?.setCapturedPhoto(Uri.parse(fileUri))
    }

    fun mockTapCaptouch(deviceId: String) {
        mockDevices[deviceId]?.services?.captouch?.tap()
    }

    fun mockTapAndHoldCaptouch(deviceId: String) {
        mockDevices[deviceId]?.services?.captouch?.tapAndHold()
    }

    fun mockSimulateInputJson(deviceId: String, jsonString: String) {
        val glasses = mockDevices[deviceId] ?: return
        val obj = try { JSONObject(jsonString) } catch (_: Throwable) { return }
        val inputKit = glasses.services.input
        when (obj.optString("type")) {
            "nav" -> when (obj.optString("direction")) {
                "up" -> inputKit.navUp()
                "down" -> inputKit.navDown()
                "left" -> inputKit.navLeft()
                "right" -> inputKit.navRight()
            }
            "select" -> inputKit.select()
            "back" -> inputKit.back()
            "button" -> inputKit.button()
            "capture" -> {
                val press = when (obj.optString("pressType")) {
                    "hold" -> CapturePressType.HOLD
                    "doublePress" -> CapturePressType.DOUBLE_PRESS
                    else -> CapturePressType.SHORT_PRESS
                }
                inputKit.capture(press)
            }
            "drag" -> {
                val action = when (obj.optString("action")) {
                    "down" -> DragAction.DOWN
                    "up" -> DragAction.UP
                    else -> DragAction.MOVE
                }
                inputKit.drag(
                    action = action,
                    x = obj.optDouble("x", 0.0).toFloat(),
                    y = obj.optDouble("y", 0.0).toFloat(),
                    dx = obj.optDouble("dx", 0.0).toFloat(),
                    dy = obj.optDouble("dy", 0.0).toFloat(),
                )
            }
        }
    }

    fun mockSimulateMotionFeedJson(deviceId: String, jsonString: String, loop: Boolean) {
        val glasses = mockDevices[deviceId] ?: return
        val arr = try { JSONArray(jsonString) } catch (_: Throwable) { return }
        val samples = mutableListOf<MotionSample>()
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            val ts = item.optLong("timestampNs", System.nanoTime())
            val acc = item.optJSONObject("accelerometer")?.let {
                Vector3(it.optDouble("x").toFloat(), it.optDouble("y").toFloat(), it.optDouble("z").toFloat())
            }
            val gyro = item.optJSONObject("gyroscope")?.let {
                Vector3(it.optDouble("x").toFloat(), it.optDouble("y").toFloat(), it.optDouble("z").toFloat())
            }
            val mag = item.optJSONObject("magnetometer")?.let {
                Vector3(it.optDouble("x").toFloat(), it.optDouble("y").toFloat(), it.optDouble("z").toFloat())
            }
            val ori = item.optJSONObject("orientation")?.let {
                Quaternion(
                    it.optDouble("x").toFloat(),
                    it.optDouble("y").toFloat(),
                    it.optDouble("z").toFloat(),
                    it.optDouble("w", 1.0).toFloat(),
                )
            }
            val src = when (item.optString("source")) {
                "neuralBand" -> MotionSource.NEURAL_BAND
                "unknown" -> MotionSource.UNKNOWN
                else -> MotionSource.GLASSES
            }
            samples.add(
                MotionSample(
                    timestampNs = ts,
                    accelerometer = acc,
                    gyroscope = gyro,
                    magnetometer = mag,
                    orientation = ori,
                    source = src,
                ),
            )
        }
        glasses.services.motion.setMotionFeed(samples, loop = loop)
    }

    fun mockSimulateSpeech(deviceId: String, text: String, isFinal: Boolean, confidence: Float) {
        mockDevices[deviceId]?.services?.speech?.simulateTranscription(
            text = text,
            isFinal = isFinal,
            confidence = confidence,
        )
    }

    fun mockSimulateSpeechLocale(deviceId: String, locale: String) {
        mockDevices[deviceId]?.services?.speech?.setLocale(locale)
    }

    fun mockSimulateVoiceLaunch(deviceId: String): String? {
        return mockDevices[deviceId]?.services?.voiceInvocation?.simulateLaunchAppAction()
    }

    fun dispose() {
        disconnect()
        stopVoiceInvocations()
        cancelJobList(coreJobs)
        deviceMetadataJobs.values.forEach { it.cancel() }
        deviceMetadataJobs.clear()
        scope.cancel()
    }

    // -----------------------------------------------------------------------
    // Buffer & Image Conversion Helpers
    // -----------------------------------------------------------------------

    private fun copyByteBuffer(buffer: ByteBuffer): ByteArray {
        val dup = buffer.duplicate()
        val bytes = ByteArray(dup.remaining())
        dup.get(bytes)
        return bytes
    }

    private fun i420ToJpeg(i420: ByteArray, width: Int, height: Int, quality: Int): ByteArray? {
        if (width <= 0 || height <= 0) return null
        val frameSize = width * height
        val expectedSize = frameSize + (frameSize / 2)
        if (i420.size < expectedSize) return null

        val nv21 = ByteArray(expectedSize)
        System.arraycopy(i420, 0, nv21, 0, frameSize)
        val quarter = frameSize / 4
        var uIndex = frameSize
        var vIndex = frameSize + quarter
        var outIndex = frameSize
        for (i in 0 until quarter) {
            nv21[outIndex++] = i420[vIndex++]
            nv21[outIndex++] = i420[uIndex++]
        }

        val yuvImage = YuvImage(nv21, ImageFormat.NV21, width, height, null)
        val out = ByteArrayOutputStream()
        yuvImage.compressToJpeg(Rect(0, 0, width, height), quality, out)
        return out.toByteArray()
    }

    // -----------------------------------------------------------------------
    // Enum & Device Serialization Helpers
    // -----------------------------------------------------------------------

    private fun parsePermission(name: String): Permission? = when (name) {
        "camera" -> Permission.CAMERA
        "microphone" -> Permission.MICROPHONE
        else -> null
    }

    private fun mapPermissionStatus(status: PermissionStatus): String = when (status) {
        PermissionStatus.Granted -> "granted"
        PermissionStatus.Denied -> "denied"
    }

    private fun mapRegistrationState(state: RegistrationState): String = when (state) {
        RegistrationState.UNAVAILABLE -> "unavailable"
        RegistrationState.AVAILABLE -> "available"
        RegistrationState.REGISTERING -> "registering"
        RegistrationState.UNREGISTERING -> "available"
        RegistrationState.REGISTERED -> "registered"
    }

    private fun mapSessionState(state: DeviceSessionState): String = when (state) {
        DeviceSessionState.IDLE -> "idle"
        DeviceSessionState.STARTING -> "starting"
        DeviceSessionState.STARTED -> "started"
        DeviceSessionState.PAUSED -> "paused"
        DeviceSessionState.STOPPING -> "stopping"
        DeviceSessionState.STOPPED -> "stopped"
    }

    private fun mapCameraState(state: CameraState): String = when (state) {
        CameraState.STARTING -> "starting"
        CameraState.STARTED -> "started"
        CameraState.STOPPING -> "stopping"
        CameraState.STOPPED -> "stopped"
    }

    private fun mapStreamState(state: StreamState): String = when (state) {
        StreamState.STOPPED -> "stopped"
        StreamState.STARTING -> "starting"
        StreamState.STARTED -> "started"
        StreamState.STREAMING -> "streaming"
        StreamState.PAUSED -> "paused"
        StreamState.STOPPING -> "stopping"
        StreamState.CLOSED -> "closed"
    }

    private fun mapMotionState(state: MotionState): String = when (state) {
        MotionState.STOPPED -> "stopped"
        MotionState.STARTING -> "starting"
        MotionState.STARTED -> "started"
        MotionState.PAUSED -> "paused"
        MotionState.STOPPING -> "stopping"
    }

    private fun mapMotionSource(src: MotionSource): String = when (src) {
        MotionSource.GLASSES -> "glasses"
        MotionSource.NEURAL_BAND -> "neuralBand"
        MotionSource.UNKNOWN -> "unknown"
    }

    private fun mapInputsState(state: InputsState): String = when (state) {
        InputsState.INACTIVE -> "inactive"
        InputsState.ACTIVATING -> "activating"
        InputsState.ACTIVE -> "active"
        InputsState.DEACTIVATING -> "deactivating"
    }

    private fun mapInputSource(src: InputSource): String = when (src) {
        InputSource.CAPTOUCH -> "captouch"
        InputSource.NEURAL_BAND -> "neuralBand"
        InputSource.CAPTURE_BUTTON -> "captureButton"
        InputSource.ACTION_BUTTON -> "actionButton"
        InputSource.NEURAL_BAND_DRAG -> "neuralBandDrag"
        InputSource.UNKNOWN -> "unknown"
    }

    private fun serializeInputEvent(event: InputEvent): JSONObject {
        val obj = JSONObject()
            .put("source", mapInputSource(event.source))
            .put("timestampMs", event.timestampMs)
        when (event) {
            is InputEvent.Nav -> {
                obj.put("type", "nav")
                val dir = when (event.direction) {
                    NavDirection.UP -> "up"
                    NavDirection.DOWN -> "down"
                    NavDirection.LEFT -> "left"
                    NavDirection.RIGHT -> "right"
                }
                obj.put("direction", dir)
            }
            is InputEvent.Select -> obj.put("type", "select")
            is InputEvent.Back -> obj.put("type", "back")
            is InputEvent.Button -> obj.put("type", "button").put("button", "action")
            is InputEvent.Capture -> {
                obj.put("type", "capture")
                val pt = when (event.pressType) {
                    CapturePressType.SHORT_PRESS -> "shortPress"
                    CapturePressType.HOLD -> "hold"
                    CapturePressType.DOUBLE_PRESS -> "doublePress"
                }
                obj.put("pressType", pt)
            }
            is InputEvent.Drag -> {
                obj.put("type", "drag")
                val act = when (event.action) {
                    DragAction.DOWN -> "down"
                    DragAction.MOVE -> "move"
                    DragAction.UP -> "up"
                }
                obj.put("action", act)
                    .put("x", event.x.toDouble())
                    .put("y", event.y.toDouble())
                    .put("dx", event.dx.toDouble())
                    .put("dy", event.dy.toDouble())
            }
        }
        return obj
    }

    private fun mapSpeechState(state: SpeechState): String = when (state) {
        SpeechState.STARTING -> "starting"
        SpeechState.STARTED -> "started"
        SpeechState.STOPPING -> "stopping"
        SpeechState.STOPPED -> "stopped"
    }

    private fun mapDisplayState(state: DisplayState): String = when (state) {
        DisplayState.STARTING -> "starting"
        DisplayState.STARTED -> "started"
        DisplayState.STOPPING -> "stopping"
        DisplayState.STOPPED -> "stopped"
        else -> "stopped"
    }

    private fun serializeDevice(id: String, device: Device?): JSONObject {
        val obj = JSONObject().put("id", id)
        if (device == null) {
            return obj
                .put("name", id)
                .put("deviceType", "unknown")
                .put("linkState", "disconnected")
                .put("compatibility", "undefined")
                .put("supportsDisplay", false)
        }
        obj.put("name", device.name.ifEmpty { id })
        obj.put(
            "deviceType",
            when (device.deviceType.name) {
                "RAYBAN_META" -> "rayBanMeta"
                "OAKLEY_META_HSTN" -> "oakleyMetaHSTN"
                "OAKLEY_META_VANGUARD" -> "oakleyMetaVanguard"
                "META_RAYBAN_DISPLAY" -> "metaRayBanDisplay"
                "RAYBAN_META_OPTICS" -> "rayBanMetaOptics"
                "META_GLASSES" -> "metaGlasses"
                else -> "unknown"
            },
        )
        obj.put(
            "linkState",
            when (device.linkState) {
                LinkState.CONNECTED -> "connected"
                LinkState.CONNECTING -> "connecting"
                LinkState.DISCONNECTED -> "disconnected"
            },
        )
        obj.put(
            "compatibility",
            when (device.compatibility) {
                DeviceCompatibility.COMPATIBLE -> "compatible"
                DeviceCompatibility.DEVICE_UPDATE_REQUIRED -> "deviceUpdateRequired"
                DeviceCompatibility.SDK_UPDATE_REQUIRED -> "sdkUpdateRequired"
                else -> "undefined"
            },
        )
        obj.put("supportsDisplay", device.isDisplayCapable())
        device.batteryLevel?.let { obj.put("batteryLevel", it) }
        obj.put(
            "chargingState",
            when (device.chargingState) {
                ChargingState.CHARGING -> "charging"
                ChargingState.NOT_CHARGING -> "notCharging"
                else -> "unknown"
            },
        )
        obj.put(
            "donState",
            when (device.donState) {
                DonState.DONNED -> "donned"
                DonState.DOFFED -> "doffed"
                else -> "unknown"
            },
        )
        obj.put(
            "hingeState",
            when (device.hingeState) {
                HingeState.OPEN -> "open"
                HingeState.CLOSED -> "closed"
                else -> "unknown"
            },
        )
        obj.put(
            "thermalLevel",
            when (device.thermalLevel) {
                ThermalLevel.NONE -> "none"
                ThermalLevel.LIGHT -> "light"
                ThermalLevel.MODERATE -> "moderate"
                ThermalLevel.SEVERE -> "severe"
                ThermalLevel.CRITICAL -> "critical"
                ThermalLevel.EMERGENCY -> "emergency"
                ThermalLevel.SHUTDOWN -> "shutdown"
                else -> "unknown"
            },
        )
        return obj
    }
}
