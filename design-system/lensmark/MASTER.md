# LensMark — Design System Master(事实源)

> **LOGIC:** 构建页面时先查 `design-system/lensmark/pages/[page].md`,存在则覆盖本文件;否则严格遵循以下规则。应用层消费 `src/styles/tokens.css`(由 `tokens.json` 对应生成)。

**Project:** LensMark — 多品牌相片水印生成器(桌面端)
**Generated:** 2026-12-14,由 ui-ux-pro-max 生成后按批准方案修订
**Provenance:** Style(Dark Mode OLED)与 Typography(Inter)来自 design-system 检索;调色板来自 color 域检索命中项 "Photography Studio — pure black + white contrast";桌面三栏 IA 为摄影工具通用约定(非库内匹配)。
**Design Dials:** Variance 4/10(Balanced)| Motion 3/10(Subtle)| Density 7/10(Standard)

---

## Global Rules

### Color Palette(Photography Studio)

| Role | Hex | CSS Variable |
|------|-----|--------------|
| Background | `#000000` | `--color-background` |
| Card / Surface | `#0C0C0C` | `--color-card` |
| Primary(面板/控件基底) | `#18181B` | `--color-primary` |
| On Primary | `#FFFFFF` | `--color-on-primary` |
| Secondary(控件填充) | `#27272A` | `--color-secondary` |
| On Secondary | `#FFFFFF` | `--color-on-secondary` |
| Accent/CTA(白,主操作) | `#F8FAFC` | `--color-accent` |
| On Accent/CTA | `#0F172A` | `--color-on-accent` |
| Foreground | `#FAFAFA` | `--color-foreground` |
| Muted | `#181818` | `--color-muted` |
| Muted Foreground | `#94A3B8` | `--color-muted-foreground` |
| Border | `#3F3F46` | `--color-border` |
| Border Subtle | `#27272A` | `--color-border-subtle` |
| Destructive | `#EF4444` | `--color-destructive` |
| On Destructive | `#000000` | `--color-on-destructive` |
| Ring(focus) | `#FFFFFF` | `--color-ring` |

**Color Notes:** 纯黑背景让照片成为唯一亮部;白 accent 用于唯一主操作(导入/导出),不做大面积白。

### Typography

- **Heading/Body Font:** Inter(`tabular-nums` 用于 EXIF 数字)
- **CJK 回退:** PingFang SC(macOS)/ Microsoft YaHei(Windows);字体文件随 M6 打包(OFL),不使用 Google Fonts 在线引入
- **字号:** 基准 14px(桌面密集工具);12 / 13 / 14 / 16 / 20 / 24;正文最小 12px;全部文字对比度 ≥4.5:1

### Spacing(Density 7)

`--space-*`:4 / 8 / 16 / 24 / 32 / 48 / 64 —— 组件间距只取该刻度(4 的倍数)。

### Radius / Shadow / Motion

- Radius:4 / 6 / 8 / 12(专业工具用小圆角)
- Shadow(深色适配):`0 1px 2px rgba(0,0,0,.4)` / `0 4px 12px rgba(0,0,0,.5)` / `0 12px 32px rgba(0,0,0,.6)`
- Motion:微动效 150–300ms(`--dur-fast`/`--dur-med`),easing `cubic-bezier(0.16,1,0.3,1)`;`prefers-reduced-motion` 下全部瞬时完成

---

## Desktop App IA(三栏,非库内匹配)

```
┌────────────────────────────────────────────────────────────┐
│ Header: LensMark 标题 · 语言切换                            │
├──────────┬──────────────────────────────┬──────────────────┤
│ 照片列表  │  实时预览(水印画布,纯黑底)  │ 设置面板          │
│ (缩略图, │                              │ 模板/样式/参数/   │
│  导入按钮)│                              │ 导出(可滚动)     │
└──────────┴──────────────────────────────┴──────────────────┘
```

左/右栏宽固定(~280px / ~320px),中栏弹性;面板用 `--color-card` + 细边框分隔,不做重投影。

---

## Component Specs(深色适配)

```css
.btn-accent  { background: var(--color-accent); color: var(--color-on-accent);
               border-radius: var(--radius-md); font-weight: 600;
               transition: all var(--dur-fast) var(--easing-standard); cursor: pointer; }
.btn-accent:hover { opacity: .9; }
.btn-secondary { background: var(--color-secondary); color: var(--color-on-secondary);
                 border: 1px solid var(--color-border); border-radius: var(--radius-md); }

.input, .select { background: var(--color-primary); color: var(--color-foreground);
                  border: 1px solid var(--color-border); border-radius: var(--radius-md);
                  font-size: var(--font-size-base); padding: 6px 10px;
                  transition: border-color var(--dur-fast) var(--easing-standard); }
.input:focus-visible { outline: 2px solid var(--color-ring); outline-offset: 1px; }

.panel { background: var(--color-card); border-color: var(--color-border-subtle); }
```

---

## Anti-Patterns(Do NOT Use)

- ❌ 浅色默认 / ❌ 组件内裸 hex 或刻度外 px(token 逃逸)
- ❌ emoji 当图标 —— 一律 Lucide SVG
- ❌ 无 cursor:pointer、无过渡的瞬变、不可见的 focus
- ❌ 对比度 <4.5:1 的文字
- ❌ 实时预览缺失、canvas 卡顿、隐藏逻辑(库内避雷项)

## Pre-Delivery Checklist

- [ ] 无 emoji 图标(全 Lucide)
- [ ] 所有可点元素 cursor:pointer;hover 过渡 150–300ms
- [ ] 文字对比度 ≥4.5:1(深色下逐档核对)
- [ ] 键盘 focus 可见(白色 ring)
- [ ] `prefers-reduced-motion` 支持
- [ ] 组件无 token 逃逸(原始色值仅存在于 tokens.css)
