/**
 * 品牌注册表:配置驱动,水印配色属于水印内容(画布),与 UI 的 CSS token 体系互不混用。
 * accent 为近似品牌色(官方色值有版权,仅作排版近似)。
 */

export interface Brand {
  id: string
  name: { zh: string; en: string }
  /** 大小写不敏感的 Make+Model 子串关键词,按数组顺序优先匹配 */
  match: string[]
  /** 水印上显示的字标 */
  logoText: string
  /** 水印强调色(画布) */
  accent: string
  /** 简单装饰标记(仿官方风格用) */
  mark?: 'red-dot'
  defaultTemplate: string
}

export const GENERIC_BRAND: Brand = {
  id: 'generic',
  name: { zh: '通用', en: 'Generic' },
  match: [],
  logoText: 'PHOTOGRAPHY',
  accent: '#F8FAFC',
  defaultTemplate: 'card',
}

/**
 * 顺序即优先级:子品牌关键词(如 PENTAX)排在母品牌(RICOH)之前,
 * 避免 "RICOH IMAGING / PENTAX KP" 这类组合被误归。
 */
export const BRANDS: Brand[] = [
  {
    id: 'sony',
    name: { zh: '索尼', en: 'Sony' },
    match: ['SONY', 'ILCE', 'ILME', 'DSC-'],
    logoText: 'SONY',
    accent: '#FFFFFF',
    defaultTemplate: 'card',
  },
  {
    id: 'canon',
    name: { zh: '佳能', en: 'Canon' },
    match: ['CANON', 'EOS'],
    logoText: 'Canon',
    accent: '#CC0000',
    defaultTemplate: 'card',
  },
  {
    id: 'nikon',
    name: { zh: '尼康', en: 'Nikon' },
    match: ['NIKON'],
    logoText: 'Nikon',
    accent: '#FFE100',
    defaultTemplate: 'card',
  },
  {
    id: 'fujifilm',
    name: { zh: '富士', en: 'Fujifilm' },
    match: ['FUJIFILM', 'FINEPIX'],
    logoText: 'FUJIFILM',
    accent: '#00A34D',
    defaultTemplate: 'card',
  },
  {
    id: 'leica',
    name: { zh: '徕卡', en: 'Leica' },
    match: ['LEICA'],
    logoText: 'LEICA',
    accent: '#E20612',
    mark: 'red-dot',
    defaultTemplate: 'card',
  },
  {
    id: 'hasselblad',
    name: { zh: '哈苏', en: 'Hasselblad' },
    match: ['HASSELBLAD', 'X1D', 'X2D', '907X', '907'],
    logoText: 'HASSELBLAD',
    accent: '#FFFFFF',
    defaultTemplate: 'card',
  },
  {
    id: 'pentax',
    name: { zh: '宾得', en: 'Pentax' },
    match: ['PENTAX'],
    logoText: 'PENTAX',
    accent: '#00A650',
    defaultTemplate: 'card',
  },
  {
    id: 'ricoh',
    name: { zh: '理光', en: 'Ricoh' },
    match: ['RICOH', 'GR III', 'GR II'],
    logoText: 'RICOH',
    accent: '#DE1B22',
    defaultTemplate: 'card',
  },
  {
    id: 'panasonic',
    name: { zh: '松下', en: 'Panasonic' },
    match: ['PANASONIC', 'LUMIX'],
    logoText: 'LUMIX',
    accent: '#0F6CB6',
    defaultTemplate: 'card',
  },
  {
    id: 'sigma',
    name: { zh: '适马', en: 'Sigma' },
    match: ['SIGMA'],
    logoText: 'SIGMA',
    accent: '#C8102E',
    defaultTemplate: 'card',
  },
  {
    id: 'om',
    name: { zh: '奥之心', en: 'OM System' },
    match: ['OM SYSTEM', 'OLYMPUS', 'OM-1', 'OM-5', 'E-M', 'PEN-'],
    logoText: 'OM SYSTEM',
    accent: '#0072BC',
    defaultTemplate: 'card',
  },
  {
    id: 'apple',
    name: { zh: '苹果', en: 'Apple' },
    match: ['APPLE', 'IPHONE'],
    logoText: 'iPhone',
    accent: '#FFFFFF',
    defaultTemplate: 'card',
  },
  {
    id: 'xiaomi',
    name: { zh: '小米', en: 'Xiaomi' },
    match: ['XIAOMI', 'REDMI', 'POCO'],
    logoText: 'Xiaomi',
    accent: '#FF6900',
    defaultTemplate: 'card',
  },
  {
    id: 'huawei',
    name: { zh: '华为', en: 'Huawei' },
    match: ['HUAWEI', 'HONOR'],
    logoText: 'HUAWEI',
    accent: '#CF0A2C',
    defaultTemplate: 'card',
  },
  {
    id: 'vivo',
    name: { zh: 'vivo', en: 'vivo' },
    match: ['VIVO', 'IQOO'],
    logoText: 'vivo',
    accent: '#415FFF',
    defaultTemplate: 'card',
  },
  {
    id: 'oppo',
    name: { zh: 'OPPO', en: 'OPPO' },
    match: ['OPPO', 'ONEPLUS', 'REALME'],
    logoText: 'OPPO',
    accent: '#00845C',
    defaultTemplate: 'card',
  },
  {
    id: 'dji',
    name: { zh: '大疆', en: 'DJI' },
    match: ['DJI', 'MAVIC'],
    logoText: 'DJI',
    accent: '#FFFFFF',
    defaultTemplate: 'card',
  },
  {
    id: 'gopro',
    name: { zh: 'GoPro', en: 'GoPro' },
    match: ['GOPRO', 'HERO'],
    logoText: 'GoPro',
    accent: '#FFFFFF',
    defaultTemplate: 'card',
  },
  {
    id: 'insta360',
    name: { zh: '影石', en: 'Insta360' },
    match: ['INSTA360'],
    logoText: 'Insta360',
    accent: '#2563EB',
    defaultTemplate: 'card',
  },
]

/** 按 EXIF 的 Make + Model 匹配品牌;未命中返回通用配置。 */
export function matchBrand(make: string, model: string): Brand {
  const haystack = `${make} ${model}`.toUpperCase()
  for (const brand of BRANDS) {
    if (brand.match.some((kw) => haystack.includes(kw.toUpperCase()))) {
      return brand
    }
  }
  return GENERIC_BRAND
}
