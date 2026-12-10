# nativescript-meta-wearables

nStudio NativeScript plugin workspace for **Meta Wearables Device Access Toolkit (DAT) SDK 1.1.1**.

## Packages

- [`@nstudio/nativescript-meta-wearables`](packages/nativescript-meta-wearables) — Cross-platform iOS (`MWDAT*` Swift Package) and Android (`com.meta.wearable:mwdat-*:1.1.1`) NativeScript plugin for Meta AI Glasses.
- [`apps/demo`](apps/demo) — NativeScript demo app showcasing registration, camera streaming, photo capture, motion telemetry, inputs, speech, and `MockDeviceKit` testing.

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
```

### Rebuilding / Verifying Native Bridges

- **Android Kotlin AAR** (compiles `packages/nativescript-meta-wearables/native-src/android` against Maven Central `com.meta.wearable:mwdat-*:1.1.1` into `platforms/android/nativescript_meta_wearables.aar`):
  ```bash
  npm run build:android-native
  ```
- **iOS Swift 6 SIL verification** (verifies `platforms/ios/src/NSCMetaWearables.swift` against `MWDAT*.xcframework` 1.1.1):
  ```bash
  META_IOS_REPO=/path/to/meta-wearables-dat-ios npm run verify:ios-native
  ```

## Publishing to npm (OIDC Trusted Publishing)

This workspace uses GitHub Actions OIDC Trusted Publishing in [`.github/workflows/publish.yml`](.github/workflows/publish.yml) with npm provenance (`NPM_CONFIG_PROVENANCE=true`) — no static npm tokens required.

### One-time setup on npmjs.com

Under **Package Settings → Trusted Publisher → GitHub Actions** for `@nstudio/nativescript-meta-wearables`:
- **Organization or user**: `nstudio`
- **Repository**: `nativescript-meta-wearables`
- **Workflow filename**: `publish.yml`
- **Environment name**: `npm-publish`

### Releasing

1. Push changes to `main` (and optionally add a `## <version>` section to `packages/nativescript-meta-wearables/CHANGELOG.md`).
2. Run the **Publish to npm (OIDC)** workflow with `dry_run: true` to test, build, and verify the tarball.
3. Re-run with `dry_run: false` to publish via OIDC and automatically tag + create the GitHub Release.

## Meta Wearables Docs MCP

Meta provides a public remote docs MCP server (no auth required) for live DAT documentation search:
`https://mcp.developer.meta.com/wearables`
