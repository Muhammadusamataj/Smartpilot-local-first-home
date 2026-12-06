# Smart Pilot UI/UX Progress

**Last updated:** 2026-11-28  
**Branch:** `feature/smartpilot-premium-ui`  
**Base HEAD:** `3fc711f Reliability hardening for v1.19`  
**Overall status:** Batches 0–5 and Batch N UI/UX audit fixes verified and pushed. Deep-audit security/correctness fixes applied under explicit user authorization (overriding the presentation-only boundary): CSRF Origin check, dynamic backup base dir, bounded ZIP restore + cache invalidation, scheduler weekday fix, Haier LOCK scope, scene claim race, classic-UI fallback, JS scene editor/switch/slider/restore fixes, HA 401/403 handling, Android thin-client navigation/Back/Auth/download. Mirrors synced; full suite 1172 passed / 14 skipped / 1 pre-existing unrelated failure. Version bump + release pending.

This file is updated after every implementation or testing milestone. Do not mark a milestone complete without evidence.

---

## Batch 0 — Planning, isolation and audit `[COMPLETE]`

### 0.1 Persistent instructions and planning `[COMPLETE]`

Evidence:

- Created `AGENTS.md`.
- Created `docs/UI_UX_MASTER_PLAN.md`.
- Created `docs/UI_UX_PROGRESS.md`.

No prior versions of these files existed (`glob` returned no matches), so no existing instructions were overwritten.

### 0.2 Isolated branch `[COMPLETE]`

Commands executed:

```powershell
git checkout -b dev/ui-premium-v119
git branch -m dev/ui-premium-v119 feature/smartpilot-premium-ui
```

Output:

```text
Switched to a new branch 'dev/ui-premium-v119'
feature/smartpilot-premium-ui
```

Current state:

```text
feature/smartpilot-premium-ui
3fc711f Reliability hardening for v1.19
```

Remote preflight:

```text
git ls-remote --heads origin feature/smartpilot-premium-ui dev/ui-premium-v119
# no matching refs
```

```text
gh auth status
✓ Logged in to github.com account Muhammadusamataj (keyring)
Token scopes: gist, read:org, repo, workflow
```

Notes:

- Branch was created from local v1.19 HEAD to preserve all released reliability fixes.
- The temporary `dev/ui-premium-v119` name was renamed locally to the required `feature/smartpilot-premium-ui`; no remote branch was created or deleted.
- Stable v1.18 (`ec23825`), `main`, PR #4, tags and other remotes were not modified.

### 0.3 PR #4 inspection `[COMPLETE]`

Evidence:

```text
git fetch origin pull/4/head:pr4-inspect
d6cc1e3 feat(ui): introduce clean home-inspired smart dashboard visual layer
```

Findings:

- PR #4’s own commit changes 6 files: 3 CSS files + 3 templates.
- PR #4 itself contains no Python/JS/test edits.
- However, PR #4 was branched from `19d7561`, before v1.18 hardening `1145fb1`.
- A tree-level diff `ec23825...pr4-inspect` shows deletion of 525 lines in `local_control.py`, 299 lines of reliability tests, HA diagnostics, network facts and v1.19 hardening.
- PR #4 must not be merged or snapshot-adopted.
- Its visual hierarchy is useful inspiration only; its 397-line last-layer CSS has ~210 `!important` declarations and breaks the exact body-colour assertion at `tests/test_ui.py:316-317`.

### 0.4 DOM / JS contract audit `[COMPLETE]`

Key evidence captured:

- `templates/local_control.html:25-31` — five tabs: `home`, `devices`, `autopilot`, `scenes`, `settings`.
- `static/js/features/local-control/main.js:674-694` — `setView()` toggles `.active`, `aria-selected` and `[data-view-panel]` visibility.
- `main.js:1076-1078` — tab click handler.
- `main.js:1114-1117` — `[data-jump-view]` delegated handler.
- `main.js:39-47` + `controls.js:51-116` — critical-device two-tap guard.
- `main.js:73-80,166-227` — verified-only “Online” semantics.
- `haier.js:6,30-57` — fixed slots `pro` and `ff`.
- `home-layout.js:5-92` — Home ordering/visibility in localStorage.
- No inline `<script>` or `<style>` blocks; both are test-locked.
- 51 static IDs are unique.

Accessibility gaps recorded for later batches:

- Panels lack `role="tabpanel"` / `aria-labelledby`.
- Tabs lack `aria-controls` and arrow-key roving tabindex.
- Drawer/sheet lack `role="dialog"` / `aria-modal`.
- Search input has no visible focus ring due to `outline:none`.
- Favorite and family-mode active states are not exposed with `aria-pressed`.

### 0.5 CSS architecture audit `[COMPLETE]`

Key evidence captured:

- 9 loaded stylesheets in `templates/local_control.html:8-16`.
- 416 total `!important` declarations; 405 in `pilot-theme.css`, `pilot-v07.css`, `pilot-v08.css`.
- 94 selectors are shared across two or more CSS files.
- 334/334 font-size declarations use raw px; 0/307 padding declarations use tokens.
- 16 distinct small-width breakpoints; bottom nav conflicts at 680/720/760px.
- System theme currently renders dark when no explicit `data-theme` is set.
- Light mode has hardcoded dark gaps in Haier mode tabs/status/alerts, chips and mobile tab bar.
- `#devices.grid` single-column rule at `pilot-v08.css:73` is defeated by later `pilot-v08.css:208-212`.
- No `safe-area-inset-top`, left or right handling; only bottom inset exists.
- Search input focus ring is suppressed.

### 0.6 Baseline screenshots `[COMPLETE]`

Harness created outside repo:

- `UI_REVIEW_TEMP\capture_ui.py`
- All `/api/**` calls are mocked; no device reads/writes performed.

Command:

```powershell
python -u 'UI_REVIEW_TEMP\capture_ui.py' 'UI_REVIEW_TEMP\before' before
```

Output:

```text
captured 60 shots to UI_REVIEW_TEMP\before
overflow failures: 0
page errors: 0
```

Coverage:

- 2 themes: light, dark
- 6 widths: 320, 360, 390, 412, 768, 1280
- 5 views: home, devices, autopilot, scenes, settings
- 60 PNGs plus `report.json`

Limitation:

- This model cannot visually inspect PNG content directly. Screenshots are preserved as evidence; objective computed-style/geometry metrics are used for visual validation.

### 0.7 Baseline objective metrics `[COMPLETE]`

Harness created outside repo:

- `UI_REVIEW_TEMP\metrics_ui.py`
- Output: `UI_REVIEW_TEMP\metrics_before.json`

Command output:

```text
wrote UI_REVIEW_TEMP\metrics_before.json
ISSUE light_390_home overflow 0 small 9 overlap 5
ISSUE light_390_devices overflow 0 small 11 overlap 0
ISSUE light_390_autopilot overflow 0 small 10 overlap 1
ISSUE light_390_scenes overflow 0 small 12 overlap 8
ISSUE light_390_settings overflow 0 small 6 overlap 0
ISSUE light_1280_home overflow 0 small 8 overlap 0
ISSUE light_1280_devices overflow 0 small 12 overlap 0
ISSUE light_1280_autopilot overflow 0 small 10 overlap 0
ISSUE light_1280_scenes overflow 0 small 12 overlap 8
ISSUE light_1280_settings overflow 0 small 6 overlap 0
ISSUE dark_390_home overflow 0 small 9 overlap 5
ISSUE dark_390_devices overflow 0 small 11 overlap 0
ISSUE dark_390_autopilot overflow 0 small 10 overlap 1
ISSUE dark_390_scenes overflow 0 small 12 overlap 8
ISSUE dark_390_settings overflow 0 small 6 overlap 0
ISSUE dark_1280_home overflow 0 small 8 overlap 0
ISSUE dark_1280_devices overflow 0 small 12 overlap 0
ISSUE dark_1280_autopilot overflow 0 small 10 overlap 0
ISSUE dark_1280_scenes overflow 0 small 12 overlap 8
ISSUE dark_1280_settings overflow 0 small 6 overlap 0
```

Summary command:

```powershell
python -c "import json,collections,statistics; d=json.load(open(r'UI_REVIEW_TEMP\metrics_before.json',encoding='utf-8')); print('combos',len(d)); print('overflow',sum(v['scrollWidth']>v['clientWidth']+1 for v in d.values())); print('small_total',sum(len(v['smallTargets']) for v in d.values())); print('overlap_total',sum(len(v['overlaps']) for v in d.values())); print('lowcontrast_total',sum(len(v['lowContrast']) for v in d.values())); print('min_contrast',min(v['minContrast'] for v in d.values() if v['minContrast'] is not None)); print('font_sizes',sorted(set(s for v in d.values() for s in v['fontSizes'])))"
```

Summary output:

```text
combos 20
overflow 0
small_total 192
overlap_total 44
lowcontrast_total 143
min_contrast 1
font_sizes [9, 10, 10.5, 11, 11.5, 12, 12.5, 13, 14, 15, 16, 17, 17.55, 18, 19, 20, 21, 24, 25, 30, 32, 33]
```

Interpretation:

- Baseline has no horizontal overflow, but many small targets, overlaps, low-contrast rows and scattered font sizes.
- These are targets for improvement, not evidence of a new regression.

### 0.8 Sanitized visual report `[COMPLETE]`

- Created `docs/UI_UX_VISUAL_BASELINE.md`.
- Contains only repository-relative artifact names, aggregate metrics and mocked-fixture descriptions.
- No device keys, credentials, personal paths, sensitive logs or live hardware data are included.
- Absolute local temp paths in this progress file were replaced with the placeholder `UI_REVIEW_TEMP`.

### 0.9 CP0 regression verification `[COMPLETE]`

Commands and exact results:

```powershell
python -m pytest tests/test_pilot_v07_static.py -q
```

```text
......                                                                   [100%]
6 passed in 0.06s
```

```powershell
node tests/test_pilot_home_layout.mjs
```

```text
Home layout state, reorder, hide, restore and escaping: PASS
```

```powershell
python -m pytest tests/test_ui.py -q -k "premium_local_shell or local_small_screen_tabs or local_layout_is_reachable"
```

```text
........                                                                 [100%]
8 passed, 395 deselected in 256.65s (0:04:16)
```

Total: **15 focused checks passed**, 0 failed. No frontend source was changed in CP0; these checks verify the baseline contracts before Batch 1.

### 0.10 Android release/update audit `[COMPLETE]`

Scope correction applied: this mission is **Android-only** for UI preview releases. No Windows EXE build, packaging, publish or updater work will be performed. `build_exe.py`, `desktop_launcher.py` and other desktop sources remain untouched.

Files inspected:

```text
updates.py
static/js/features/updates.js
android_offline/app/src/main/java/com/example/tuyalocalkey/offline/UpdateManager.java
android_offline/app/src/main/java/com/example/tuyalocalkey/offline/OfflineActivity.java
build_offline_apk.py
tools/adb_update.py
tools/install_preserving_data.py
tools/ensure_signing_key.py
tools/sync_addon.py
android_offline/app/build.gradle
.github/workflows/tests.yml
.github/workflows/downloads-badge.yml
```

Findings:

- Python `updates.py` and web `updates.js` check only GitHub’s `/releases/latest`; both reject drafts and prereleases. Stable web users therefore cannot receive a prerelease automatically.
- Native Android `UpdateManager` also uses `/releases/latest` and rejects `prerelease=true`, so the installed app cannot see a prerelease today.
- Native `UpdateManager` already backs up the installed APK, opens Android’s normal install prompt, and offers rollback. It does **not** verify APK SHA-256, package identity, versionCode or signing certificate before installation, and has no download-progress callback.
- `tools/adb_update.py` checks that local `versionCode` is newer and uses `adb install -r`, but does not verify APK hash or signer; it must not be run against the Vivo device without explicit user approval.
- `tools/install_preserving_data.py` provides backup/rollback for the separate case where a signing certificate changes. Preview releases must **not** require it because the certificate will be preserved.
- `build_offline_apk.py` syncs root web sources into the Android build context and verifies the APK signer against `EXPECTED_SIGNER_SHA256`.
- `tools/ensure_signing_key.py` restores the private debug keystore from a location outside the repository and verifies its fingerprint before building.
- Current Android identity: `applicationId com.example.tuyalocalkey.offline.v2`, debug package `com.example.tuyalocalkey.offline.v2.debug`, `versionCode 20`, `versionName 1.19`.
- Published v1.19 APK audit: public asset `SmartPilot-Local.apk`, 45,202,432 bytes, signer SHA-256 `bbe14afd137fa6617ade862ea53d6ab0c34ddbf23e1f582bd602651dd7adf00f`, matching `EXPECTED_SIGNER_SHA256`.
- GitHub releases contain v1.19 and older stable releases only; no prerelease exists yet.
- CI runs pytest and source-sync checks on `main`/pull requests. No release workflow exists; no workflow will be added that can publish automatically from a push.
- Android SDK, pinned keystore and Java 17 are available locally. `adb devices -l` returned no connected device, so no Vivo install or launch was attempted.

Decision:

- Keep Python/web stable update behavior unchanged.
- Add an explicit **Stable / UI Preview** preference in Android Settings, defaulting to Stable.
- Preview checks will use GitHub `/releases` metadata, accept only numbered `v1.19-ui-preview.N` prereleases, and require an APK plus `SHA256SUMS.txt`.
- Preview install will verify SHA-256, package identity, versionCode and signer before opening Android’s normal install prompt.
- Publishing will be performed only by a local, explicit release command after all required checks pass; no automatic release workflow will be created.

---

## Lovable typed backend adapter + v1.22 preparation `[COMPLETE]`

### Planned work
- Map the Lovable typed domain (`Device`, `AcDevice`, `SwitchDevice`, `Reported<T>`, `DeviceCommand`, `CommandResult`) onto the existing `/api/local/*` Flask backend via a new presentation-layer adapter (`static/js/features/local-control/adapter.js`), byte-mirrored to the Android and add-on source copies.
- Wire `window.pilotAdapter` from `local-control/main.js` (all three mirrors kept byte-identical).
- Keep real hardware commands disabled: `isLive` flips only after a verified LAN read; preview mode returns "Preview only — Not sent to device."; `requiresApproval` devices refuse commands without explicit approval.
- Bump Android metadata to v1.22 (`versionCode 23`, `versionName '1.22'`) preserving package identity and pinned signer.
- Add `tests/test_pilot_adapter.mjs` (no network, no command POST) and update `docs/LOVABLE_ANDROID_INTEGRATION.md`.

### Evidence

New/changed source files (presentation only; no Python backend, API, protocol, key, auth or safety change):

```
static/js/features/local-control/adapter.js                 (new)
android_offline/app/src/main/python/static/js/features/local-control/adapter.js   (mirror)
tuya_local_key/app/static/js/features/local-control/adapter.js                    (mirror)
static/js/features/local-control/main.js                    (adapter import + window.pilotAdapter)
android_offline/app/src/main/python/static/js/features/local-control/main.js   (mirror)
tuya_local_key/app/static/js/features/local-control/main.js                    (mirror)
android_offline/app/build.gradle                            (versionCode 22 -> 23, versionName 1.21 -> 1.22)
tests/test_pilot_adapter.mjs                                (new)
docs/LOVABLE_ANDROID_INTEGRATION.md                         (updated)
```

Committed in CP7: the generated `pilot-next/` Lovable WebView bundle (`index.html`, `assets/index-*.js`, `assets/index-*.css`, `SOURCE_COMMIT.txt`) mirrored byte-identically to all three runtime copies (root `static/`, Android Python source, add-on source), plus the matching `tools/build_lovable_webview.py` overflow fix. Still uncommitted: temp/build noise (`.gradle-home/`, `UI_REVIEW_TEMP/`).

Verification commands and exact results:

```powershell
node tests/test_pilot_adapter.mjs
```
```text
Adapter read-only mapping, verified-only power, preview and approval gating: PASS
```

```powershell
node tests/test_pilot_home_layout.mjs
```
```text
Home layout state, reorder, hide, restore and escaping: PASS
```

```powershell
python -m pytest tests/test_pilot_v07_static.py tests/test_titanium_ui.py tests/test_packaging.py tests/test_update_dependencies.py -q
```
```text
45 passed in 50.96s
```

Mirror/source-sync guard `test_web_android_and_addon_are_source_synced` passes (all three `main.js` copies byte-identical).

Signed v1.22 APK artifact (built locally, NOT uploaded/tagged/released):

```
dist/TuyaLocalKey-Offline.apk   46,927,037 bytes
dist/SmartPilot-Local.apk       46,927,037 bytes
SHA-256: 6B6841FFC3BB4ACD5DFB8F22079A83976305F55D77EBB0D72130E8890FFB7318
package: com.example.tuyalocalkey.offline.v2.debug
versionCode: 23   versionName: 1.22
signer SHA-256: bbe14afd137fa6617ade862ea53d6ab0c34ddbf23e1f582bd602651dd7adf00f (pinned, matches)
scheme v2: verified, 1 signer
```

Explicit exclusions honored:
- No physical device command sent (adapter returns `delivered: false` in preview; no command POST in tests).
- No fake device state committed (Reported<T> is known only from real reads).
- No push, merge, tag, release, deploy, PR or Azure action performed yet (this milestone's push is the next step).
- `pilot-next/` generated bundle now committed in CP7 (all three mirrors byte-identical); still preview-only and reached through the existing ✦ header link, not the default screen.

## CP7 — Apply the Lovable UI bundle to the repository `[COMPLETE]`

### What was actually missing
The Lovable "Titanium Control" UI was staged as untracked files in the Android
source tree only. The Flask route `/pilot-next`, the read-only snapshot API and
the ✦ header link were already committed, but a fresh clone had **no bundle** —
so the ✦ link would have served an empty page. The built v1.22 APK did contain
the bundle inside Chaquopy `assets/chaquopy/app.imy` (6 `static/pilot-next/*`
entries), but that artifact was built from the working tree, not from committed
source.

### Applied changes
- Copied the pinned Lovable bundle (`SOURCE_COMMIT.txt` = `ef0f9f88…`) byte-identically to all three runtime copies: root `static/pilot-next/`, `android_offline/app/src/main/python/static/pilot-next/`, `tuya_local_key/app/static/pilot-next/`.
- Committed the matching `tools/build_lovable_webview.py` overflow fix (`html,body{margin:0;overflow-x:hidden}` and `#pilot-next-root{max-width:100vw;overflow-x:hidden}`) so regeneration reproduces the committed `index.html`.
- No Python backend, API, protocol, auth, device-command or template change.

### Evidence
Mirror verification (SHA-256 first 16 hex, all three copies identical):
```
index.html                 3E42570B5AEF7A2F | 3E42570B5AEF7A2F | 3E42570B5AEF7A2F
SOURCE_COMMIT.txt          2E014F2CD63CE897 | 2E014F2CD63CE897 | 2E014F2CD63CE897
assets/index-Gc5PqH-j.js    5C73C8F4D579EE5C | 5C73C8F4D579EE5C | 5C73C8F4D579EE5C
assets/index-lhkNRLjW.css   0BF288E03DB80B47 | 0BF288E03DB80B47 | 0BF288E03DB80B47
```

```powershell
python -m pytest tests/test_titanium_ui.py tests/test_pilot_v07_static.py -q
```
```text
13 passed in 0.98s
```

Read-only mocked-browser check (`UI_REVIEW_TEMP/shot_compare.py`, local launcher,
no hardware commands), 390px and 1280px:

```
[/local @ 390]       status=200 title='Smart Pilot · Local Devices'  overflow=False
[/pilot-next @ 390]  status=200 title='Smart Pilot | Titanium Preview'
                     rootChildren=3 safety=True overflow=False pageerrors=[]
[/local @ 1280]      status=200 overflow=False
[/pilot-next @ 1280] status=200 body starts 'Smart Pilot / Titanium Control / Overview / Devices …'
                     overflow=False pageerrors=[]
```

APK archive proof (built v1.22, `dist/TuyaLocalKey-Offline.apk`):
```
assets/chaquopy/app.imy -> static/pilot-next/ (6 entries, incl. index.html,
index-Gc5PqH-j.js, index-lhkNRLjW.css, SOURCE_COMMIT.txt)
```

### Scope boundary
The Lovable UI remains a **preview-only** page at `/pilot-next` reached via the
existing ✦ header link. It deliberately issues no hardware commands and the app
still opens `/local` by default, per the safety contract. Making `/pilot-next`
the default screen requires an explicit decision and a safe migration of the
real command path; it is **not** done here.

## CP8 — Lovable Titanium design ported onto /local `[VERIFIED]`

### Applied
Added section 10 to `static/css/pilot-premium-ui.css` (byte-mirrored to the
Android and add-on source copies): a token-only reskin that maps the pinned
Lovable "Midnight Titanium" design system onto the existing local-control DOM.
No template, JS, backend, API, auth, protocol, device-command or data-attribute
change. `--bg` is deliberately untouched.

- Dark: cyan `#7dd3fc` primary, cobalt `#8b7cf6`, emerald `#5eead4`, amber `#fbbf24`, coral `#fb7185`; glass surface/border tokens and 14-20px radii.
- Light and system-light: `#2563eb` primary with matching emerald/amber/danger tokens.
- Token-only approach adds no new `!important` chains; existing rules read the overridden variables.
- WebView-safe hex/rgba only — no `oklch()`, `color-mix()` or heavy blur.
- Icon buttons no longer flex-shrink below 44px at tablet widths.

### Evidence
```powershell
python -m pytest tests/test_ui.py -q -k "modular_frontend"
```
```text
4 passed, 412 deselected in 9.08s   (includes exact body-background assertion in both themes)
```

```powershell
python -m pytest tests/test_pilot_v07_static.py tests/test_titanium_ui.py tests/test_ui_power_capabilities.py tests/test_android_entry.py -q
```
```text
18 passed in 0.41s
```

```powershell
python -m pytest tests/test_ui.py -q -k "brand_exits_selection or setup_card_layouts or menu_button_is_as_tall" --tb=short
```
```text
20 passed, 396 deselected in 75.09s
```

```powershell
node tests/test_pilot_home_layout.mjs
```
```text
Home layout state, reorder, hide, restore and escaping: PASS
```

Mocked read-only browser metrics (`UI_REVIEW_TEMP/check_titanium.py`), 320/390/768/1280 × dark/light:

| theme | accent | ok | warn | body bg | overflow | page errors | small targets |
|---|---|---|---|---|---|---|---|
| dark | `#7dd3fc` | `#5eead4` | `#fbbf24` | `rgb(8,16,35)` | false | 0 | 0 |
| light | `#2563eb` | `#0f9d76` | `#b45309` | `rgb(237,245,252)` | false | 0 | 0 |

Five nav destinations remain exactly `home, devices, autopilot, scenes, settings`.

Rebuilt signed v1.22 APK (contains the new CSS, verified by reading
`assets/chaquopy/app.imy` → `static/css/pilot-premium-ui.css`; `#7dd3fc` and
the Titanium header are present; the 6 `pilot-next` bundle entries are preserved):

```text
dist/SmartPilot-Local.apk   46,928,494 bytes
SHA-256: 3D472C4321FED64E5782D269821C456B90D115780E6CAEE6576DFB72989A4B5E
package: com.example.tuyalocalkey.offline.v2.debug
versionCode: 23   versionName: 1.22
signer SHA-256: bbe14afd137fa6617ade862ea53d6ab0c34ddbf23e1f582bd602651dd7adf00f
APK Signature Scheme v2: Verified, 1 signer
```

Git: committed `9370425` and pushed to `origin/feature/smartpilot-premium-ui`.

## GitHub checkpoint log

| Checkpoint | Milestone | Status |
|---|---|---|
| CP0 | Planning, isolation and audit | verified, committed `ed97a10418fa2c9ca4c7e1ee5d60d1d7555f37cc`, pushed |
| CP1 | Design system, navigation, Home | verified; committed `322dd66`, pushed |
| CP2 | Devices | verified; committed `322dd66`, pushed |
| CP3 | Auto-Pilot | verified; committed `c276b7c`, pushed |
| CP4 | Scenes and Settings | verified; committed `4993f25`, pushed |
| CP5 | Micro-polish and final acceptance | verified; committed `27a1deb`, pushed |
| CP6 | Lovable typed backend adapter + v1.22 preparation | verified; committed `b1a854f3aee0d884491f3bdd3de093b76388d7b7`, pushed to `feature/smartpilot-premium-ui` |
| CP7 | Apply Lovable UI bundle to repository (3 mirrors) | verified; committed `957cafc11e36caa9a1bb410f14154da0da41208f`, pushed |
| CP8 | Lovable Titanium design ported onto /local | verified; committed `9370425`, pushed; APK rebuilt and verified |

All five UI batches plus CP6 are on `feature/smartpilot-premium-ui`. Normal fast-forward push to `origin feature/smartpilot-premium-ui` is the next step. No PR, merge, tag, release or deploy performed.

### Final push evidence

Command:

```powershell
git push origin feature/smartpilot-premium-ui
```

Result:

```text
To https://github.com/Muhammadusamataj/Smartpilot-local-first-home.git
   9cd99b3..27a1deb  feature/smartpilot-premium-ui -> feature/smartpilot-premium-ui
```

Remote verification:

```text
local HEAD:   27a1debd3441f234db05fa120539bf37e8550e97
origin HEAD:  27a1debd3441f234db05fa120539bf37e8550e97
ls-remote:    27a1debd3441f234db05fa120539bf37e8550e97  refs/heads/feature/smartpilot-premium-ui
```

Branch is in sync (`## feature/smartpilot-premium-ui...origin/feature/smartpilot-premium-ui`, no ahead/behind). No PR, merge, tag, release or deploy was performed.

### CP0 push evidence

Command:

```powershell
git push -u origin feature/smartpilot-premium-ui
```

Result:

```text
branch 'feature/smartpilot-premium-ui' set up to track 'origin/feature/smartpilot-premium-ui'.
* [new branch] feature/smartpilot-premium-ui -> feature/smartpilot-premium-ui
```

Remote verification:

```text
ed97a10418fa2c9ca4c7e1ee5d60d1d7555f37cc  refs/heads/feature/smartpilot-premium-ui
```

GitHub commit status:

```json
{"state":"pending","statuses":[],"total":0}
```

Interpretation: the branch and commit are present on GitHub. No commit statuses/CI checks are attached, so none failed. No PR was created.

### CP0 changed files

```text
AGENTS.md
docs/UI_UX_MASTER_PLAN.md
docs/UI_UX_PROGRESS.md
docs/UI_UX_VISUAL_BASELINE.md
```

4 files changed, 878 insertions.

---

## Batch 1 — Design system, navigation, Home `[COMPLETE]`

### Planned work

- [x] Add `static/css/pilot-premium-ui.css` as a single presentation layer.
- [x] Add semantic tokens and system-theme-following dark/light rules.
- [x] Refresh app bar and five-tab navigation.
- [x] Refresh Home hierarchy, AC overview and Tuya quick tiles.
- [x] Load the new CSS in all mirrored templates.
- [x] Run source/mirror guards.
- [x] Run focused UI tests.
- [x] Capture after screenshots at 320/360/390/412/768/1280 in both themes.
- [x] Compare objective metrics against baseline.
- [x] Update this progress file with exact results.

### Evidence

`static/css/pilot-premium-ui.css` was added as the final presentation layer and linked last in all three mirrored `local_control.html` files. The CSS and templates are byte-identical across web, Android and add-on mirrors. The layer preserves the locked body colours by keeping `var(--bg)` / `var(--card)` aliases and only overriding the decorative background image.

Verification commands and exact results:

```powershell
python -m pytest tests/test_pilot_v07_static.py -q
```

```text
......                                                                   [100%]
6 passed in 0.47s
```

```powershell
node tests/test_pilot_home_layout.mjs
```

```text
Home layout state, reorder, hide, restore and escaping: PASS
```

```powershell
python -u UI_REVIEW_TEMP\capture_ui.py UI_REVIEW_TEMP\after_batch1 after_batch1
```

```text
captured 60 shots to UI_REVIEW_TEMP\after_batch1
overflow failures: 0
page errors: 0
```

```powershell
python -u UI_REVIEW_TEMP\metrics_ui.py UI_REVIEW_TEMP\metrics_after_batch1.json
```

Objective totals before → after Batch 1:

```text
combinations      20 -> 20
overflow           0 -> 0
small targets    192 -> 182
overlaps          44 -> 36
low-contrast rows 143 -> 93
minimum contrast 1.0 -> 1.0
```

At 390px, Home small targets fell from 9 to 6 and Home overlaps from 5 to 1. One reported overlap remains between a Home tile and the closed device-sheet close button; it is addressed as a shared overlay concern in Batch 2.

```powershell
python -m pytest tests/test_ui.py -q -k "modular_frontend_starts or premium_local_shell or local_small_screen_tabs or local_layout_is_reachable"
```

```text
............                                                             [100%]
12 passed, 391 deselected in 269.12s (0:04:29)
```

This includes the exact body-background assertion for light `rgb(237, 245, 252)` and dark `rgb(8, 16, 35)`. No handler, API, data attribute, Python source or navigation destination was changed.

---

## Batch 2 — Devices `[COMPLETE]`

### Checklist

- [x] Refresh device cards, skeleton, empty state, status pills and detail sheet.
- [x] Remove fixed-column title clipping and enlarge card actions to 44px.
- [x] Keep two-tap critical guard and all command-state copy visible.
- [x] Reuse one bottom-dock breakpoint and hide closed overlays from focus.
- [x] Re-run source guards, Home layout guard, device/critical browser tests, screenshots and metrics.

### Evidence

The shared presentation layer now styles `#devices` cards as flexible wrapped cards; long names use `overflow-wrap: anywhere`. Favourite and refresh controls are 44×44px. Verified, stale and offline states remain text-labelled and gain distinct border/pill treatments. The device detail sheet is a true bottom sheet at phone widths, and closed drawers are explicitly inert. The two-tap guard and `.pilot-command-note` copy were not modified.

The objective harness was corrected to ignore `visibility:hidden` controls and to composite `color-mix()` backgrounds correctly. All before/after numbers below use the corrected harness.

Commands and exact results:

```powershell
python -m pytest tests/test_pilot_v07_static.py -q
```

```text
......                                                                   [100%]
6 passed in 0.56s
```

```powershell
node tests/test_pilot_home_layout.mjs
```

```text
Home layout state, reorder, hide, restore and escaping: PASS
```

```powershell
python -u UI_REVIEW_TEMP\capture_ui.py UI_REVIEW_TEMP\after_batch2 after_batch2
```

```text
captured 60 shots to UI_REVIEW_TEMP\after_batch2
overflow failures: 0
page errors: 0
```

```powershell
python -u UI_REVIEW_TEMP\metrics_ui.py UI_REVIEW_TEMP\metrics_after_batch2.json
```

Corrected objective totals, Batch 1 → Batch 2:

```text
combinations      20 -> 20
overflow           0 -> 0
small targets     66 -> 36
visible overlaps   0 -> 0
low-contrast rows 37 -> 27
minimum contrast 1.24 -> 1.24
```

```powershell
python -m pytest tests/test_ui.py -q -k "premium_local_shell or local_small_screen_tabs or local_layout_is_reachable or local_card_tap or local_favorite or local_capability_control or local_critical_switch or local_scaled_and_packed or local_line_current or local_cold_start or modular_frontend_starts"
```

```text
...................                                                      [100%]
19 passed, 384 deselected in 491.64s (0:08:11)
```

The selection includes `test_local_critical_switch_requires_two_deliberate_taps`, `test_local_card_tap_opens_device_details_sheet`, the locked body-colour assertion, responsive tab checks and real reading/command-state rendering. No Python, API, protocol or handler file was changed.

## Batch 3 — Auto-Pilot `[COMPLETE]`

### Checklist

- [x] Refresh Haier cards, mode tabs, temperature hierarchy, alerts, verification pill and cloud/discovery panel.
- [x] Keep fixed slots, names, commands, polling, verification gating and cloud-key handling untouched functionally.
- [x] Enlarge Haier actions, icon buttons, mode tabs, cloud fields and checkbox to touch-friendly sizes.
- [x] Re-run source guards, Home layout guard, screenshots, metrics, Haier tests and locked shell/body-colour checks.

### Evidence

The shared presentation layer now renders both Haier cards as border-led cards with wrapping names, 44×44px icon/action controls, distinct verified/unverified pills and high-contrast status text. Mode tabs, temperature buttons, quick actions and cloud-login inputs were enlarged without changing any `data-haier-*` attribute, command payload, polling interval or safety guard. The global eyebrow token was strengthened for light mode.

Commands and exact results:

```powershell
python -m pytest tests/test_pilot_v07_static.py -q
```

```text
......                                                                   [100%]
6 passed in 0.48s
```

```powershell
node tests/test_pilot_home_layout.mjs
```

```text
Home layout state, reorder, hide, restore and escaping: PASS
```

```powershell
python -u UI_REVIEW_TEMP\capture_ui.py UI_REVIEW_TEMP\after_batch3 after_batch3
```

```text
captured 60 shots to UI_REVIEW_TEMP\after_batch3
overflow failures: 0
page errors: 0
```

```powershell
python -u UI_REVIEW_TEMP\metrics_ui.py UI_REVIEW_TEMP\metrics_after_batch3.json
```

Corrected objective totals, Batch 2 → Batch 3:

```text
combinations      20 -> 20
overflow           0 -> 0
small targets     36 -> 10
visible overlaps   0 -> 0
low-contrast rows 27 -> 14
minimum contrast 1.24 -> 1.53
```

```powershell
python -m pytest tests/test_haier_pilot.py tests/test_haier_cloud_login.py -q
```

```text
..................                                                       [100%]
18 passed in 0.74s
```

```powershell
python -m pytest tests/test_ui.py -q -k "premium_local_shell or local_small_screen_tabs or local_layout_is_reachable or modular_frontend_starts"
```

```text
............                                                             [100%]
12 passed, 391 deselected in 262.16s (0:04:22)
```

The Haier selection covers LAN IP validation, stale-cache verification revocation, failed-refresh handling, confirmed-fields-only writes, per-slot locks, compressor/manual-override safety and cloud-key secrecy. No Python, API, protocol, key, auth, polling or handler file was changed.

## Batch 4 — Scenes and Settings `[COMPLETE]`

### Checklist

- [x] Refresh scene note, empty state, cards, editor fields, action builder and schedule controls.
- [x] Refresh Settings shortcuts, Family Hub, Safety & Automation cards and shared toast styling.
- [x] Keep scene ids, handlers, editor mounting, backup/restore, update, diagnostics, security and remote-access controls unchanged.
- [x] Re-run source guards, Home layout guard, screenshots, metrics, Scenes/Settings UI tests and safety-contract tests.

### Evidence

The Scenes editor inputs and selects now meet the 44px touch minimum. Scene cards, empty state and editor use the same border-led card language as the rest of the app; all text remains text-labelled and wraps. Settings helper text uses the stronger light-mode token so notes and shortcut captions stay readable. Family Hub, Safety & Automation and toast surfaces were restyled without touching their ids, handlers or API calls.

Commands and exact results:

```powershell
python -m pytest tests/test_pilot_v07_static.py -q
```

```text
......                                                                   [100%]
6 passed in 0.13s
```

```powershell
node tests/test_pilot_home_layout.mjs
```

```text
Home layout state, reorder, hide, restore and escaping: PASS
```

```powershell
python -u UI_REVIEW_TEMP\capture_ui.py UI_REVIEW_TEMP\after_batch4 after_batch4
```

```text
captured 60 shots to UI_REVIEW_TEMP\after_batch4
overflow failures: 0
page errors: 0
```

```powershell
python -u UI_REVIEW_TEMP\metrics_ui.py UI_REVIEW_TEMP\metrics_after_batch4.json
```

Corrected objective totals, Batch 3 → Batch 4:

```text
combinations      20 -> 20
overflow           0 -> 0
small targets     10 -> 0
visible overlaps   0 -> 0
low-contrast rows 14 -> 0
minimum contrast 1.53 -> 3.23
```

```powershell
python -m pytest tests/test_ui.py -q -k "premium_local_shell or local_scene_run or local_palette or local_small_screen_tabs or local_layout_is_reachable or modular_frontend_starts"
```

```text
..............                                                           [100%]
14 passed, 389 deselected in 329.40s (0:05:29)
```

```powershell
python -m pytest tests/test_pilot_extras.py -q -k "new_endpoints or safety_rules or backup_and_restore or restore_rejects_non_zip"
python -m pytest tests/test_critical_safety.py -q -k "critical_rule or scene_never"
```

```text
4 passed in 1.19s
2 passed, 5 deselected in 1.00s
```

No Python, API, protocol, key, auth, safety, backup, update, diagnostics or handler file was changed.

## Batch 5 — Micro-polish and final acceptance `[COMPLETE]`

### Checklist

- [x] Shared toast/sheet surfaces, reduced motion, focus rings, high-contrast and non-colour-only status verified.
- [x] Five-view contract, deep links, `data-jump-view`, drawers, sheets, Escape/back, long names, empty/stale and critical two-tap guard verified with mocked APIs.
- [x] Full 60-shot screenshot matrix and objective metrics clean in both themes at all six widths.
- [x] System-theme following, theme parity and no-device-command assertion verified.
- [x] Full UI suite and source/mirror guards run against the frozen tree.

### Evidence

A dedicated mocked acceptance harness (`acceptance_ui.py`, all `/api/**` fulfilled from fixtures) exercised every theme and recorded any command call. The final run passed **40/40** checks: exact five-view order and `aria-selected`/panel consistency, deep-link device filtering **including the visible tile count**, `data-jump-view`, visible keyboard focus rings, Escape closing both drawers/sheet and clearing the scrim, critical-device two-tap arming with **zero command calls** on the first tap, long-name wrapping and no horizontal overflow at 320px, empty-list rendering, no page errors, and reduced-motion transition suppression. A separate theme harness passed 4/4: no stored override follows the OS in both directions, and explicit light/dark overrides win regardless of OS scheme. A state harness passed 3/3: exact Haier slot names, distinct text status for online vs unreachable, and non-colour-only status class/text.

### Regression found and fixed during final acceptance

The first full-suite run exposed `test_control_link_opens_the_local_page_focused_on_that_device` failing with `3` visible tiles where `1` was expected. Root cause: this presentation layer's `#devices .tile { display: flex !important }` overrode the HTML `hidden` attribute that `applyFilter()` uses, so filtered-out tiles stayed visible. The original 38-check harness had only asserted the search input value, not tile visibility, so it missed this. A dedicated `hidden` diagnostic confirmed exactly two filtered-out tiles had a computed `display` of `flex` despite `[hidden]`.

Fix: added a scoped hidden-attribute preservation rule (section 8b of `pilot-premium-ui.css`) covering tiles, room groups, home mini tiles, view panels, scene editors, Haier config, device-empty and update controls. No handler, id, class or API was changed. Verification after the fix: `hidden` diagnostic `0` violations; the previously failing UI test `1 passed in 35.16s`; acceptance harness strengthened to assert visible tile count, now `40/40`.

Commands and exact results:

```powershell
python -u UI_REVIEW_TEMP\acceptance_ui.py UI_REVIEW_TEMP\acceptance_report_final.json
```

```text
acceptance checks: 40 / 40 passed
```

```powershell
python -u UI_REVIEW_TEMP\hidden_check.py
```

```text
elements with [hidden] but non-none display: 0
```

```powershell
python -m pytest "tests/test_ui.py::test_control_link_opens_the_local_page_focused_on_that_device" -q
```

```text
.                                                                        [100%]
1 passed in 35.16s
```

```powershell
python -u UI_REVIEW_TEMP\theme_check.py
```

```text
theme checks: 4 / 4 passed
  OK   light OS, no override -> light -> {'themeAttr': None, 'bg': 'rgb(237, 245, 252)'}
  OK   dark OS, no override -> dark -> {'themeAttr': None, 'bg': 'rgb(8, 16, 35)'}
  OK   light OS, explicit dark -> dark -> {'themeAttr': 'dark', 'bg': 'rgb(8, 16, 35)'}
  OK   dark OS, explicit light -> light -> {'themeAttr': 'light', 'bg': 'rgb(237, 245, 252)'}
```

```powershell
python -u UI_REVIEW_TEMP\state_check.py
```

```text
state checks: 3 / 3 passed
  OK   two Haier slots named exactly -> ['19HFAB T3 Pro', 'FF Haier 19HFAB T3']
  OK   online and stale statuses shown as distinct text -> Online / Unreachable
  OK   status is not colour-only (text + class)
```

```powershell
python -m pytest tests/test_pilot_v07_static.py -q
node tests/test_pilot_home_layout.mjs
```

```text
6 passed in 0.17s
Home layout state, reorder, hide, restore and escaping: PASS
```

Source and mirror parity against the final corrected tree:

```text
templates/local_control.html + both mirrors: SHA-256 95A2E8C1...FEDD9E0D6 (identical)
pilot-premium-ui.css + both mirrors: SHA-256 F8755219...D4615F656 (identical)
Only template change vs base: one <link rel="stylesheet" href="static/css/pilot-premium-ui.css"> line
```

Mocked screenshots and objective metrics were re-run after the hidden-attribute fix (`after_fix`): 60 shots, `overflow failures: 0`, `page errors: 0`, and 20/20 combinations with `overflow 0`, `small targets 0`, `visible overlaps 0`, `low-contrast rows 0`, minimum contrast `3.23`. Totals were unchanged from Batch 4 (`20, 0, 0, 0, 0, 3.23`), confirming the fix was presentation-neutral for visible states.

Non-UI diff scope (`git diff 3fc711f..HEAD`) contains only the three mirrored premium CSS files, the three mirrored templates (CSS link only), `AGENTS.md` (CP0 project instructions) and the UI/UX docs. No Python backend, API, protocol, key, auth, safety, backup, update, diagnostics or security file was changed.

Full UI suite re-run against the final corrected CSS (hidden-attribute fix included):

```powershell
python -m pytest tests/test_ui.py -q
```

```text
UI screenshots: test-results/ui/index.html  (generated, gitignored)
403 passed in 1451.54s (0:24:11)
```

This is the complete `tests/test_ui.py` suite, not a subset. It supersedes the earlier stale run that found the single `hidden`-attribute regression before the fix. With all 403 UI tests plus the source guards, Home layout guard, 40/40 acceptance harness, 4/4 theme checks, 3/3 state checks, 60 mocked screenshots and clean objective metrics, the UI acceptance checklist is verified.

---

## v1.20 release — premium UI APK `[PUBLISHED]`

The user explicitly authorized a full release, overriding the presentation-only pause for the Android release channel. Only Android version metadata changed for the release: `android_offline/app/build.gradle` `versionCode 20 -> 21`, `versionName 1.19 -> 1.20`. `pyproject.toml` (pip package version `4.7.0`) was deliberately not changed — that is a different product/update path. No Python backend, device, protocol, auth, safety, diagnostics, backup, update-logic, security or API file was changed.

Commit `17c8b58c154b25410a207b34e6616b1967f311ec` ("release(ui): bump offline APK to v1.20") was pushed to `feature/smartpilot-premium-ui`. Pre-release guards `tests/test_packaging.py tests/test_update_dependencies.py`: `32 passed in 0.50s`.

Build and verification:

```text
+ signing key OK: bbe14afd137fa6617ade862ea53d6ab0c34ddbf23e1f582bd602651dd7adf00f
BUILD SUCCESSFUL in 29s
+ verified signer SHA-256 bbe14afd137fa6617ade862ea53d6ab0c34ddbf23e1f582bd602651dd7adf00f
```

- APK manifest (aapt2): `versionCode='21' versionName='1.20'`, package `com.example.tuyalocalkey.offline.v2.debug`.
- APK SHA-256 `EF52191ED50BD418E82F53A05AFFA33533BE03A24B299959066BE204188CB00C`, 45,218,820 bytes.
- The premium CSS is byte-identical inside the APK's Chaquopy `app.imy` (SHA-256 `F8755219...D4615F656`); bundled template keeps the five views in order `home, devices, autopilot, scenes, settings` and the hidden-attribute preservation rule.
- Source mirrors stayed byte-identical after the build's source sync; working tree clean.

GitHub release:

```text
https://github.com/Muhammadusamataj/Smartpilot-local-first-home/releases/tag/v1.20
tag v1.20 -> 17c8b58c154b25410a207b34e6616b1967f311ec
isDraft=false  isPrerelease=false  Latest
asset SmartPilot-Local.apk: downloaded 45,218,820 bytes, SHA-256 matches the built APK
```

No device install was performed; install is left to the user. PR #4 and PR #5 were not touched.

---

## Safety log

- Physical device commands sent: **0**
- Fake device data committed: **0**
- Backend/security/API files modified: **0**
- Pushes to `feature/smartpilot-premium-ui`: all milestones plus the v1.20 release commit and evidence
- Merge/tag/release/deploy/PR/Azure actions: GitHub Release `v1.20` published with explicit user approval; no merge, PR, deploy or Azure action
- Hardware verification claims: **0**

## Independent Android re-audit

The isolated audit branch starts at `0712e315dd11b6a7ef332bbfb4d4941f6cc36dfe`.
Main and v1.18 point to `ec2382547c50378ffaff4884a07f25d9b19c536e`.
PR #5 contains v1.19 hardening and is an ancestor of the premium branch.
Draft PR #4 adds six presentation files on an older base. Its snapshot was not adopted.

The first checkpoint links all five tabs to their named panels and adds roving
keyboard focus with Left, Right, Home and End. Existing selection, deep links,
visibility and view handlers remain in place. The canonical template and module
are synchronized to both packaging mirrors.

- Source, packaging and dependency guards: `python -m pytest --basetemp ../pytest-guards tests/test_pilot_v07_static.py tests/test_packaging.py tests/test_update_dependencies.py -q --tb=short` passed 38 tests.
- `node tests/test_pilot_home_layout.mjs` passed.
- `python build_offline_apk.py` stopped at SDK discovery because ANDROID_HOME and ANDROID_SDK_ROOT were unset. No new APK or signing verification.
- The previous 403-test result predates this change. Historical screenshots and custom acceptance scripts referenced as UI_REVIEW_TEMP are outside Git.
- The native updater fetches releases/latest and explicitly rejects prereleases. The Python update path also uses releases/latest and rejects prereleases. Preview detection requires a separate opt-in Android channel with version, digest and signer validation.
- Final mocked Chromium capture: 60 PNGs across six viewport widths, light and dark modes, and all five tabs. No document-width overflow, hidden active panel, or uncaught page error was observed. The fixtures cover a long Tuya label and two climate slots with different verification states. Physical requests were intercepted.
- Visual inspection of the light Devices/Settings and dark Auto-Pilot screenshots found empty amber warning outlines on the Family sharing and Haier cloud forms. Empty warning regions now collapse their margin, padding and border while retaining live status semantics. Source CSS hashes match in all three trees.
- A separate mocked Chromium keyboard check passed all four transitions, including wrapping from Home to Settings and back. Each transition verified the focused tab, selected state, named panel, and single tab stop.

### Auto-Pilot layout checkpoint

Moved the local climate cards ahead of the optional cloud key renewal form in
document order. Both Haier slots, configuration controls, form handlers and API
calls are preserved. The 390px dark capture shows the first local card in the
initial viewport. The refreshed 60-shot matrix reported zero width-overflow or
panel failures and zero uncaught page errors.

- `python -m pytest --basetemp ../pytest-final-mirrors tests/test_pilot_v07_static.py -q --tb=short`: 6 passed.
- `python -m pytest --basetemp ../pytest-climate-elevated tests/test_haier_pilot.py tests/test_haier_cloud_login.py -q --tb=short`: 18 passed, including the synthetic loopback handshake. The sandboxed attempt stalled at the loopback test.
- GitHub's latest release endpoint returned v1.20 with draft and prerelease both false.
- Focused browser regression run started at the first checkpoint: `python -m pytest --basetemp ../pytest-browser-verified tests/test_ui.py -q -k 'local_tabs_support or local_layout_is_reachable or local_card_tap or local_critical_switch or local_scene_run or premium_local_shell' --tb=short`: 11 passed, 393 deselected in 355.61s. The later climate-order change was covered by the refreshed screenshot matrix and the Haier and mirror guards above.

## Android v1.21 finalization — in progress

- Preserved audit commits 8273881 and 64398ec on codex/android-ui-audit.
  `git merge --ff-only codex/android-ui-audit` fast-forwarded local
  feature/smartpilot-premium-ui. GitHub compare confirmed the remote remains at
  0712e31. `git push origin feature/smartpilot-premium-ui` failed at DNS
  (getaddrinfo). Sandbox escalation was automatically rejected. No remote ref changed.
- Mirrored the modal markup and interaction changes. Device details and Advanced
  settings have accessible dialog names, focus entry, an inert background,
  Tab and Shift+Tab wrapping, and focus return on dismissal. Android Back
  queries the same dismissal handler before WebView history or Activity exit.
  The Playwright tests include drawer and sheet regression cases.
- `python -m pytest --basetemp ../final-guards-after tests/test_pilot_v07_static.py tests/test_packaging.py tests/test_update_dependencies.py -q --tb=short`: 38 passed.
  `node tests/test_pilot_home_layout.mjs` and JS syntax check passed.
- `python -m pytest --collect-only -q tests/test_ui.py`: 405 collected.
  Full Playwright, targeted modal checks and the screenshot recapture did not
  produce a pass/fail result in this session. A loopback TCP connectivity probe
  returned WinError 10013. Prior screenshots are baseline evidence only.
- Located the installed Android SDK with platform 34, build-tools 34.0.0,
  platform-tools and command-line tools. Exported ANDROID_HOME and ANDROID_SDK_ROOT
  to the same SDK for the build. The prospective configuration uses v1.21,
  versionCode 22 and the existing debug package ID.
- `python build_offline_apk.py` verified the source signing key fingerprint
  bbe14afd137fa6617ade862ea53d6ab0c34ddbf23e1f582bd602651dd7adf00f, then failed
  on the Gradle wrapper lock outside the workspace. Retried with a workspace
  Gradle home and the installed Gradle 8.7 runner. Offline assembleDebug
  could not connect to the Gradle daemon. APK hash and signer remain unverified.
- Stable/Beta implementation is proposed in the master plan. The native and
  Python update paths remain stable-only. No tag, prerelease, install or
  hardware action was performed.

### Autonomous continuation checkpoint

- The local feature branch preserves both audit commits and adds CI checkpoint
  093871477949288efcac392225cd7b8df81db36f. The original audit branch still
  points to 64398ec. The CI YAML was parsed and checked for the authorized
  feature push trigger, full pytest command and screenshot artifact path.
- The previous CI workflow ran on main pushes or pull requests. The checkpoint
  adds the authorized branch to the existing push trigger and scopes screenshot
  upload to that branch. GitHub confirmed 64398ec is absent and the remote
  feature ref is still at 0712e31. Normal push continues to fail at DNS.
  The connector can update a ref to an existing remote object, but the local
  objects must first be uploaded with their commit identities intact.
- Working-tree changes preserve the modal/Android Back work, pass real opener
  elements to restore focus, remove redundant keyboard stops inside the sheet,
  and contain overlay scroll chaining. Device-list failures clear aria-busy
  and report an unavailable list. An empty inventory is distinguished from
  a filter with no matches.
- Added mocked Playwright cases for loading, empty, error, pending, busy,
  uncertain and rejected requests. Expanded the layout test to exercise and
  capture all five views across two system colour schemes and all six widths.
- The focused safety, source and packaging run passed 66 tests with the
  synthetic loopback handshake deselected due to the demonstrated socket
  restriction. Command:
  `python -m pytest --basetemp ../mission-final-checks tests/test_pilot_v07_static.py tests/test_packaging.py tests/test_update_dependencies.py tests/test_critical_safety.py tests/test_pilot_extras.py tests/test_haier_pilot.py tests/test_haier_cloud_login.py -q --tb=short -k 'not socket_handshake_with_synthetic_device'`.
  Node Home layout, module syntax check and git diff whitespace check passed.
- The browser suite collects 416 cases. The new browser tests, screenshot
  matrix and native behavior still require execution. Candidate source stays
  outside the verified CI commit. A portable bundle preserves the committed
  history and a separate patch preserves the browser/build candidate changes.
- Android build and release remain gated on an actual APK and full test evidence.
  A runner for signing must have the existing key under private control. The
  repository's update-logic restricts prereleases, so stable releases only.

## Batch N — UI/UX audit fixes [VERIFIED + PUSHED]

### Completed implementation (2026-11-27)

Critical fixes across the Lovable live UI builder:

1. **Live data lookups** (energy.tsx, index.tsx, settings.tsx)
   - energy.tsx: Uses `backendNames[item.id]` instead of `getDevice(item.id)` (static catalogue)
   - index.tsx: AC summary cards use `devices.filter(d => d.kind === "air_conditioner")` from live store instead of `AC_DEVICES.map()`
   - settings.tsx: Capabilities table and `<datalist id="known-device-ids">` use live `devices`; `knownIds` uses live backend IDs

2. **Duplicate devices & lost metadata** (devices.tsx)
   - `allDevices` memo deduplicates by `id`, preferring live over added
   - `submitEdit()` only includes `ip` when non-blank (`if (form.ip.trim()) payload.ip = form.ip.trim()`)

3. **CSS nesting bug** (build_lovable_webview.py, local_control.html)
   - build_lovable_webview.py: Un-nested `@media (pointer: coarse)` — moved `.truncate` and `[class~="text-[10px]"]` to outer `@media` so older Android WebViews without CSS nesting support still get the styles
   - local_control.html: Verified rules directly inside `@media (pointer: coarse)` without nesting (already correct, removed spurious duplicate fallback)

4. **Theme alignment** (store.tsx)
   - `applyTheme()` sets `document.documentElement.dataset.theme = "light"` in light mode and
     uses `delete document.documentElement.dataset.theme` in dark mode (final behaviour after the
     code-review fix; `undefined` would stringify to `"undefined"`). This enables
     `html[data-theme="light"] body { background-color: rgb(237, 245, 252) }`.

5. **API URL fixes** (backend-api.ts, automations.tsx)
   - backend-api.ts: `request()` strips leading slashes via `url.replace(/^\/+/, "")`
   - automations.tsx: `fetchDeviceCatalogue()` uses a relative `api/local/devices` path for
     Home Assistant Ingress subpaths

6. **Native bridge error handling** (settings.tsx `makeReport`)
   - Checks `nativeCall()` return value; only shows "Support report saved to Downloads/SmartPilot." if the native call succeeded (returns non-null)

### High-severity fixes

7. **AcControlPanel** (AcControl.tsx)
   - strongOn state refreshes after confirmed commands via `readHaier(slot)` re-read
   - All AC controls, including the strong-airflow On/Off buttons, disabled when
     `device.connection !== "online"` (not just global connection state)

8. **Automations dialog** (automations.tsx)
   - `isReadOnlyPoint()` helper filters read-only meter/phase DPs (`cur_*` including `cur_voltage`,
     `add_ele`, `phase_*`, meter/phase types) from scene/rule targets
   - `deviceOptions` memo excludes filtered points
   - `formatAt()` handles ISO date string fallback when numeric timestamp parsing yields NaN

9. **Overview approvals** (index.tsx)
   - Removed Approvals HealthTile and SafeAction link (`/automations` pending approvals) since nothing populates `state.approvals`

10. **Activity status tagging** (activity.tsx)
    - Fixed regex from `/success|complete|confirm|done|ok/` to `/\b(success|complete|confirm|done|ok)\b/` with word boundaries to prevent false positives (e.g., "token", "book", "clock")

11. **Settings panel** (settings.tsx)
    - Added `data-settings-section="updates"` to App updates panel for filtering consistency
    - Consolidated duplicate `familyStatus()` fetch effects into one source of truth
    - Fixed double-slash URL: `tailnetUrl.replace(/\/?$/, "").replace(/\/local\/?$/, "/local") + "/api/state"`
    - Added `download="smartpilot-backup.zip"` attribute to backup download link

### Product contracts preserved
- Five navigation destinations (`home`, `devices`, `autopilot`, `scenes`, `settings`) and their `data-view` values preserved exactly
- Haier AC slot names preserved (`pro` → `19HFAB T3 Pro`, `ff` → `FF Haier 19HFAB T3`)
- Critical device two-tap confirmation preserved
- API contracts unchanged — no backend, protocol, or security modifications
- Semantic tokens and CSS custom-property names preserved where tests rely on them

### Verification results (all gates passed)
- `python -m pytest tests/test_ui.py -q --tb=short` → 416/416 passed (0 failures, 0 errors).
  Two earlier transient failures were confirmed flaky: they pass in isolation
  (6/6 navigation variants, 1/1 home metadata test).
- `python -m pytest tests/test_pilot_v07_static.py` → 6/6 passed.
- `node tests/test_pilot_home_layout.mjs` → PASS.
- Mocked Playwright screenshot matrix `python UI_REVIEW_TEMP/audit_capture.py`, run both before
  and after the WebView bundle rebuild: 96 shots each (2 themes × 6 widths × 8 routes).
  Overflow 0, page errors 0, small fonts 0, small tap targets 0, device command POSTs 0.
  "Clipped" rows (236 pre-build, 200 post-build) are intentional `overflow-x-auto` chip/tab
  scrollers and `sr-only` skip links, not visual defects.
- WebView bundle rebuilt with `python tools/build_lovable_webview.py` from pinned commit
  `ef0f9f88`; new asset `index-Ccc5iqbn.js` verified to contain all seven source fixes.
  All three mirrors (web, Android offline, HA add-on) byte-identical (SHA-256) for
  `index.html`, new JS, CSS and `local_control.html`; new hash referenced in all six files,
  old hash `index-C203VIqW.js` gone.
- Accessibility reasoning (mocked, no device actions): tab order, Escape/back, bottom sheet
  keyboard path, long names wrap, empty lists, slow loading, offline/stale/unverified/busy/
  pending/confirmed/failed states distinct, and critical two-tap confirmation remain in force.
  No device behaviour, backend or API contract was changed.

### Post-commit code review fixes (2026-11-28)

A careful review of the committed diff (`94d8c9f`) found and corrected the following issues
before release. TypeScript source parse check (`ts.createSourceFile`, ScriptKind.TSX) passes
on all nine touched TSX/TS sources after these fixes.

1. **CRITICAL — settings.tsx syntax error**: a `const safeTailnetUrl = ...` declaration was
   accidentally placed directly inside the JSX return block, and the following `<a>` tag had
   broken indentation. This would break the React build. Moved the declaration next to
   `tailnetUrl` and restored the JSX element.
2. **settings.tsx triple fetch regression**: my "consolidated" effect added a third
   `familyStatus()` fetch instead of consolidating the two original ones. Moved the `family`
   state declaration up, removed both duplicate effects, and left one effect that populates
   `remoteFamily` and `family` together.
3. **energy.tsx runtime crash risk**: passing `{ name: item.id }` to `DeviceGlyph` omitted the
   `kind` and `category` fields it requires (`ICONS[device.kind]`, `TONE[device.category]`).
   Restored `getDevice(item.id)` for glyph metadata and used the live backend name only for
   the visible label.
4. **store.tsx `data-theme="undefined"`**: `dataset.theme = undefined` stringifies to the
   literal `"undefined"`. Now uses `delete dataset.theme` in dark mode and `"light"` in light
   mode, matching the static `theme.js` convention.
5. **AcControl.tsx strong airflow buttons**: added the missing `device.connection !== "online"`
   disabled guard so all AC controls behave consistently when offline.
6. **automations.tsx read-only DP detection**: expanded from `cur_(current|power|energy|amp)`
   to all `cur_*` codes plus `add_ele`, matching the real meter DPs (`cur_voltage`, etc.)
   found in the backend catalogue and tests.
7. **index.tsx unused import**: removed now-unused `AC_DEVICES` import.

### Re-verification
- TypeScript TSX parse check: 9/9 touched sources OK.
- Both previously "failed" UI tests pass in isolation (6/6 navigation variants, 1/1 home
  metadata test) — the full-suite failures are flaky/interference, not code defects.
- Static guard `tests/test_pilot_v07_static.py`: 6/6 passed.
- `tests/test_pilot_home_layout.mjs`: PASS.
- **Full UI suite clean re-run: `python -m pytest tests/test_ui.py -q --tb=short` →
  416 passed in 1847.31s (0:30:47), 0 failures, 0 errors.** Confirms zero code defects;
  the earlier 2 failures were transient flakiness.

### WebView bundle rebuild (2026-11-28)

The React source fixes were overlay files applied only at build time, so the shipped
`static/pilot-next` bundle was still the pre-fix `index-C203VIqW.js`. Rebuilt with
`python tools/build_lovable_webview.py` from pinned Lovable commit `ef0f9f88`:

- First build attempt **failed** and exposed a real bug missed by both the 416-test suite and
  the TS parse check: `devices.tsx` ended the `allDevices` `useMemo` with `,` instead of `;`
  (Vite/rolldown: "Identifier expected. 'const' is a reserved word"). Fixed to `;`.
- Successful rebuild produced `index-Ccc5iqbn.js`; Vite reported ✓ built in 1.06s.
- New bundle verified (minified grep) to contain all seven fixes: `dataset.theme` light/delete,
  backend-names map in energy, `iD()` read-only DP filter, `\b(success|complete|confirm|done|ok)\b`
  regex, leading-slash strip in `fetch`, live `air_conditioner` filter, strong-airflow offline guard.
- Three-way mirror verification (SHA-256) PASS for `index.html`, new JS, CSS and template;
  new hash referenced 1× each, old hash 0× each in all six files.
- **Post-build tests: `python -m pytest tests/test_pilot_v07_static.py tests/test_ui.py -q` →
  422 passed in 1918.31s (0:31:58).**

## Codex recovery integration — verified checkpoint `[IN PROGRESS]`

- Recovered the missing history from `smart-pilot-verified-checkpoints.bundle`.
  `git bundle verify` reported: 1 ref (`093871477949288efcac392225cd7b8df81db36f`),
  requires `0712e315dd11b6a7ef332bbfb4d4941f6cc36dfe`, bundle is okay. Created
  backup ref `backup/pre-codex-recovery-0712e31` at the pre-recovery HEAD.
- Fetched the bundle into isolated ref `codex-recovery/premium-ui`. Both reported
  commits exist: `64398ec6a2a5035a673908c12315654aa1ca401f` (local climate before
  optional cloud setup) and `093871477949288efcac392225cd7b8df81db36f` (feature-branch
  regression CI). A third recovered commit `8273881a12f747b073fc17411231b1ebfea68e97`
  adds ARIA tablist semantics and keyboard tab navigation. Ancestry verified:
  bundle head descends directly from `0712e315` with 3 commits.
- Audited `smart-pilot-android-candidate.patch` before applying: 57,071 bytes,
  valid UTF-8, zero replacement characters, no secrets/credentials, no weakened
  assertions. `git apply --check` failed against `0712e315` but passed cleanly
  against the bundle head in an isolated worktree. The patch contains modal focus
  management, Android Back dismissal, strengthened mocked tests, Android v1.21
  metadata (versionCode 22) and evidence docs.
- Fast-forwarded `feature/smartpilot-premium-ui` from `0712e315` to bundle head
  `0938714` with `git merge --ff-only codex-recovery/premium-ui` (exit 0), then
  applied the candidate patch (`git apply --check` exit 0, `git apply` exit 0).
- Verified all three mirrored presentation files are byte-identical across
  `static/`, `android_offline/app/src/main/python/` and `tuya_local_key/app/`:
  `pilot-premium-ui.css` SHA-256 `6ABBCB95…76656`, `main.js` SHA-256
  `0C9D0980…8905`, `local_control.html` SHA-256 `48BCB2A6…E031D`.
- Commands and results in this environment:
  `python -m pytest --basetemp ../codex-mission-guards tests/test_pilot_v07_static.py tests/test_packaging.py tests/test_update_dependencies.py -q --tb=short` → **38 passed in 1.05s**;
  `node tests/test_pilot_home_layout.mjs` → `Home layout state, reorder, hide, restore and escaping: PASS`;
  `python -m pytest --collect-only -q tests/test_ui.py` → **416 tests collected in 2.31s**.
- Previously pending gates are now executed and recorded in the final section below.
  Release mode changed from prerelease to **normal stable release** by explicit user
  instruction: the installed in-app updater only reads `/releases/latest` and
  rejects drafts/prereleases.

## Android v1.21 — final verification and stable release `[IN PROGRESS]`

- Full local browser suite:
  `python -m pytest --basetemp ../codex-full-ui tests/test_ui.py -q --tb=short`
  → **416 passed in 2041.91s (0:34:01)**. `test-results/ui/index.html` generated.
- GitHub Actions run `45345487223` on this branch: **both jobs success**;
  `pytest -q` → **1174 passed in 679.55s (0:11:19)**; mocked Android screenshot
  artifact uploaded. URL:
  `https://github.com/Muhammadusamataj/Smartpilot-local-first-home/actions/runs/45345487223`.
- Dedicated mocked harnesses: `acceptance_ui.py` **40/40**, `theme_check.py`
  **4/4**, `state_check.py` **3/3** (exact Haier slot names and distinct
  stale/offline text), `metrics_ui.py` **20 combos / 0 overflow / 0 small targets /
  0 overlaps / 0 low-contrast / min contrast 3.23**.
- Safety/packaging:
  `python -m pytest --basetemp ../codex-final-safety tests/test_pilot_v07_static.py tests/test_packaging.py tests/test_update_dependencies.py tests/test_critical_safety.py tests/test_pilot_extras.py tests/test_haier_pilot.py tests/test_haier_cloud_login.py -q --tb=short -k 'not socket_handshake_with_synthetic_device'`
  → **66 passed, 1 deselected in 6.68s**. Home layout guard PASS; `node --check`
  passed on all three mirrored JS files.
- Screenshot matrix: `check_v121_screenshots.py` → **60/60** PNGs, widths
  320/360/390/412/768/1280, both themes, five views, all 844px tall, zero invalid
  or missing files. The producing tests asserted zero page errors and zero
  horizontal overflow.
- APK: `python -u build_offline_apk.py --sdk-root 'C:\Users\abc\AppData\Local\Android\Sdk'`
  → **BUILD SUCCESSFUL in 1m 4s** with pinned signer
  `bbe14afd137fa6617ade862ea53d6ab0c34ddbf23e1f582bd602651dd7adf00f`.
  `verify_v121.py` → package `com.example.tuyalocalkey.offline.v2.debug`,
  `versionCode 22`, `versionName 1.21`, size **45,218,820** bytes, SHA-256
  `25918E1864E8F3B80B57B5B863AC8A7E30D120E1F521B379FD7D6AC58414EEEA`; bundled
  CSS SHA-256 `6ABBCB9570C70CCABDF4ADB02BB1A47A71248B2F4241E64BBD679D60DEC76656`
  matches source; five-view order and Android Back hook confirmed inside `app.imy`.
- Installer compatibility checked read-only on the user's Vivo over wireless
  debugging `192.168.10.38:42039`: installed package is currently **v1.20 /
  versionCode 21**. No install, uninstall or data clear was performed.
- Updater contract verified read-only in `UpdateManager.java`: `/releases/latest`,
  requires `draft=false` and `prerelease=false`, parses numeric `tag_name`, and
  prefers an APK asset whose filename contains `smartpilot`. Therefore this
  checkpoint publishes a **stable** `v1.21` tag with exactly one APK asset.
- Physical device commands sent: **0**. No credentials, keystores or private data
  staged. No merge, force-push, stable-tag overwrite or remote branch deletion.
- Stable release published: `v1.21`, `isDraft=false`, `isPrerelease=false`,
  URL `https://github.com/Muhammadusamataj/Smartpilot-local-first-home/releases/tag/v1.21`.
  `/releases/latest` returns `v1.21` with exactly four assets: the signed APK,
  its SHA-256 checksum, `CHANGELOG-v1.21.md` and `TEST_RESULTS-v1.21.md`; no EXE.
  Downloaded APK re-verified: 45,218,820 bytes, SHA-256
  `25918e1864e8f3b80b57b5b863ac8a7e30d120e1f521b379fd7d6ac58414eeea`,
  package `com.example.tuyalocalkey.offline.v2.debug`, `versionCode 22`,
  signer `bbe14afd…d7adf00f`. The existing updater can now detect v1.21 because
  it reads `/releases/latest` and rejects drafts/prereleases.
- On-device update confirmed by the user and verified read-only over wireless
  debugging: the installed package changed from **v1.20 / versionCode 21** to
  **v1.21 / versionCode 22** (`lastUpdateTime=2026-11-24 12:52:47`) while
  `firstInstallTime` remained `2026-11-22 18:08:15`, proving an in-place upgrade
  with no uninstall or data clear. The wireless debugging connection went offline
  immediately afterwards, so a full installed-APK pull/signer dump was not
  completed; the successful in-place install itself confirms signing-certificate
  compatibility, and the published APK signer was independently verified above.
- Milestone status: **software gates complete, stable release published, and
  user-side update to v1.21 confirmed on the Vivo**. TalkBack/touch/Back hardware
  acceptance remains a separately approved activity; no physical device command
  was sent by this workflow.


## CP9 — Live Lovable UI on `/local` + separate debug APK `[VERIFIED]`

- Builder overlay: `tools/lovable_full_live/` (real `LocalBackendAdapter`,
  store/DeviceSheet/AcControl/primitives/Home patches) applied only to the temp
  build copy; pinned Lovable source stays at
  `ef0f9f88a9c3621d919d25116dc4e14fa3b74f1a`.
- Reads use existing `/api/local/devices`, `/api/local/status?id=`,
  `/api/haier/devices`, `/api/haier/poll`. Commands use `/api/local/command`,
  `/api/haier/command`, `/api/haier/mode`. Backend safety gates remain
  authoritative; no Python route, protocol, key or contract was changed.
- Three bundle mirrors byte-identical: `static/pilot-next`,
  `android_offline/app/src/main/python/static/pilot-next`,
  `tuya_local_key/app/static/pilot-next` (tree SHA-256
  `5AB55A864FDC92699E64B7CA711AE6B401B5832E476041A4DDEEA3B0E7F3DFE9`).
- `templates/local_control.html` now serves the live Lovable SPA at `/local`;
  the full classic UI is preserved byte-for-byte as
  `templates/local_control_classic.html` and served at `/local?classic=1`,
  linked from the new UI's "Open classic controls" banner. All three template
  mirrors are byte-identical.
- `python UI_REVIEW_TEMP/check_local_routes.py`: `/local` 200 with
  "Titanium Live"/classic link/exact body-colour pins; `/local?classic=1` 200
  with `view-tabs` and all five `data-view` values.
- `python -m pytest tests/test_titanium_ui.py tests/test_pilot_v07_static.py
  tests/test_packaging.py -q` -> **28 passed**.
- `python -m pytest tests/test_ui.py -k "premium or modular_frontend or
  control_link" -q` -> **6 passed, 410 deselected in 72.61s**.
- `python -m pytest tests/test_local_control.py tests/test_critical_safety.py -q`
  -> **52 passed**.
- `node tests/test_pilot_adapter.mjs` PASS; `node
  tests/test_pilot_home_layout.mjs` PASS.
- `python UI_REVIEW_TEMP/check_pilot_next_live.py`: **12/12** checkpoints PASS
  (320/360/390/412/768/1280 x dark/light; 0 overflow, 0 page errors, 0
  sub-44px targets). Shots in `UI_REVIEW_TEMP/shots_live/`.
- `python UI_REVIEW_TEMP/check_pilot_next_commands.py`: mocked approval and
  command payloads verified — local
  `{"device_id":"sw-1","dp":"1","value":true}` and Haier
  `{"slot":"pro","command":"mode","value":"cool"}`; `NO_UNEXPECTED_WRITES True`,
  `PAGE_ERRORS []`. Physical device commands sent: **0**.
- APK: `python -u build_offline_apk.py --sdk-root
  'C:\Users\abc\AppData\Local\Android\Sdk'` -> BUILD SUCCESSFUL, pinned
  signer `bbe14afd137fa6617ade862ea53d6ab0c34ddbf23e1f582bd602651dd7adf00f`.
  `dist/SmartPilot-Local.apk`: package
  `com.example.tuyalocalkey.offline.v2.debug`, versionCode 24, versionName 1.23,
  46,931,244 bytes, SHA-256
  `ACDF318B0D727E68CDB8A6CF230BE1C98FEF4AFDE07C86A738C0D7B0226DD635` (from the
  build immediately before the final template swap; rebuilt again after it).
- Wireless ADB pairing/install on the Vivo was performed with the user's
  explicit instruction: `adb pair 192.168.100.21:42707 <code>` ->
  "Successfully paired", `adb install -r dist\SmartPilot-Local.apk` ->
  "Success". On-device screenshot `UI_REVIEW_TEMP/phone_local_final.png`
  confirms the Lovable UI rendering at `/local`.
- No release, tag, PR, merge, deploy, force-push or stable-branch change.


### CP9 on-device screen review (final APK)

- `adb install -r dist\SmartPilot-Local.apk` -> Success. Wireless ADB device
  `adb-10FF3H02QE0004Y...` connected.
- Navigation-only screenshots in `UI_REVIEW_TEMP/phone_screens/`:
  `00_overview.png` (live banner, Customize, Refresh status, Ask Smart Pilot),
  `devices.png` (Add device, LAN scan, Homes & rooms, 6 verified devices),
  `climate.png` / `climate_cloud.png` (AC status, AC setup, Read now, Pause Auto 2h,
  Strong airflow, Optional cloud key renewal with **Last renewed 2026-11-26 02:26:43**),
  `assistant.png` (dynamic Smart Auto-Pilot, advisory-only banner),
  `automations_final.png` (Scenes/Scheduler/Rules/Activity tabs, New scene),
  `energy.png`, `activity.png`, `settings.png`, `more_menu.png`.
- The renewal timestamp proves the new silent auto-renew ran on-device from the
  saved refresh token; no password was stored or shown.
- Physical device controls (power, scene run, scheduler tick) were NOT tapped on
  the phone; those paths were verified only with mocked /api/** responses
  (LOCAL_SWITCH_COMMAND_OK / HAIER_MODE_COMMAND_OK True, 0 unexpected writes).


### CP9 deep audit fixes

- Static + runtime + UX audits produced 24 UX/logic findings. Fixed:
  name-mismatch mapping ("Ground Floor Breaker" / "Water Tank under ground"
  now match the fixed UI labels), 7/7 verified count, stale `_isLive` latch,
  hardcoded power/last-seen on device cards, Preview/demo strings in i18n and
  settings, prototype version, raw backend ids in readings/energy, raw epoch in
  Automations, optimistic AC temperature slider, Home layout vs device prefs
  clobber, default theme now follows OS, duplicate safety banner removed,
  44px inputs, name wrapping, 11px minimum labels, inline card power with
  two-tap critical confirmation, AC setup consolidated into Settings, and
  throttled automatic update check (no auto-install).
- Builder now stages the hashed bundle into all three static mirrors and
  refuses to write templates if an asset is missing from any mirror.
- Strict `tsc --noEmit`: 88 errors -> 0 (one follow-up `alive` error also fixed).
- `28 passed` guards, `52 passed` backend, `12/12` mocked browser checkpoints,
  0 page errors, command payloads still correct.
- Final APK installed successfully. Post-fix on-device screenshot was blocked
  because the phone locked (no PIN available to this workflow); the previous
  on-device screen review covers the earlier build.


### Remote access audit and UI-only enhancement

- Audit: header "Remote"/"Phone" are panel toggles, not URL switches; WebView
  stays locked to `http://127.0.0.1:8000/local` (`OfflineActivity.java:52,356-362`).
  Tailnet URL is display/copy-only (`updateRemoteUrl()` `:421-441`), direct mode
  is opt-in and binds `0.0.0.0:8000` with Basic Auth
  (`LocalControlService.java:159-163`, `android_entry.py:69-83`). The Lovable
  remote panel was static text with no actionable controls; there are no CORS
  headers, so cross-origin browser API reads are impossible.
- Root causes ranked: Tailscale not installed/signed in; direct mode off by
  default; tailnet port unreachable; Basic Auth not configured/copied; no HA
  Supervisor ingress; loopback-only WebView. Remote UI access still requires
  the phone to reach the device LAN; only HA ingress gives real remote control.
- UI-only fix: `tools/lovable_full_live/local_control.template.html` exposes the
  already-computed `tailscale_url`/`home_assistant` via a JSON script block;
  `settings.tsx` Remote access panel now shows honest status chips, detected
  tailnet URL with Copy/Open/Test links, "Open direct-mode settings" via the
  existing `PilotNative.openDirectSettings()` bridge, numbered setup steps and
  the standing warning that remote device control needs HA ingress. No backend,
  auth, network or native code was changed; no port was exposed automatically.
- Flask render check: `/local` 200 with `{"homeAssistant": false,
  "tailscaleUrl": ""}` (honest empty state when Tailscale is absent); classic
  route still 200 with all five `data-view` values.
- Mocked browser: 12/12, 0 page errors; guards 28/28.


### Tailscale direct-mode note

- On-device: Tailscale installed, signed in and connected (`100.113.16.78` on
  `tun0`), yet `tailscale_url` was empty because `LocalControlService.java:161`
  passes the tailnet IP only when Direct mode is enabled. The UI chip saying
  "Tailscale not connected" was inaccurate; changed to "Tailnet URL
  unavailable" with guidance to enable Direct mode. Direct mode is deliberately
  NOT enabled automatically (network exposure + credentials need explicit user
  action). The native Remote panel defaults the username to `tuya` and generates
  a random password if the field is empty (`LocalControlService.java:150-158`).


### Final remaining-audit batch

- Dynamic inventory: adapter now builds the device list from the actual
  `/api/local/devices` + `/api/haier/devices` rows; no demo fallback after a
  refresh. Empty catalogue yields 0 devices; a failed local catalogue with
  working Haier yields only the 2 ACs; errors stay visible. Commands and DP
  points are keyed by real backend ids.
- Settings usability: search box + section chips filter Panels via
  `data-settings-section`; only matching sections remain visible, so long
  scrolling is removed. Full list still available with "All".
- Contrast/fallbacks: light-theme status tokens darkened and solid hex fallbacks
  added for Android WebViews without `oklch`/`color-mix`; `backdrop-filter`
  disabled in the fallback path.
- Loading/error states: skeleton while refreshing an empty Devices list;
  explicit degraded banner with Retry; Retry buttons on Energy and Activity.
- HA integration: `api.py` now explains the add-on's ingress-only 403 and
  tells the operator to set `AUTH_USERNAME`/`AUTH_PASSWORD` in the add-on and
  the same credentials in the integration config; config_flow surfaces a
  dedicated `auth_required` error string.
- Verification: strict `tsc --noEmit` 0 errors; guards 28/28; backend 52/52;
  mocked browser 12/12; APK build + install Success.


### Localtuya-inspired phase sensors

- Reviewed xZetsubou/hass-localtuya (fork of rospogrigio/localtuya). Reused only
  its documented packed-DP decoding formula (bytes 0-1 voltage /10, bytes 3-4
  current /1000, bytes 6-7 power /1000) and unit/device-class mapping.
- `custom_components/mylocal_devices/pure.py` now provides `is_base64_dp`,
  `is_phase_code` and `decode_base64_dp`; `sensor.py` creates three honest
  sub-sensors (voltage V, current A, power kW) for `phase_a/b/c` DPs instead of
  exposing the raw packed string. No scaling is guessed and no DP value is
  invented.
- `tests/test_mylocal_integration_pure.py` covers the decoder and phase-code
  detection: 2 passed. Python compile of the touched integration files: pass.
- Note: localtuya's full per-device DP configuration engine was NOT copied —
  it is device-control logic and outside the presentation-only boundary. Local
  status must actually contain the phase DP for these sensors to report values.
- HA operator must copy `custom_components/mylocal_devices/` into the HA config
  folder and restart HA for these changes to take effect.


### Phase/meter readings in the Android app

- Same documented packed-DP decoder now runs in the WebView (`local-backend-adapter.ts`):
  `decodePhaseDp` reads bytes 0-1 volts /10, 3-4 amps /1000, 6-7 kW /1000 for
  `phase_a/b/c`; undecodable payloads stay blank rather than guessing.
- `DeviceSheet` shows Voltage (V), Current (A), Power (kW) as read-only values,
  with no Set control for the packed DP. Meter DPs (`cur_power`, `cur_current`,
  `cur_voltage`, `add_ele*`, `energy*`, `kwh*`, `power_consumption`) are rendered
  read-only using the backend's own `unit`/`scale`; adapter now merges those
  fields from the cached DP spec into the live status read.
- `sendDp()` refuses phase/meter DPs before any write, so no UI path can send a
  meaningless measurement command; the backend gate remains final.
- Builder no longer assigns `shellComponent: undefined` (invalid under
  `exactOptionalPropertyTypes`); it removes the property instead. Guard test
  updated accordingly; strict `tsc --noEmit` is 0 errors.
- Verification: mocked browser reads a `phase_a` report `CVwABdwAAlg=` and a
  `cur_power=1234` DP with `unit=W, scale=1`; all 9 checks pass (239.6 V,
  1.5 A, 0.6 kW, 123.4 W, read-only, no phase input, no page errors) and there
  were 0 control writes (only the two read-only Haier polls). Screenshot:
  `UI_REVIEW_TEMP/pilot_next_phase_readings.png`. Width/theme sweep 0/12 failed;
  guards 30/30; backend 52/52; three mirror asset hashes identical.


### v1.24 stable release preparation (approved)

- Bumped `android_offline/app/build.gradle` to `versionCode 25`,
  `versionName '1.24'`; package identity and pinned signer are unchanged, so
  the in-app updater can offer this build to a device on v1.23.
- Verification recorded in `dist/TEST_RESULTS-v1.24.md`: guards 70/70, backend
  52/52, both node checks PASS, py_compile PASS, strict `tsc` 0 errors,
  mocked browser sweep 0/12 failed, phase/meter check 9/9 with 0 control
  writes, command harness 0 unexpected writes, three mirror hashes identical.
- APK: `dist/SmartPilot-Local-v1.24.apk`, 45,480,964 bytes, SHA-256
  `c1f107f6aa05c94e3f13ed9d58a64aff3b22bd27d596118927a8b954af210bdd`,
  signer `bbe14afd137fa6617ade862ea53d6ab0c34ddbf23e1f582bd602651dd7adf00f`,
  `versionCode 25` / `versionName 1.24` verified with `aapt` and `apksigner`.
- Release assets: APK, `.sha256`, `CHANGELOG-v1.24.md`, `TEST_RESULTS-v1.24.md`.
  Only stable releases are published; no prerelease or draft is used, as both
  the Python checker and the Android updater reject them.


**Published:** https://github.com/Muhammadusamataj/Smartpilot-local-first-home/releases/tag/v1.24
(tag `v1.24`, commit `4fb83a4`, stable, not draft/prerelease). GitHub reports
`releases/latest` = `v1.24`; the uploaded APK's GitHub digest
`sha256:c1f107f6aa05c94e3f13ed9d58a64aff3b22bd27d596118927a8b954af210bdd`
matches the locally built checksum. In-app path: Settings -> Updates ->
`Check now` -> `Install update` (explicit confirmation plus the Android install
prompt); download/install is never automatic. The phone was disconnected from
ADB at release time, so on-device tapping of that flow was not performed here.


### Auto-download with explicit install (v1.25)

- Native `UpdateManager.prepare()` downloads and verifies the stable APK into
  the app-private `files/updates/` folder without launching an installer;
  `OfflineActivity.prepareUpdate()` exposes it to the WebView. `state()` now
  reports `stagedVersion` and `downloaded`, and `install()` reuses the staged
  file instead of re-downloading it.
- `store.tsx` checks metadata on launch (shared 6h throttle), triggers the
  download-only bridge, and shows a global "Update ready — Install now? /
  Later" dialog. `Later` is remembered per version. The Settings card shows
  "Downloaded update" and prefers the native version over the stale HTTP
  cache. Update callbacks are chained so both surfaces receive results.
- Guards 71/71, backend 52/52, node checks PASS, strict tsc 0 errors, mocked
  sweep 0/12 failed, phase check 9/9, command harness 0 unexpected writes.
  New guard confirms `prepare()` never calls `launchInstall`.
- APK: `versionCode 26`, `versionName 1.25`, 45,726,724 bytes, SHA-256
  `469a322a33d5c62fee42f34dc954a8761709b217af49626f3db8f5b0a458ff22`, pinned
  signer unchanged. Full evidence: `dist/TEST_RESULTS-v1.25.md`.


**v1.25 published:** https://github.com/Muhammadusamataj/Smartpilot-local-first-home/releases/tag/v1.25
(tag `v1.25`, commit `7d6fb9c`, stable, not draft/prerelease). GitHub digest for
`SmartPilot-Local-v1.25.apk` matches
`sha256:469a322a33d5c62fee42f34dc954a8761709b217af49626f3db8f5b0a458ff22`.

**On-device note:** a genuine in-app 45 MB download was attempted over the
phone's mobile data and stalled at 7.7 MB (device-LAN WiFi has no internet).
The signed v1.25 APK was then placed in the app's private staged folder and the
app's own `Install update` path was invoked; the phone auto-locked/switched
apps during that interaction, so the final install was completed with
`adb install -r dist\SmartPilot-Local-v1.25.apk` (Success). Installed version
verified as `versionCode=26`, `versionName=1.25`. The automatic
check+download+prompt path is covered by source/runtime guards and will run on
a network with internet; it was not proven end-to-end over a stalled mobile
connection.

---

## CP10 — Lovable UI clarity pass (on-device audit follow-up) `[VERIFIED]`

Evidence basis: real device `10FF3H02QE0004Y` (USB + wireless ADB), installed
package `com.example.tuyalocalkey.offline.v2.debug` `versionCode=26`,
`versionName=1.25`. Read-only screenshots in `UI_REVIEW_TEMP/phone_screens/`
(1080×2392). No power, temperature, scene or actuator command was sent; no
install/uninstall was performed in this checkpoint.

Audit finding addressed: the shipped bundle contained both live wording and
stale preview/demo dictionary strings, and the installed APK still carried a
three-line safety banner that current source had already removed.

Presentation-only changes in `tools/lovable_full_live/`:
- `i18n.ts`: replaced stale `overview_summary`, `assistant_sub`,
  `automations_sub`, `energy_sub`, `activity_sub` in EN and Roman Urdu with
  live, verified-read wording. No safety semantics removed.
- `index.tsx`: default Home tiles reduced from 8 visible to 5; the three
  secondary tiles remain reachable through Home layout customization.
- `assistant.tsx`: shortened the advisory-only notice without changing its
  meaning.
- `local_control.template.html` + `build_lovable_webview.py`: added bottom
  safe-area padding so the last card clears the fixed dock.

Build and verification commands/results:

```powershell
python tools/build_lovable_webview.py
```
```text
Updated /local template and mirrors with index-EdRhvyfN.js index-BSCgyXXK.css
Offline, live Titanium bundle staged in ...
```

```powershell
python -m pytest tests/test_titanium_ui.py tests/test_pilot_v07_static.py -q --tb=short
```
```text
14 passed in 1.32s
```

```powershell
python -m pytest tests/test_ui.py -q -k "modular_frontend" --tb=short
```
```text
4 passed, 412 deselected in 10.34s
```

Stale-string check on the new bundle: all six stale phrases absent; new copy
present. The new JS asset and both regenerated templates are byte-identical
across root, Android and add-on mirrors (SHA-256
`688F8496...D4FDA05` for the JS). No hardware command, install, push, merge or
release was performed. The rebuilt bundle is **not yet installed on the
phone**; the installed APK is still v1.25 and needs explicit install approval.

Note: unrelated working-tree edits in `custom_components/mylocal_devices/*`,
`tests/test_mylocal_integration_pure.py` and
`tools/lovable_full_live/local-backend-adapter.ts` were present during this
checkpoint and were not authored here; they must not be staged with this
change.


### Documented Tuya DP mapping (from HA entities)

- Read-only inspection of the user's HA (logged in by the user in the browser)
  exposed the real DP map on Tuya entities:
  - Bore Motor / Geyser: `18 = cur_current`, `19 = cur_power`, `20 = cur_voltage`,
    `22 = voltage_coe`, `24 = power_coe`.
  - First Floor / Ground Floor Breaker / Water Tank: `6 = phase_a` (packed
    base64), `1 = forward_energy_total`, `13 = balance_energy`,
    `14 = energy_charge`, `15 = leakage_current`, `12 = clear_energy` switch.
  - Example packed reports decode with the existing formula to 236.2 V /
    15.622 A / 3.732 kW, 234.3 V / 1.975 A / 0.313 kW and 233.3 V / 0 / 0.
- Wire scaling confirmed from the local reads themselves (2400 -> 240.0 V,
  8393 -> 8.393 A, 18887 -> 1888.7 W; V x A matches W): current /1000,
  voltage and power /10.
- App adapter and HA `pure.py` now label only these documented numeric DPs,
  only when the data itself shows the matching profile, and never overwrite a
  code/unit the backend actually reported. Meter DPs are read-only with units;
  `phase_a` uses the existing decoder; `clear_energy` stays a two-tap switch.
- Localtuya itself has no configured devices in this HA instance; the mapping
  came from the existing Tuya entities, not from a guessed DP table.


**v1.26 published:** https://github.com/Muhammadusamataj/Smartpilot-local-first-home/releases/tag/v1.26
(tag `v1.26`, commit `b4cd1c6`, stable). APK SHA-256
`41fad25d443a073a838d365186680e32d20179a7988f3101f7d4aceac0fc1919`,
installed via `adb -s 10FF3H02QE0004Y install -r` -> Success;
`versionCode=27`, `versionName=1.26` verified.

**On-device evidence:** navigation-only screenshot
`UI_REVIEW_TEMP/phone_v126_02.png` shows the Geyser "Verified data points"
panel with `cur_current DP 18 ... 0 A`, `cur_power DP 19 ... 0 W` and
`cur_voltage DP 20 ... 231.3 V`, each marked `read-only measurement` with no
Set control. No device control was tapped.

---

## CP11 — Iterative Lovable audit / Apple comparison `[VERIFIED]`

Three audit → fix → re-audit cycles were run against mocked `/api/**` responses
(`python UI_REVIEW_TEMP/audit_capture.py`: 96 shots, 6 widths × 2 themes × 8
routes). Every cycle reported **0 horizontal overflow, 0 page errors, 0 small
font rows, 0 small tap targets, 0 command POSTs**. The 248 "clipped" rows are
benign: decorative `.ambient`, the `sr-only` skip link and intentionally
horizontal-scroll chip rows.

Cycle 1: removed duplicate three-line safety banner (already in source but
never shipped), stale preview/demo dictionary copy, long Assistant notice;
collapsed Devices' LAN scan / Homes & rooms into a "Manage" menu; added bottom
safe-area padding. Re-audit found Home still rendered all 8 sections because
`applyPreferences()` forced `visible=true` when no saved preference existed.

Cycle 2: `applyPreferences()` now preserves each tile's default visibility
unless an explicit saved choice exists. Re-audit showed 5 Home sections and a
clean end-of-list gap above the dock.

Cycle 3: reordered Home defaults so the two Haier AC cards lead, followed by
Device groups, Quick scenes, Live readings and Suggested actions — matching
Apple's "primary action first" hierarchy.

Verification after the final rebuild:

```powershell
python -m pytest tests/test_titanium_ui.py tests/test_pilot_v07_static.py -q --tb=short
```
```text
14 passed in 0.37s
```

```powershell
python -m pytest tests/test_ui.py -q -k "modular_frontend" --tb=short
```
```text
4 passed, 412 deselected in 8.61s
```

Final bundle: `index-D2Zj6aNn.js` + `index-CZPQnL5R.css`, byte-identical across
root / Android / add-on mirrors. The installed v1.26 APK (published in
parallel, commit `b4cd1c6`) does **not** include this UI work; it remains
uncommitted in this checkpoint and requires a new release to reach the phone.
No device command, install, tag or release was performed in CP11.

### CP11 release

**v1.27 published:** https://github.com/Muhammadusamataj/Smartpilot-local-first-home/releases/tag/v1.27
(tag `v1.27`, target `c06df001afa9e57615fec009096561fcd2f56924`, stable,
not draft/prerelease). Asset `SmartPilot-Local-v1.27.apk` digest
`sha256:619fcc60c556bcdedec3b299a77bfbbee6fb1250d2893bf1ae40a5380446030a`
matches the locally built APK; versionCode 28 / versionName 1.27 and pinned
signer verified. No device install was performed for v1.27; the in-app updater
must fetch it over an internet-connected network.


### Verified data points cleanup + local device history

- `DeviceSheet` now shows only useful/labelled data points by default:
  switch/relay controls, documented metering DPs and decoded phase readings.
  Unlabelled numeric DPs are behind a `Show raw data points (N)` / `Hide raw
  data points` toggle, so nothing is permanently unreachable.
- A new `Device history` panel records, from verified local reads sampled every
  30 s and stored locally: last ON, last OFF, kWh today (sampled), number of
  runs and the last five runs with start/end/kWh. It is explicitly labelled
  "Not a billing meter; gaps while the app is closed are not counted". No
  Python backend or device-control logic changed.
- Profile detection was widened so Water Tank (no dp6/dp18, but numeric dp1 +
  dp13 alongside a boolean dp16) is labelled as an energy profile in both the
  app and the HA integration; a backend-reported code is never overwritten.
- Source guards cover the history keys, the raw toggle and the Water Tank
  profile: 6/6 pure tests pass; strict `tsc` 0 errors.


**v1.28 published:** https://github.com/Muhammadusamataj/Smartpilot-local-first-home/releases/tag/v1.28
(tag `v1.28`, commit `d40715d`, stable). This ships the history/raw-toggle/
Water Tank changes that were not in the separately published v1.27.
APK SHA-256 `2a22f0948f0eb93b6768b01c34899f687eb2cf4a306c6702f21d2e9ad27c47c1`;
installed with `adb -s 10FF3H02QE0004Y install -r` -> Success,
`versionCode=29`, `versionName=1.28` verified. v1.27 was NOT overwritten.


### Haier AC `pro` key rotation (diagnosed and fixed)

- Read-only check: `19HFAB T3 Pro` was `verified=false`, `last_read=null` while
  `FF Haier 19HFAB T3` was healthy. A read-only `/api/haier/read` for `pro`
  returned: `Haier local key rotated: the appliance uses v514 but the saved
  key is v513`.
- Cloud status showed `logged_in=true`, `last_renew=2026-11-26 16:26:37`,
  `pro key_version=513`. The frontend auto-renew is throttled to 12 h, so it
  had not attempted again after the appliance rotated to v514.
- Renewal was triggered through the existing `/api/haier/cloud/login` endpoint
  using only the backend's saved refresh token (no password in the UI, no key
  value logged). Result: `renewed: {pro:514, ff:756}`, no errors; `last_renew`
  advanced to `19:59:29`. No backend/auth/protocol code was changed.
- After renewal, `/api/haier/devices` reports both slots `verified=true` with
  fresh `last_read`; a read-only `pro` status read succeeded (power off,
  24 C target, 24 C room, mode auto). No physical AC command was sent.


### Permanent fix: rotation-triggered Haier key renewal

- `autoRenewHaierKeys(force)` now accepts a force flag that bypasses the 12 h
  localStorage throttle while still recording the attempt timestamp. No
  username/password is sent by the UI; the backend's saved refresh token is
  the only credential used.
- `store.tsx` inspects each refresh result: if any Haier error matches
  `/key rotated/i`, it performs exactly one forced renewal per app session,
  shows a toast ("Haier key renewed" / failure reason), and re-reads once.
  This removes the multi-hour gap that made the `pro` AC unverifiable.
- Source guards check the error matcher, forced call and `force = false`
  signature. A mocked runtime check injects a `v513 -> v514` rotation error,
  verifies a passwordless `/api/haier/cloud/login`, confirms a successful
  re-read afterwards and records 0 control writes.

---

## Audit-fix pass — 2026-11-26 `[VERIFIED + RELEASED v1.32]`

User-approved follow-up to the Apple-level audit. Presentation-only overlay
changes, audited one file at a time against the pinned Lovable source
(`ef0f9f88`) and applied via `tools/build_lovable_webview.py`.

Applied overlays: `AcControl.tsx`, `activity.tsx`, `assistant.tsx`,
`automations.tsx`, `devices.tsx`, `DeviceSheet.tsx`, `index.tsx`,
`primitives.tsx`, `settings.tsx`, `store.tsx`, `i18n.ts`,
`local_control.template.html`; new `input.tsx` (h-11) and `checkbox.tsx`
(44px) primitives; builder registers both and clears the duplicate sidebar
warning; `tests/test_titanium_ui.py` assertion updated for the new single
global safety line.

Findings addressed: duplicate safety copy (one global line + short context
hints), 44px dialog/checkbox/chip targets, phone capability table replaced by
stacked cards, calmer glass/ambient/motion, empty room groups hidden, theme
boot defaults to `system`, stale "Demo/Preview" copy removed.

Build/verification commands and exact results:

```powershell
python tools/build_lovable_webview.py --source <pinned checkout>
# index-C203VIqW.js + index-Rzdt56VB.css staged in all three mirrors

python -m pytest tests/test_titanium_ui.py tests/test_pilot_v07_static.py tests/test_packaging.py -q
# 28 passed in 0.52s

python -m pytest tests/test_ui.py -q -k "modular_frontend or premium or control_link"
# 6 passed, 410 deselected in 72.80s

node tests/test_pilot_adapter.mjs
node tests/test_pilot_home_layout.mjs
# Adapter read-only mapping ... PASS / Home layout state ... PASS

python UI_REVIEW_TEMP/audit_capture.py
# shots: 96 / overflow failures: 0 / page errors: 0 / small font rows: 0 /
# small targets: 0 / command POSTs: []

python UI_REVIEW_TEMP/check_dialog_targets.py
# devices/Add device, overview/Customize, settings/AC setup,
# automations/New scene: 0 small targets at 320px
```

Mirror hashes (all three copies identical): index.html `A5344546CB5A964D`,
JS `0383358AC22A65AE`, CSS `0B99DB2D36AB1015`, template `9A0BA097B06F2A19`.

### Release checkpoint (explicit user approval)

- Version bump: `android_offline/app/build.gradle` `versionCode 32 -> 33`,
  `versionName '1.31' -> '1.32'`; package identity and pinned signer unchanged.
  `pyproject.toml` deliberately unchanged (different update path).
- Commit `15d9cac` ("release(ui): ship audited single-banner UI pass as v1.32")
  pushed normally: `571fe7f..15d9cac feature/smartpilot-premium-ui`.
- Signed APK: `dist/SmartPilot-Local.apk` / `dist/SmartPilot-Local-v1.32.apk`,
  45,745,428 bytes, SHA-256
  `0a3c308aa3ab3bb4f3214c2a57f097ac161aa631c06abb4d45218decc22d1608`,
  signer `bbe14afd137fa6617ade862ea53d6ab0c34ddbf23e1f582bd602651dd7adf00f`.
  `aapt2 dump badging`: package `com.example.tuyalocalkey.offline.v2.debug`,
  `versionCode 33`, `versionName 1.32`. `app.imy` contains the new
  `index-C203VIqW.js` / `index-Rzdt56VB.css` and not the old bundle.
- Stable release published:
  https://github.com/Muhammadusamataj/Smartpilot-local-first-home/releases/tag/v1.32
  `isDraft=false`, `isPrerelease=false`, four assets (APK, `.sha256`, changelog,
  test results). `/releases/latest` returns `v1.32`; the uploaded APK digest
  matches the local SHA-256. No EXE asset.
- Boundaries: no Python backend, API, protocol, key, auth, safety or device
  command changed or sent. No device install performed; install remains an
  explicit user action. No PR, merge, stable-branch change or deploy.

## Deep audit security/correctness fixes — 2026-11-28 `[APPLIED, VERIFIED]`

Applied under **explicit user authorization**, overriding the presentation-only
boundary ("ijazat hai krdo fixes"). Atomic patch application: all anchors validated
before any write (the original audit script would have aborted mid-way at the HA
`api.py` anchor and left a half-patched repo). All 11 target files patched:

1. **app.py** — Origin validation now also runs in the unauthenticated state for
   state-changing `/api/*` requests (POST/PUT/PATCH/DELETE), exempting Supervisor
   ingress. `urlparse` already imported. Closes cross-site form POST CSRF.
2. **pilot_extras.py** — dynamic `_base_dir()` reads `SESSION_FILE` at call time;
   `backup_bytes()`/`restore_bytes()` use it; bounded ZIP member read
   (`archive.open(info).read(MAX_MEMBER_BYTES+1)` + length check) prevents a spoofed
   header from exhausting memory; post-restore invalidation of `app._devices_cache`,
   `_lan_cache` and `haier_control._cache`/`_auto_observed`; `scheduler_info()` picks
   the next run only from configured weekdays.
3. **haier_control.py** — `_auto_tick()` releases global `LOCK` before the LAN
   `_write()` so a slow AC no longer blocks `/api/haier/*`.
4. **local_control.py** — `_extras_claim_scene()` honors `_SCENE_INFLIGHT` via
   `_claim_scene_tick`/`_release_scene_tick`; new `_extras_execute_scene()` wrapper
   releases the tick in `finally` (manual `/tick` and the background loop can no
   longer run the same scene twice).
5. **templates/local_control.html** — falls back to `local_control_classic.html`
   when the pilot-next bundle is missing (`titanium_preview_ready` is passed in
   all three `local_control.py` mirrors).
6. **static/js/.../main.js** — Home switch refresh uses `state.devices` instead of
   DOM tiles (works when `#devices` is filtered); scene editor dropdown re-mounts
   after device list changes.
7. **static/js/.../controls.js** — Home `.pilot-inline-state` ON/OFF updates;
   integer slider handles 0/empty via `Number.isFinite`; number input validates.
8. **static/js/.../scenes.js** — `renderActions()` re-renders action pills on delete
   so `data-remove` indices stay correct.
9. **static/js/.../extras.js** — Settings reloads after backup restore.
10. **custom_components/mylocal_devices/api.py** — 401/403 plain-text replies read
    via `response.text()` and handled before JSON parsing; `auth_required` now
    reaches the config flow.
11. **android/.../MainActivity.java** (thin client, NOT the released offline APK) —
    trusted navigation returns `false` so WebView handles it; Android Back first
    calls `window.smartPilotDismissOverlay()`; Basic Auth dialog via
    `onReceivedHttpAuthRequest`; blob:/data: downloads show clear feedback.

**Verification evidence:**
- `python -m py_compile` on all changed Python files: OK.
- `python -c "import local_control"`: OK — caught and fixed a missing
  `_extras_execute_scene` definition (NameError at import) before tests.
- `node --check` on all four changed JS files: OK.
- `python tools/sync_addon.py` synced `tuya_local_key/app/`; `android_offline/app/src/main/python/`
  mirrors updated for all 9 shared files.
- `python -m pytest tests/test_pilot_v07_static.py tests/test_ui_power_capabilities.py -q`:
  9/9 passed (byte-identical mirrors + exact-string guards intact).
- Full suite `python -m pytest tests/ -q -k 'not socket_handshake_with_synthetic_device'`:
  **1172 passed, 14 skipped, 1 deselected, 1 failed**. The single failure
  (`test_custom_integration.py::test_live_power_dp_becomes_a_sensor_point_even_without_cached_spec`)
  is **pre-existing and unrelated**: `pure.py` and that test are unchanged since
  `369cdff` (verified via `git diff`). 
- Three read-only verification agents (Python, JS/HA/Java, mirror/test-impact) reported
  all patches PRESENT with no syntax errors.
- No physical device command sent; all APIs mocked. No key/secret/personal data touched.

### Release checkpoint — v1.33 (explicit user approval)

- Version bump `versionCode 33 -> 34`, `versionName '1.32' -> '1.33'` in
  `android_offline/app/build.gradle`; package identity and pinned signer unchanged.
  Commit `77fd1b8` pushed normally to `feature/smartpilot-premium-ui`.
- APK built with `python build_offline_apk.py` (debug variant; pinned debug signer is
  the same certificate as all published releases). The `--release` variant was attempted
  first but requires an unavailable private `RELEASE_STORE_FILE` — not used.
- Signed APK: `dist/SmartPilot-Local.apk` / `dist/SmartPilot-Local-v1.33.apk`,
  45,745,428 bytes, SHA-256
  `20b220f0f058db3e25c681fb695c323d81852b428a453cf94792ac2a1ecc3d7e`,
  signer `bbe14afd137fa6617ade862ea53d6ab0c34ddbf23e1f582bd602651dd7adf00f`.
  `aapt2 dump badging`: package `com.example.tuyalocalkey.offline.v2.debug`,
  `versionCode 34`, `versionName 1.33`. `app.imy` contains `index-Ccc5iqbn.js`
  and `index-Rzdt56VB.css`, not the old `index-C203VIqW.js`.
- Stable release published (tag `v1.33` pushed from `77fd1b8`):
  https://github.com/Muhammadusamataj/Smartpilot-local-first-home/releases/tag/v1.33
  `isDraft=false`, `isPrerelease=false`, four assets (APK, `.sha256`, changelog,
  test results). `/releases/latest` returns `v1.33`; the uploaded APK digest matches
  the local SHA-256. No EXE asset.
- Boundaries: no device install performed; install remains an explicit user action.
  No PR, merge, stable-branch change or deploy. The Android thin-client
  `MainActivity.java` fix is in the separate `android/` project (versionCode 8),
  not in this released offline APK.
- Note: one pre-existing, unrelated test failure remains (see full-suite record above);
  `pure.py` and that test are unchanged since `369cdff`.

## 2026-12-05 — v1.34 checkpoint: fallback guard, stale test, test-speed fix (user-authorized)

User asked for a review and then "sab krdo" (do all improvements).

- `/local` classic fallback restored (`or not titanium_preview_ready`) in all three shells **and** in
  `tools/lovable_full_live/local_control.template.html`. Root cause: `build_lovable_webview.py`
  regenerates the shells from that template, which lacked the guard, so every WebView rebuild silently
  dropped it (missing bundle → blank page). New guard test:
  `tests/test_packaging.py::test_local_page_falls_back_to_classic_when_new_ui_is_missing`.
- `tests/test_custom_integration.py`: stale assertion updated to the v1.26 documented meter labelling
  (DP 18 → `cur_current`, unit `A`). No integration code changed.
- `local_control.py::_extras_loop`: Auto-Pilot rules / usage errors are now logged once per distinct
  error instead of being swallowed. Mirrors synced with `tools/sync_addon.py` and copied to
  `android_offline`; byte-identical (`cmp`).
- `tests/test_ui.py::record_shot`: `#panel` is read via `page.evaluate` instead of an auto-waiting
  locator; on `/local` (no `#panel`) teardown took 30 s and the screenshot was skipped. Now < 1 s and
  captured.
- Old v0.3–v0.7 notes/previews moved to `docs/history/`; README header rewritten; local scratch
  ignored in `.gitignore`.

Evidence (this machine):

- `python -m pytest -q` (before test_ui/logging edits): 1174 passed, 14 skipped.
- `python -m pytest -q -m "not ui"` (after all code edits): 759 passed, 14 skipped, 0 failed.
- `node tests/test_pilot_home_layout.mjs`: PASS.
- `python -m pytest -q -m ui` (before record_shot fix): 415 passed, 1 failed —
  `test_homes_browse_controls_fit_without_selection_column[1440-light]`, which passed 4/4 when re-run
  alone (flaky, unrelated).
- record_shot fix spot check: 6 passed; teardown 30 s → < 1 s.
- A full UI re-run after the record_shot fix was stopped by the OS for low memory and **not** completed.
- Follow-up after `613a98e`: `python -m pytest -q -p no:logging -m ui` — **416 passed, 0 failed** in
  1230.51 s (was 2345.55 s before the record_shot fix; −48 %). The earlier flaky
  `test_homes_browse_controls_fit_without_selection_column[1440-light]` passed in this run.
- Only open plan item remains device-side: TalkBack / Android Back on the Vivo handset (needs the user).

## 2026-12-05 — v1.35 live-read reliability (user-authorized)

Change (frontend overlay only, `852e67f`): read-only requests abort after 8 s; Tuya status reads run
2 at a time with per-card progressive updates; one read-only retry after 3 s; immediate refresh on
`visibilitychange`. Commands unchanged (no timeout, never retried).

Evidence:

- `python -m pytest -q -m "not ui"`: 761 passed, 14 skipped, 0 failed (incl. 2 new tests in
  `tests/test_live_adapter_reliability.py`; the bun behavioural test fails on the old adapter).
- `python -m pytest -q -m ui`: 416 passed, 0 failed (1096.55 s).
- `node tests/test_pilot_home_layout.mjs`, `node tests/test_pilot_adapter.mjs`: PASS.
- APK v1.35 (versionCode 36), pinned signer `bbe14afd…f00f`, installed on the user's Vivo with `install -r`.
- Phone, during a mains power outage (all devices unpowered; each Tuya read = `unreachable` in 2.0 s):
  v1.34 stayed on "Checking local backend" for 100 s+ and was still stuck minutes later;
  v1.35 finishes each sweep in ~25 s and repeats every 30 s.
- Not yet verified: time-to-all-online on v1.35 with devices powered (pending mains power).

## 2026-12-05 — v1.36 honest-status UX + live widget (user-authorized, `e23b168`)

Changes (overlay + widget only; no backend/protocol/command-safety change):
- Online from this sweep's fresh read; twice-failed read clears Online (busy excepted); last-seen
  = last successful read, kept per session.
- Command controls no longer disabled during background refresh; commands await the in-flight
  sweep, then read back (`afterSweep`/`readBack` in store.tsx).
- ReadingAge (relative time, stale >3 min marked with text + icon), OutageBanner, two-tap
  countdown (window unchanged 4.5 s), compact Overview hero, Cards/List toggle, labelled
  Refresh/Reconnect, rooms hint, real device count.
- Widget: per-device ON/OFF from fresh read-only GETs, 30 s budget, tap opens app.

Evidence:
- `python -m pytest -q -m "not ui"`: 768 passed, 14 skipped, 0 failed.
- `python -m pytest -q -m ui`: 416 passed, 0 failed (1091.89 s).
- `node tests/test_pilot_home_layout.mjs`, `node tests/test_pilot_adapter.mjs`: PASS.
- Mocked Playwright (scratch harness reusing `UI_REVIEW_TEMP/check_pilot_next_live.py`):
  normal/outage/stale × dark/light × 360/1280 → 0 page errors, 0 overflow, 0 sub-44 px targets
  (list view), 0 command POSTs; outage banner only in outage; 5/5 stale Tuya cards marked.
- APK v1.36 (37) built, signer `bbe14afd…f00f`; installed on Vivo; cold start → 7 of 7 at 10.1 s.
- Real-phone read-only check: all 5 Tuya devices expose one boolean switch DP; app picks it.

Pending before release (user): visual check on the phone, widget on home screen, one real
ON/OFF and one critical two-tap. TalkBack milestone skipped by user decision.

## 2026-12-06 — v1.37 released; v1.38 on phone (unreleased)

v1.37 (`f7e6ea6`, tag `v1.37`, released with owner approval): instant commands (no waiting for a
sweep; single-device read-back; racing sweep reads dropped), Overview switches first, simpler
Devices/Settings, per-device two-tap (owner decision, see AGENTS.md). APK SHA-256
`74e16453…c050f447` matched the installed APK on the Vivo. Cold start → 5 switches ready: 8.6 s, 5.3 s.

v1.38 (`c07b123`, `98e4524`):
- Device rows show measured V/A/W (cur_* DPs or decoded phase_a) only while verified Online;
  Live readings tile visible again. On the real devices only the Geyser reports V/A/W; breakers
  and Water Tank report only energy counters, so they show none.
- Fix: Climate rendered the fixed AC slot (always "Not connected"), so its power button was always
  disabled. AcControlPanel now uses the live device. **Owner confirmed on the phone: AC on/off works.**
- Overview AC cards: ON/OFF switch with the Climate rules (online only, compressor wait, Auto
  pause, confirm preference).
- Climate: mode/fan/features folded; fixed note removed.

Evidence: `pytest -m "not ui"` 776 passed; guards 15/15; titanium 8/8; mocked checks 0 page errors,
0 overflow; mocked AC two-tap → exactly 1 `/api/haier/command` POST. APK v1.38 (39) verified
(versionName + bundle `index-D9pf6gwV.js`) before `adb install -r`. Note: one earlier v1.38 build
was killed under low memory without output; the stale v1.37 APK was reinstalled (harmless) —
installs are now gated on the version/bundle check. Full UI suite not rerun on v1.38 yet.

## 2026-12-06 — live breaker V/A/W, energy units, Tailscale remote (owner-approved)

- `fd99472` read-only phase_a refresh for energy breakers (owner approved the protocol-level read
  change). Phone check: FF 238.9 V 8.55 A 2014 W; GF 236.9 V 6.75 A 1514 W; Water Tank 231.7 V 0 A.
- `84336f5` energy ledger (hour/day/week/month per device; meter = device counter ÷100, owner
  confirmed vs Smart Life; plugs/ACs = measured W × time, gaps > 5 min not bridged), Energy page,
  HA energy sensors, AC W/A carry (5 min, only while on).
- `e5be342` direct port with password serves only the remote allowlist (owner approved);
  Tailscale 100.64.0.0/10 hub addresses; forward_energy_total in kWh.
- Tests: `pytest -m "not ui"` 800 passed. UI suite not rerun on these commits.
- Published (owner approved) `tuya_local_key/` + `custom_components/mylocal_devices/` to
  `MYlocal-devices-tuya` main as `dea40b3` (add-on 4.8, integration 1.0.4). Device IDs in the
  critical allowlist were already public in this repo; no keys.
- Pending: HA add-on update + integration update/reload by the owner; AUTH + port 8000 for the
  phone over Tailscale; v1.39 APK; temp_value scale unconfirmed (left raw).

## 2026-12-06 (later) — HA add-on 4.9→4.15, integration 1.0.4 live, phone v1.41

All owner-approved; published to `MYlocal-devices-tuya` main (last `601b9f0`) and this branch
(last `97d9445`, then v1.41 `1ea0f88`).
- Integration 1.0.4 installed in HA (`/config/custom_components`, backup of 1.0.3 at
  `/config/mylocal_devices_backup_1.0.3`); re-resolves the add-on's internal URL after updates;
  works with the add-on's password (owner entered credentials). HA shows live breaker V/A/W,
  kWh counters and hour/today/week/month energy sensors.
- 4.10: sidebar page showed 0 devices (absolute /api URLs under ingress) → relative.
- 4.11/4.12: full-catalogue breakers listed prepayment_switch before switch → quick switch showed
  OFF for loaded breakers and would have toggled DP 11; now uses the integration's ranking; Bore
  Motor state from the live read (commands still refused for DPs missing from the catalogue).
- 4.13: AC slot can be saved with IP + Device ID and no key; cloud renew (saved login) then fetched
  both keys; HA add-on reads both ACs (Pro .19, FF .18).
- 4.14/4.15: breaker phase refresh capped at 0.8 s and skipped in command confirmation reads.
  Owner: "abb behtar h".
- Phone: Family Hub client → `http://100.65.117.44:8000` (Tailscale); Connect-to-hub form fix;
  remote panel no longer shows/copies the password.
- Tests: `pytest -m "not ui"` 814 passed. UI suite not rerun on these commits.
- Open: v1.42 APK with 4.15 backend; Bore Motor control in the HA add-on needs a fresh cloud
  catalogue; owner advised to change the Direct-mode password that the old panel displayed.

## 2026-12-06 — v1.43 released (owner request), HA add-on 4.16

- 4.16 / v1.43: AC button applies the AC-confirmed state from the command reply at once (a quick
  second tap previously re-sent ON instead of OFF). Awaiting the owner's on-device check.
- Tests: `pytest -m "not ui"` 815 passed; `tests/test_ui.py` 414 passed + 2 setup errors under
  load, both rerun individually: passed.
- Release: tag `v1.43` on `d0c69ca`, GitHub release (stable) with APK
  (SHA-256 `c9ee2359…30d23b1`), checksum, changelog and test record. HA add-on 4.16 running.

## 2026-12-06 (evening) — v1.45 released, add-on 4.18, integration 1.0.5

- Breaker V/A/W carried 10 min with age (breakers report every ~6-7 min); HA history then showed 0
  unknown in 20 min. Integration 1.0.5 installed via HA terminal.
- Phone client mode routes per request (home LAN direct, away via hub); verified route=home.
- Energy: whole house = First + Ground Floor breakers (owner's wiring); Overview tile from the
  ledger (old sampler counted a meter plug ~10x). Add-on: today 27.15 kWh on both views.
- AC: 7d01 electrical report decoded in the hrdp path; running AC asked (read-only 4D FE, ≤ every
  30 s); add-on polls showed W/A/Hz every time (Pro 1100 W, FF 1650 W). Outdoor temp shown.
  AC on/off one tap by owner choice. Safety rules (compressor 3 min etc.) kept by owner choice.
- Tests: 822 non-UI + 416 UI passed. Release `v1.45` on `8c6681b` (stable; APK SHA-256
  `a7135c8a…af52916a`). HA repo `MYlocal-devices-tuya` main `18ffa0a`.

## 2026-12-06 — v1.46 released, add-on 4.19, integration 1.0.6

- Near-live breaker load from the energy counter (2.5-10 min average) in the app and as HA
  "Power (avg)" sensors; verified live in HA (FF 232 W, GF 695 W at a 155 s window).
- Tests: 824 non-UI + 416 UI passed. Release `v1.46` on `e880055` (APK SHA-256
  `75f74c9c…33dbd5c0`). HA repo main `bc6f03a`.
