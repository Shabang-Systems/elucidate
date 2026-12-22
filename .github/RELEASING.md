# Release Elucidate for macOS

Run these commands from the repository root on Apple silicon. Match the version in `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and the Cargo lockfile. Set `releaseVersion` in `package.json` for the landing page. Keep that change local until the assets are ready.

## Sign with Xcode

Sign in to Xcode with access to cloud-managed Developer ID signing for Shabang Systems, LLC (`9TEPY3US76`). The initial archive identifies the embedded `elucidator` executable. Check that Xcode replaced both temporary signatures before submitting the archive.

```sh
bun install --frozen-lockfile
bun scripts/reference.mjs --check
bun test tests
cargo test --locked --manifest-path src-tauri/Cargo.toml --lib
bun run tauri build --bundles app --no-sign
bash scripts/check-macos.sh src-tauri/target/release/bundle/macos/Elucidate.app unsigned
work=$(mktemp -d)
bash scripts/cloud-archive.sh "$work"
archive="$work/Elucidate.xcarchive"
xcodebuild -exportArchive -allowProvisioningUpdates -archivePath "$archive" \
  -exportPath "$work/signed" -exportOptionsPlist "$work/export.plist"
bash scripts/check-macos.sh "$work/signed/Elucidate.app" signed
```

Upload the archive to Apple for notarization. After processing, export the stapled copy. If Xcode reports that processing is pending, retry only the last command.

```sh
xcodebuild -exportArchive -allowProvisioningUpdates -archivePath "$archive" \
  -exportPath "$work/upload" -exportOptionsPlist "$work/upload.plist"
xcodebuild -exportNotarizedApp -archivePath "$archive" -exportPath "$work/accepted"
```

## Package and verify

The Xcode path ships the stapled app inside an unsigned disk image. The checks verify the Developer ID, timestamp and hardened runtime for the app and sidecar, then run Gatekeeper and exercise the bundled CLI from the mounted volume.

```sh
version=$(plutil -extract version raw package.json)
dmg="Elucidate_${version}_aarch64.dmg"
app="$work/accepted/Elucidate.app"
bash scripts/check-macos.sh "$app"
ELUCIDATE_SIGNED_APP="$app" uvx dmgbuild==2.0.0 -s scripts/dmg.py Elucidate "$work/$dmg"
bash scripts/check-dmg.sh "$work/$dmg"
(cd "$work" && shasum -a 256 "$dmg" > "$dmg.sha256")
```

## Publish

Commit the tested changes. Tag the commit as `v$version`. Upload the verified DMG and its checksum to a draft GitHub release for that tag. Push the commit to `main` and publish the draft. [macOS](workflows/macos.yml) checks the published download. [Documentation](workflows/documentation.yml) checks that both assets are public before deploying the site. If the site check ran before publication, rerun it. Test both download buttons at [elucidate.shabang.io](https://elucidate.shabang.io/).

## Optional signing on GitHub Actions

Pull requests and pushes to `main` run the tests and an unsigned build. To sign the disk image itself on GitHub Actions, use a local Developer ID certificate with a private key. This workflow uses these environment settings.

1. Open [Settings → Environments](https://github.com/Shabang-Systems/elucidate/settings/environments).
2. Create **macos-release**.
3. Restrict deployment to branch `main` and tags matching `v*`.
4. Require a release reviewer if available.
5. Add these four **Environment secrets** there.

| Secret | Value |
| --- | --- |
| `APPLE_CERTIFICATE` | Base64 of the password-protected Developer ID Application `.p12`, including its private key |
| `APPLE_CERTIFICATE_PASSWORD` | Password set when exporting the `.p12` |
| `APPLE_ID` | Apple Account email with access to Shabang Systems, LLC |
| `APPLE_PASSWORD` | An [app-specific password](https://account.apple.com/) for that account |

Use team **Shabang Systems, LLC** (`9TEPY3US76`). The workflow checks for **Developer ID Application: Shabang Systems, LLC (9TEPY3US76)**. Apple Development certificates only cover development. See [Apple’s Developer ID guide](https://developer.apple.com/developer-id/) and [Tauri’s signing guide](https://v2.tauri.app/distribute/sign/macos/).

In Keychain Access, open **My Certificates**. Expand the Developer ID Application certificate and check for its private key. Export the pair as a password-protected `.p12`. Copy the encoded file directly to the clipboard.

```sh
base64 -i /path/to/DeveloperID.p12 | pbcopy
```

Paste into `APPLE_CERTIFICATE`, then clear the clipboard. Keep the key and passwords outside Git.

## Check a build

1. Open [Actions → macOS](https://github.com/Shabang-Systems/elucidate/actions/workflows/macos.yml).
2. Choose **Run workflow** on `main` and enable **Sign**.
3. Review the commit before approving the signing job.
4. Download **Elucidate-macOS** and unzip it.
5. Run `shasum -a 256 -c *.dmg.sha256` in that folder.
6. Mount the DMG and drag Elucidate into Applications.
7. Eject the disk image and launch the app.

The signing job imports the certificate into a temporary keychain. It signs `Contents/MacOS/elucidator` before signing the containing app with hardened runtime, creates the disk image and signs it. Apple notarizes the complete DMG. The workflow staples the ticket and checks Gatekeeper before uploading the artifact. The **unsigned-macos** archive only transfers the build between jobs.

### Elucidate 0.1.0

Xcode cloud-signed the Apple silicon app for Shabang Systems, LLC. Apple notarized the app, and Xcode attached its ticket before packaging. The outer disk image is unsigned. To check the original release, download both assets from [v0.1.0](https://github.com/Shabang-Systems/elucidate/releases/tag/v0.1.0) and run `shasum -a 256 -c Elucidate_0.1.0_aarch64.dmg.sha256`.

The SHA-256 digest of `Elucidate_0.1.0_aarch64.dmg` is `8b6518736aa6142ed7dbece99488daca1ed2828949f137bb169d9d240b7674bb`.

## Installer artwork

Local Tauri builds and the headless CI packager share the icon, positions and background in `src-tauri/tauri.conf.json`. The mounted volume uses the app’s icon. Finder controls the downloaded file’s icon.

To redraw the two background sizes after changing the wording or connector, run these commands from the repository root.

```sh
bunx playwright-core@1.66.0 install webkit
bun --install=force scripts/installer.tsx
```

Commit `src-tauri/icons/installer.tiff`. The file contains both the standard and Retina artwork. Both packagers copy it directly. To verify both resolutions, run `tiffutil -info src-tauri/icons/installer.tiff` on macOS.

To preview the release layout without Finder or a tiling window manager resizing the window, run the same packager as CI. This creates an unsigned test image.

```sh
bun run tauri build --bundles app --no-sign
uvx dmgbuild==2.0.0 -s scripts/dmg.py Elucidate /tmp/Elucidate-preview.dmg
```
