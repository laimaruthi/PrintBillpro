# PrintBill Pro — Tauri v2 Windows `.exe` Build Setup

This folder contains the Tauri v2 desktop wrapper configuration (with SQLite plugin) for **PrintBill Pro**.

## Prerequisites (one-time on Windows build PC)
1. Install **Microsoft C++ Build Tools** (Desktop development with C++ workload).
2. Install **Rust** via `winget install Rustlang.Rustup`.
3. Convert `../public/app-icon.jpg` to PNG/ICO icons using:
   ```powershell
   npx @tauri-apps/cli icon ../public/app-icon.jpg
   ```
4. Build the Windows `.exe` / `.msi` installer from `apps/desktop`:
   ```powershell
   pnpm add -D @tauri-apps/cli
   pnpm exec tauri build
   ```

The installer will be emitted under `src-tauri/target/release/bundle/nsis/` (`.exe`) and `msi/`.

## GitHub Releases Auto-Update Setup
1. **Generate updater signing keys** (run once):
   ```powershell
   npx @tauri-apps/cli signer generate -w ~/.tauri/printbill.key
   ```
2. Add GitHub Repository Secrets (Settings → Secrets and variables → Actions):
   - `TAURI_SIGNING_PRIVATE_KEY` (contents of `~/.tauri/printbill.key`)
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (the password you chose)
3. Push a version tag (`git tag v1.0.1 && git push origin v1.0.1`) — `.github/workflows/release-desktop.yml` builds the Windows `.exe`/`.msi` installer and publishes the GitHub Release automatically.
4. Inside PrintBill Pro, open **Sync & Settings → Updates** to set your `owner/repo` and check/download new releases (also works without Tauri signing in browser preview mode).
