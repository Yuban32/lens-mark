# 镜印 LensMark — 多品牌相片水印生成器

桌面端(Electron)相片水印工具:导入照片后自动读取 EXIF 拍摄参数、识别相机品牌,套用「参数卡片」或「仿官方风格」水印,批量导出并保留原始 EXIF。

![技术栈](https://img.shields.io/badge/Electron%20·%20Vite%20·%20React%20·%20TypeScript-blue)

## 功能

- **EXIF 自动识别**:`exifr` 解析机型 / 镜头 / 焦段 / 光圈 / 快门 / ISO / 拍摄日期;无 EXIF 的照片(截图类)自动填占位参数,可手动编辑
- **型号显示名格式化**:机身代码自动转营销写法(SONY `ILCE-7M4` → `α7 IV`、NIKON `Z 6_2` → `Z 6II`、`Canon EOS R5` → `EOS R5`),规则基于公开的厂商命名惯例独立实现;规则覆盖不了的型号原样展示或手动覆盖
- **品牌识别**:19 组匹配(17 家厂商),按 Make/Model 自动归类 —— Sony / Canon / Nikon / Fujifilm / Leica / Hasselblad / 理光 / Pentax / LUMIX / Sigma / OM System / iPhone / 小米 / 华为 / vivo / OPPO / DJI / GoPro / Insta360
- **水印模板**:
  - 相框水印:照片 + 边框 + 底部信息栏,边框支持亮色 / 暗色 / **自适应**(自动采样照片底部区域均色,中性化 + 对比度修正后配色,文字颜色随之自动切换)
  - 参数卡片:**虚化底卡片**(照片圆角卡片浮于自身放大虚化的背景上,底部居中参数文字)/ 信息卡片(小红书风)/ 极简信息条 / 大字排版
  - 仿官方风格:索尼 / 佳能 / 富士 / 哈苏 / 徕卡(红点),排版近似 —— 官方字体有版权,使用开源近似字体
- **样式设置**:深/浅卡片、五向位置、整体缩放、不透明度、八个字段独立显隐、全局参数覆盖
- **批量导出**:JPG(质量可调)/ PNG,文件名后缀,导出进度
- **EXIF 保留**:JPG 导出在主进程做 APP1 段字节级拼接,完整保留原图 EXIF(含 makernotes/GPS),并修正 Orientation 防止二次旋转
- **中英双语**:中文默认,右上角可切换

## 格式支持

| | JPG | PNG | WebP |
|---|---|---|---|
| 导入 | ✅ | ✅ | ✅ |
| 导出 | ✅(回写 EXIF) | ✅(不回写 EXIF) | — |

RAW(CR3/ARW/RAF/DNG)与 HEIC 解码、GPS 反查地名在后续计划中。

## 开发

```bash
pnpm install        # 安装依赖(pnpm 10+;workspace 已允许 electron/esbuild 构建脚本)
pnpm dev            # 开发模式(Vite HMR + Electron)
pnpm lint           # ESLint(--max-warnings 0)
pnpm build          # tsc 类型检查 → vite build → electron-builder 打包
```

## 打包产物

- **Windows**:`pnpm exec electron-builder --win` 产出 NSIS 安装包(`-Setup.exe`)与 **MSI**(`.msi`)
- **macOS**:dmg 需在 macOS 上构建(`pnpm exec electron-builder --mac`),或推送 `v*` 标签触发 [.github/workflows/build.yml](.github/workflows/build.yml) —— CI 会同时构建 Windows(NSIS+MSI)与 macOS(dmg)并在 Artifacts 上传
- Linux:AppImage(`--linux`)

## 设计系统

视觉规格由 [ui-ux-pro-max](https://claude.ai) 技能检索生成,事实源在 `design-system/lensmark/`(W3C DTCG tokens + MASTER.md);应用层 token 在 `src/styles/tokens.css`(三层:primitives / semantic / component aliases),组件只允许引用 semantic 层。深色 OLED 风格,纯黑背景,Inter 字体(OFL 1.1,见 `src/assets/fonts/LICENSE-Inter.txt`)。

## 目录结构

```
electron/          主进程(窗口、IPC、jpeg-exif EXIF 拼接)
src/
  core/            exif 解析 / 品牌注册表 / 设置模型 / 渲染管线 / 导出编排
  core/templates/  水印模板(共享布局引擎 + 仿官方引擎)
  ui/components/   导入区 / 照片列表 / 预览 / 设置面板 / 导出面板
  i18n/            手写词典 + Provider
  styles/          design tokens / 全局样式
design-system/     设计事实源(MASTER.md + tokens.json)
```

## License

代码随本仓库;Inter 字体 SIL OFL 1.1;各品牌字标与配色为排版近似,仅用于个人水印创作。
