/**
 * 相机型号显示名格式化(独立实现)。
 *
 * 依据公开的厂商 EXIF 命名惯例,把机身代码转成营销写法:
 *   SONY  ILCE-7M4  → α7 IV     (ILCE- 前缀 → α;尾部 M<N> 是第 N 代 → 罗马数字)
 *   SONY  DSC-RX100M7 → RX100 VII
 *   NIKON Z 6_2    → Z 6II       (下划线数字是代数 → 罗马数字,无空格)
 *   Canon Canon EOS R5 → EOS R5  (型号串里重复的品牌词去掉)
 *   DC-S5M2 / DMC-GH5M2 → S5 II / GH5 II(Panasonic 卡口前缀 + 代数)
 *
 * 规则命中不了的型号原样保留;手机/运动相机的私有编码(如 DJI FC3343、
 * 国产手机工程代号)不做猜测映射,交给手动参数覆盖。
 */

/** 需要从型号串头部剥离的重复品牌词(部分厂商把 Make 复写进 Model) */
const BRAND_WORD_RE = /^(?:Canon|NIKON|FUJIFILM|LEICA|HASSELBLAD|OLYMPUS|OM SYSTEM|RICOH|PENTAX|SIGMA)\s+/i

/** 代数标记:M<N> 或 _<N>(仅 N ≥ 2 才有意义,1 代不转换;只在已验证惯例的品牌线上使用) */
const MARK_RE = /^(.+?)(?:M(\d+)|_(\d+))$/

export function toRoman(num: number): string {
  const table: [number, string][] = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ]
  let out = ''
  for (const [v, sym] of table) {
    while (num >= v) {
      out += sym
      num -= v
    }
  }
  return out
}

/** 尾部代数标记转罗马数字;sep 决定是否在代数前留空格 */
function markToRoman(model: string, sep: '' | ' '): string {
  const m = model.match(MARK_RE)
  if (!m) return model
  const n = Number(m[2] ?? m[3])
  if (!Number.isInteger(n) || n < 2 || n > 20) return model
  return `${m[1]}${sep}${toRoman(n)}`
}

function stripBrandWord(model: string): string {
  return model.replace(BRAND_WORD_RE, '')
}

/**
 * 各品牌的型号展示规则(键为 brands.ts 的品牌 id;未列出的品牌原样返回)。
 * 代数标记转换只用于命名惯例已验证的线:
 *   Sony ILCE-/ILME-/ZV-/DSC-(M<N>)与 Nikon(<N> 下标)——
 *   Canon(EOS M5/M10)、Panasonic(GM5)等存在 M 结尾的正名,一律不做 M 转换。
 */
const MODEL_RULES: Record<string, (model: string) => string> = {
  sony: (m) => {
    const body = stripBrandWord(m)
    const pm = body.match(/^(ILCE-|ILME-|ZV-|DSC-)(.+)$/i)
    if (!pm) return body
    const core = markToRoman(pm[2], ' ')
    return /^ILCE-$/i.test(pm[1]) ? 'α' + core : /^ZV-$/i.test(pm[1]) ? 'ZV-' + core : core
  },
  nikon: (m) => markToRoman(stripBrandWord(m), ''), // Z 6_2 → Z 6II
  canon: (m) => stripBrandWord(m), // EOS 前缀保留(官方写法),不做 M 转换(EOS M5 是正名)
  panasonic: (m) => stripBrandWord(m).replace(/^(?:DC|DMC)-/i, ''), // GM5 等正名不做转换
  om: (m) => stripBrandWord(m),
  fujifilm: (m) => stripBrandWord(m),
  leica: (m) => stripBrandWord(m),
  hasselblad: (m) => stripBrandWord(m),
  ricoh: (m) => stripBrandWord(m),
  pentax: (m) => stripBrandWord(m),
  sigma: (m) => stripBrandWord(m),
  apple: (m) => m,
  xiaomi: (m) => m,
  huawei: (m) => m,
  vivo: (m) => m,
  oppo: (m) => m,
  dji: (m) => m,
  gopro: (m) => m,
  insta360: (m) => m,
}

/** 按品牌格式化型号;未知品牌/规则不命中时原样返回 */
export function formatModel(brandId: string, rawModel: string): string {
  const model = rawModel.trim()
  if (model === '') return ''
  const rule = MODEL_RULES[brandId]
  const formatted = rule ? rule(model) : model
  return formatted.trim() === '' ? model : formatted
}
