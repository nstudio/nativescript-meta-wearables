#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SWIFT_SRC="${ROOT_DIR}/packages/nativescript-meta-wearables/platforms/ios/src/NSCMetaWearables.swift"
META_IOS_REPO="${META_IOS_REPO:-/Users/nstudio/Documents/github/meta/meta-wearables-dat-ios}"
MWDAT_TAG="${MWDAT_TAG:-1.1.1}"

if [[ ! -d "$META_IOS_REPO/.git" ]]; then
  echo "Meta iOS SDK repo not found at $META_IOS_REPO. Set META_IOS_REPO to verify."
  exit 1
fi

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

echo "Extracting MWDAT ${MWDAT_TAG} XCFrameworks from ${META_IOS_REPO}..."
git -C "$META_IOS_REPO" archive "$MWDAT_TAG" \
  MWDATCore.xcframework \
  MWDATCamera.xcframework \
  MWDATMotion.xcframework \
  MWDATInputs.xcframework \
  MWDATSpeech.xcframework \
  MWDATDisplay.xcframework \
  MWDATMockDevice.xcframework | tar -x -C "$TMP_DIR"

FRAMEWORK_FLAGS=()
while IFS= read -r slice; do
  FRAMEWORK_FLAGS+=(-F "$slice")
done < <(find "$TMP_DIR" -maxdepth 2 -type d -path '*.xcframework/ios-*-simulator' | sort)

echo "Typechecking & SIL-verifying NSCMetaWearables.swift (Swift 6, iOS 17.2 simulator)..."
xcrun swiftc -emit-sil -Onone -o /dev/null \
  -sdk "$(xcrun --sdk iphonesimulator --show-sdk-path)" \
  -target arm64-apple-ios17.2-simulator \
  -swift-version 6 \
  -module-name NSCMetaWearablesBridge \
  -parse-as-library \
  "${FRAMEWORK_FLAGS[@]}" \
  "$SWIFT_SRC"

echo "✓ NSCMetaWearables.swift compiled cleanly through SIL against MWDAT ${MWDAT_TAG}!"
