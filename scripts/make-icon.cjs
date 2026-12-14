// 纯 Node 生成 LensMark 桌面图标(零依赖):
// - build/icon.ico:256/128/64/48/32/24/16 多尺寸(256 为 PNG 条目,其余为 32 位 DIB)
// - build/icon.png:512×512(macOS icns 自动转换 / Linux AppImage 用)
// 图案与 public/lensmark.svg 同源:黑圆角方块 + 白圆环(镜筒)+ 红点(品牌标记)
// 运行:node scripts/make-icon.cjs
const zlib = require('node:zlib')
const fs = require('node:fs')
const path = require('node:path')

const ICO_SIZES = [256, 128, 64, 48, 32, 24, 16]
const PNG_SIZE = 512

/* ---- 绘制(SDF 抗锯齿,几何按 256 设计稿等比缩放)---- */
function drawPx(SIZE) {
  const px = Buffer.alloc(SIZE * SIZE * 4)
  const k = SIZE / 256
  const half = SIZE / 2
  const cornerR = 56 * k
  const ringR = 72 * k
  const ringW = 20 * k
  const dotR = 25.6 * k

  const put = (x, y, r, g, b, a) => {
    const o = (y * SIZE + x) * 4
    px[o] = r
    px[o + 1] = g
    px[o + 2] = b
    px[o + 3] = a
  }

  const roundRectSDF = (dx, dy, r) => {
    const ex = Math.abs(dx) - (half - r)
    const ey = Math.abs(dy) - (half - r)
    const ox = Math.max(ex, 0)
    const oy = Math.max(ey, 0)
    return Math.hypot(ox, oy) + Math.min(Math.max(ex, ey), 0) - r
  }

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = x + 0.5 - half
      const dy = y + 0.5 - half
      const d = Math.sqrt(dx * dx + dy * dy)

      const sq = roundRectSDF(dx, dy, cornerR)
      if (sq > 0.5) continue
      const sqA = Math.max(0, Math.min(1, 0.5 - sq))
      let r = 10 // #0A0A0B,与深色 UI 底一致
      let g = 10
      let b = 11
      let a = 255 * sqA

      // 白色镜筒圆环
      const ringDist = Math.abs(d - ringR) - ringW / 2
      if (ringDist < 0.5) {
        const t = Math.max(0, Math.min(1, 0.5 - ringDist))
        r = 250
        g = 250
        b = 250
        a = Math.max(a, 255 * t * sqA)
      }

      // 红点品牌标记
      if (d < dotR) {
        const t = Math.max(0, Math.min(1, dotR - d))
        r = 204
        g = 0
        b = 0
        a = Math.max(a, 255 * t * sqA)
      }

      put(x, y, Math.round(r), Math.round(g), Math.round(b), Math.round(a))
    }
  }
  return px
}

/* ---- PNG 编码 ---- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function encodePng(px, SIZE) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(SIZE, 0)
  ihdr.writeUInt32BE(SIZE, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1))
  for (let y = 0; y < SIZE; y++) {
    raw[y * (SIZE * 4 + 1)] = 0 // filter: none
    px.copy(raw, y * (SIZE * 4 + 1) + 1, y * SIZE * 4, (y + 1) * SIZE * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/* ---- DIB(32 位 BGRA + AND mask)编码,供 ICO 小尺寸条目 ---- */
function encodeDib(px, SIZE) {
  const rowBytes = SIZE * 4
  const xor = Buffer.alloc(rowBytes * SIZE)
  for (let y = 0; y < SIZE; y++) {
    const srcRow = (SIZE - 1 - y) * rowBytes // 自底向上
    for (let x = 0; x < SIZE; x++) {
      const s = srcRow + x * 4
      const d = y * rowBytes + x * 4
      xor[d] = px[s + 2] // B
      xor[d + 1] = px[s + 1] // G
      xor[d + 2] = px[s] // R
      xor[d + 3] = px[s + 3] // A
    }
  }
  const maskRow = Math.ceil(SIZE / 32) * 4
  const and = Buffer.alloc(maskRow * SIZE) // 全 0:透明度交给 alpha 通道
  const h = Buffer.alloc(40)
  h.writeUInt32LE(40, 0) // BITMAPINFOHEADER
  h.writeInt32LE(SIZE, 4)
  h.writeInt32LE(SIZE * 2, 8) // XOR + AND 两倍高
  h.writeUInt16LE(1, 12) // planes
  h.writeUInt16LE(32, 14) // bpp
  h.writeUInt32LE(0, 16) // BI_RGB
  h.writeUInt32LE(xor.length + and.length, 20)
  return Buffer.concat([h, xor, and])
}

/* ---- 组装 ICO ---- */
const png256 = encodePng(drawPx(256), 256)
const entries = ICO_SIZES.map((size) => ({
  size,
  data: size === 256 ? png256 : encodeDib(drawPx(size), size),
}))

const header = Buffer.alloc(6)
header.writeUInt16LE(0, 0) // reserved
header.writeUInt16LE(1, 2) // type: icon
header.writeUInt16LE(entries.length, 4)

let offset = 6 + entries.length * 16
const dirEntries = []
const datas = []
for (const e of entries) {
  const dir = Buffer.alloc(16)
  dir[0] = e.size === 256 ? 0 : e.size // 256 写 0
  dir[1] = e.size === 256 ? 0 : e.size
  dir[2] = 0 // 调色板
  dir[3] = 0 // reserved
  dir.writeUInt16LE(1, 4) // planes
  dir.writeUInt16LE(32, 6) // bpp
  dir.writeUInt32LE(e.data.length, 8)
  dir.writeUInt32LE(offset, 12)
  dirEntries.push(dir)
  datas.push(e.data)
  offset += e.data.length
}

const ico = Buffer.concat([header, ...dirEntries, ...datas])

/* ---- PNG(512,mac/linux)---- */
const png512 = encodePng(drawPx(PNG_SIZE), PNG_SIZE)

/* ---- 写盘 ---- */
const outDir = path.join(__dirname, '..', 'build')
fs.mkdirSync(outDir, { recursive: true })
fs.writeFileSync(path.join(outDir, 'icon.ico'), ico)
fs.writeFileSync(path.join(outDir, 'icon.png'), png512)
// public/ 下再放一份 ico:dev 直接被 BrowserWindow 引用,打包后随 public 进入 dist
const publicDir = path.join(__dirname, '..', 'public')
fs.writeFileSync(path.join(publicDir, 'icon.ico'), ico)
console.log(
  `icon.ico(${ico.length}B, ${ICO_SIZES.join('/')}) + icon.png(${PNG_SIZE}) → ${outDir};public/icon.ico ✓`,
)
