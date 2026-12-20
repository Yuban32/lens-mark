# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Package manager is **pnpm** (pnpm-workspace.yaml permits build scripts for electron/esbuild).

- `pnpm dev` — Vite dev server with HMR; Electron window opens automatically (vite-plugin-electron rebuilds main+preload on change)
- `pnpm build` — `tsc` (type-check) → `vite build` → `electron-builder` packaging into `release/${version}/`
- `pnpm lint` — ESLint with `--max-warnings 0`
- No test framework configured. Verify changes via `pnpm exec tsc && pnpm lint` plus manual `pnpm dev`.

## What this app is

LensMark(中文名「镜印」,标题随语言切换)— 桌面相片水印生成器(中文 UI,可切英文):导入照片 → 自动读 EXIF + 识别相机品牌 → 套水印模板 → 批量导出并回写 EXIF。Windows/Linux 下无应用菜单(`Menu.setApplicationMenu(null)`,macOS 保留);窗口标题由渲染层 `document.title` 驱动。

## Architecture

Electron (vite-plugin-electron "simple") with a strict main/renderer split:

- **Renderer** ([src/](src/)) does all image work: `exifr` parses EXIF ([src/core/exif.ts](src/core/exif.ts)), Canvas 2D renders watermarks ([src/core/render.ts](src/core/render.ts), templates in [src/core/templates/](src/core/templates/)), batch export loops here ([src/core/export.ts](src/core/export.ts)).
- **Main** ([electron/main.ts](electron/main.ts)) handles dialogs, file writing, and the JPEG EXIF byte splice ([electron/jpeg-exif.ts](electron/jpeg-exif.ts): copies APP1 "Exif\0\0" segment from source JPEG into canvas-exported JPEG, then patches EXIF Orientation→1 because Chromium `drawImage` already applied rotation — skipping the patch causes double-rotation).
- IPC: renderer calls `window.ipcRenderer.invoke` (exposed generically by [electron/preload.ts](electron/preload.ts)); handlers live in main.ts (`dialog:pick-dir`, `export:save`, `app:version`, `shell:open-external` — the latter only allows `https://` URLs).

Key modules:
- [src/core/brands.ts](src/core/brands.ts) — brand registry (19 matcher entries); `matchBrand(make, model)` is order-sensitive (sub-brand keywords before parent brands).
- [src/core/logos.ts](src/core/logos.ts) + [src/core/logo-data.ts](src/core/logo-data.ts) — 品牌 logo(生成数据勿手改):simple-icons(CC0)13 个单色 path + thesvg-color(MIT)canon 彩色字标;无矢量资源的品牌(Hasselblad/Pentax/Ricoh/Sigma/OM System/通用)用 `logoText`+`accent` 文字字标回退。`drawBrandLogo` 支持 mono(信息栏文字色)/color(官方近似色,白上白/黑上黑自动回退文字色)。商标归各厂商,仅用于标注用户本人的照片。
- [src/core/model-format.ts](src/core/model-format.ts) — rule-based model-code → marketing name formatting (ILCE-7M4 → α7 IV, Z 6_2 → Z 6II, strip duplicated brand words). Generation-mark conversion (M<N>/_N → Roman) is restricted to Sony/Nikon lines only — Canon EOS M5 and Panasonic GM5 are real names, so other brands never convert. Applied in `settings.autoStrings` via the resolved brand id. Independently written from public EXIF naming conventions (reference implementation analyzed: ggchivalrous/yiyin, GPL-3.0 — no code/data copied).
- [src/core/fonts.ts](src/core/fonts.ts) + main.ts `fonts:*` IPC — user-imported fonts stored in `userData/fonts`, registered as `user-<name>` FontFaces at startup; render.ts `ensureFonts` awaits them. Per-row font selection lives in `settings.fonts` (keys: brand/model/lens/params/meta/author), applied per row kind in templates.
- Settings persistence: `loadSettings`/`saveSettings` (localStorage `lensmark.settings.v1`) auto-save in App.tsx; `serializeConfig`/`importConfig` power 导出配置/导入配置 (JSON, whitelist-merged on import, font FILES not included — must be re-imported per machine). Author field: FieldKey `author`, EXIF Artist tag, own row in shared templates.
- [src/core/settings.ts](src/core/settings.ts) — global `WatermarkSettings` (all photos share it) + `buildParams()` merging EXIF / placeholder / manual overrides.
- Templates are config-driven: shared engines ([frame.ts](src/core/templates/frame.ts), [backdrop.ts](src/core/templates/backdrop.ts), [card.ts](src/core/templates/card.ts), [strip.ts](src/core/templates/strip.ts), [stacked.ts](src/core/templates/stacked.ts)). All sizes derive from `unit = min(imgW,imgH) * 0.02 * scale` so preview and full-res export stay proportional.
- 信息布局(`settings.infoLayout`,`rows` 经典堆叠行 / `bar` 署名信息条)作用于**所有模板**;bar 布局由共享引擎 [bar.ts](src/core/templates/bar.ts) 绘制:space-between 双模块(左 = 型号/镜头,右 = logo ┃ EXIF 参数 / 作者·时间戳,分隔线在 logo 与文字之间),各引擎在 metrics/layout/draw 分支接入,colors 由引擎自身配色换算传入(frame 复用导出的 `frameColors`/`lumaOf`,backdrop 用 `isBrightBackdrop`)。`settings.authorTemplate`(默认 `@{author}`)渲染作者行,`{author}` 占位符,空作者剔除整段;`settings.logoStyle` 切彩色/单色 logo。`WatermarkParams.dateOriginal` 携带原始拍摄时间供 `formatTimestamp`(exif.ts)使用。
- Canvas-extending templates use optional hooks on `TemplateDef`: `frameLayout` (output size + photo placement), `paintBackground` (bg painted before the photo, receives the ImageBitmap — watermark opacity only affects text), `drawPhoto` (custom photo rendering, e.g. rounded clip + shadow in backdrop.ts). render.ts falls back to plain `drawImage` when hooks are absent.
- Position mapping: the five-option 位置 setting works for all templates. card/strip/stacked use `placeBox` directly; frame/backdrop derive `band` (top/bottom from the prefix — info bar / text band above or below the photo) and `textAlign` (left/center/right from the suffix; render.ts computes it into `TemplateContext.textAlign`).
- Adaptive contrast: frame's `sampleAdaptiveColor()` averages the photo's bottom strip and pushes mid-tones out of the contrast dead zone; backdrop's `isBrightBackdrop()` samples the *drawn canvas* text region via `getImageData` and picks dark/light text (threshold 0.55 in both).
- i18n: hand-rolled dictionaries in [src/i18n/](src/i18n/); `en.ts` keys must match `zh-CN.ts` exactly (typed by `Dict`). Canvas font loads via `ensureFonts()` in render.ts (canvas doesn't trigger webfont loading).

## Design tokens (hard rule)

UI chrome consumes **semantic tokens only** from [src/styles/tokens.css](src/styles/tokens.css) — the only file allowed to contain raw hex (plus watermark content colors in template TS files). Spacing only from the `--space-*` scale. Source of truth: `design-system/lensmark/tokens.json` (W3C DTCG) + `MASTER.md`, generated/revised via the `ui-ux-pro-max` skill (user requirement). Watermark colors (canvas) are separate content constants — never mix the two systems.

## Notes

- tsconfig has `noUnusedLocals`/`noUnusedParameters` and lib ES2021; lint fails on warnings.
- Photo import uses native `<input type="file">` + drag-drop (File objects directly in renderer), not a dialog IPC.
- Images >16384px per side are rejected at import (Chromium canvas limit).
- PNG export intentionally skips EXIF write-back (UI surfaces this); only JPEG targets get the splice.
- [electron-builder.json5](electron-builder.json5): appId `com.lensmark.app`, productName `LensMark`.
