import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "io.nstudio.plugins.metawearables"
    compileSdk = 36

    defaultConfig {
        minSdk = 31
        consumerProguardFiles("consumer-rules.pro")
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_17
    }
}

val mwdatVersion = "1.1.1"

dependencies {
    compileOnly("androidx.activity:activity-ktx:1.10.1")
    compileOnly("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    compileOnly("com.meta.wearable:mwdat-core:$mwdatVersion")
    compileOnly("com.meta.wearable:mwdat-camera:$mwdatVersion")
    compileOnly("com.meta.wearable:mwdat-motion:$mwdatVersion")
    compileOnly("com.meta.wearable:mwdat-inputs:$mwdatVersion")
    compileOnly("com.meta.wearable:mwdat-speech:$mwdatVersion")
    compileOnly("com.meta.wearable:mwdat-display:$mwdatVersion")
    compileOnly("com.meta.wearable:mwdat-mockdevice:$mwdatVersion")
}
