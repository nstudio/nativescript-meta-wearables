#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ANDROID_SRC="${ROOT_DIR}/packages/nativescript-meta-wearables/native-src/android"
OUT_AAR="${ROOT_DIR}/packages/nativescript-meta-wearables/platforms/android/nativescript_meta_wearables.aar"

export ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
export ANDROID_SDK_ROOT="${ANDROID_HOME}"

echo "Building Android Kotlin bridge AAR against MWDAT 1.1.1..."
(cd "$ANDROID_SRC" && ./gradlew :library:assembleRelease --console=plain)

cp "${ANDROID_SRC}/library/build/outputs/aar/library-release.aar" "$OUT_AAR"
ls -lh "$OUT_AAR"
echo "✓ Built ${OUT_AAR}"
