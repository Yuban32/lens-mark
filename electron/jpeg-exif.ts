import path from 'node:path'

/**
 * JPEG 元数据字节级透传:
 * 从原图收集 EXIF(含厂商多段续传重组)、XMP、IPTC,拼接到 canvas 导出的 JPEG,
 * 并把 EXIF IFD0 中的 Orientation 强制写为 1 —— Chromium drawImage 已按 EXIF
 * 摆正像素,不修补会导致查看器二次旋转。
 *
 * 设计要点:
 * - 旗舰机身(Nikon Z8/Z9、Sony α7RⅤ 等)的 EXIF+MakerNotes 常 >64KB,厂商按
 *   「多个 APP1、每段带 Exif 头、载荷续传」拆分;这里重组为完整 TIFF,超限时再按
 *   同样格式拆分回写,不再整条丢弃。
 * - ICC 色彩配置文件不透传:canvas 重编码像素已是 sRGB(Chromium 按嵌入 ICC 转换过),
 *   回写旧 ICC(如 AdobeRGB)会错误标定;不标记 = 默认 sRGB 才是正确行为。
 */

export interface SpliceResult {
  data: Buffer
  exifWritten: boolean
}

const EXIF_MAGIC = Buffer.from('Exif\0\0', 'latin1')
const XMP_MAGIC = Buffer.from('http://ns.adobe.com/xap/1.0/\0', 'latin1')
const IPTC_MAGIC = Buffer.from('Photoshop 3.0\0', 'latin1')

/** Exif APP1 内 TIFF 分片上限(段长 0xFFFF - len 字段 2 - 头 6) */
const EXIF_CHUNK_MAX = 0xffff - 2 - EXIF_MAGIC.length
const XMP_PAYLOAD_MAX = 0xffff - 2 - XMP_MAGIC.length
const IPTC_PAYLOAD_MAX = 0xffff - 2 - IPTC_MAGIC.length

export function isJpeg(buf: Buffer): boolean {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
}

export function spliceJpegExif(target: Buffer, source: Buffer): SpliceResult {
  if (!isJpeg(target) || !isJpeg(source)) return { data: target, exifWritten: false }

  const meta = collectMetadata(source)
  if (meta.exifTiff !== null) patchOrientation(meta.exifTiff)
  const segments = buildInsertSegments(meta)

  const insertAt = findInsertOffset(target)
  if (segments.length === 0 || insertAt < 0) {
    return { data: target, exifWritten: false }
  }

  const data = Buffer.concat([target.subarray(0, insertAt), ...segments, target.subarray(insertAt)])
  return { data, exifWritten: meta.exifTiff !== null }
}

interface SourceMetadata {
  /** 重组后的完整 EXIF TIFF(可能 >64KB);无 EXIF 为 null */
  exifTiff: Buffer | null
  xmp: Buffer[]
  iptc: Buffer[]
}

/** 扫描源 JPEG 全部 marker,收集 Exif(多段)/XMP/IPTC 载荷 */
function collectMetadata(source: Buffer): SourceMetadata {
  const exifChunks: Buffer[] = []
  const xmp: Buffer[] = []
  const iptc: Buffer[] = []

  let o = 2
  while (o + 4 <= source.length) {
    if (source[o] !== 0xff) break
    const marker = source[o + 1]
    if (marker === 0xda || marker === 0xd9) break // SOS/EOI 之后是压缩数据
    const len = source.readUInt16BE(o + 2)
    if (len < 2) break
    const payload = source.subarray(o + 4, o + 2 + len)

    if (marker === 0xe1) {
      if (payload.length >= EXIF_MAGIC.length && payload.subarray(0, EXIF_MAGIC.length).equals(EXIF_MAGIC)) {
        const chunk = payload.subarray(EXIF_MAGIC.length)
        if (chunk.length > 0) exifChunks.push(Buffer.from(chunk))
      } else if (payload.length >= XMP_MAGIC.length && payload.subarray(0, XMP_MAGIC.length).equals(XMP_MAGIC)) {
        xmp.push(Buffer.from(payload.subarray(XMP_MAGIC.length)))
      }
    } else if (
      marker === 0xed &&
      payload.length >= IPTC_MAGIC.length &&
      payload.subarray(0, IPTC_MAGIC.length).equals(IPTC_MAGIC)
    ) {
      iptc.push(Buffer.from(payload.subarray(IPTC_MAGIC.length)))
    }
    o += 2 + len
  }

  return { exifTiff: exifChunks.length > 0 ? Buffer.concat(exifChunks) : null, xmp, iptc }
}

/** 插入段顺序:Exif(超限先压缩为单段,失败则多段透传)→ XMP → IPTC */
function buildInsertSegments(meta: SourceMetadata): Buffer[] {
  const segments: Buffer[] = []
  if (meta.exifTiff !== null) {
    const tiff = meta.exifTiff
    if (tiff.length <= EXIF_CHUNK_MAX) {
      const seg = buildAppn(0xe1, EXIF_MAGIC, tiff)
      if (seg !== null) segments.push(seg)
    } else {
      // 超限:剥离 MakerNotes/缩略图后压回单段(Windows 只读第一个 APP1)
      const compact = compactExifTiff(tiff)
      if (compact !== null && compact.length <= EXIF_CHUNK_MAX) {
        const seg = buildAppn(0xe1, EXIF_MAGIC, compact)
        if (seg !== null) segments.push(seg)
      } else {
        // 解析失败兜底:多段透传(exiftool 等拼接读取端可还原)
        for (let off = 0; off < tiff.length; off += EXIF_CHUNK_MAX) {
          const seg = buildAppn(0xe1, EXIF_MAGIC, tiff.subarray(off, off + EXIF_CHUNK_MAX))
          if (seg !== null) segments.push(seg)
        }
      }
    }
  }
  for (const x of meta.xmp) {
    const seg = x.length <= XMP_PAYLOAD_MAX ? buildAppn(0xe1, XMP_MAGIC, x) : null
    if (seg !== null) segments.push(seg)
  }
  for (const p of meta.iptc) {
    const seg = p.length <= IPTC_PAYLOAD_MAX ? buildAppn(0xed, IPTC_MAGIC, p) : null
    if (seg !== null) segments.push(seg)
  }
  return segments
}

function buildAppn(marker: number, magic: Buffer, payload: Buffer): Buffer | null {
  const segLen = magic.length + payload.length + 2
  if (segLen > 0xffff) return null
  const seg = Buffer.alloc(4 + magic.length + payload.length)
  seg[0] = 0xff
  seg[1] = marker
  seg.writeUInt16BE(segLen, 2)
  magic.copy(seg, 4)
  payload.copy(seg, 4 + magic.length)
  return seg
}

/* ==== TIFF 压缩整形:剥离 MakerNotes 与缩略图 IFD1,重排为紧凑单段 EXIF ==== */

const TYPE_SIZES: Record<number, number> = {
  1: 1, // BYTE
  2: 1, // ASCII
  3: 2, // SHORT
  4: 4, // LONG
  5: 8, // RATIONAL
  6: 1, // SBYTE
  7: 1, // UNDEFINED
  8: 2, // SSHORT
  9: 4, // SLONG
  10: 8, // SRATIONAL
  11: 4, // FLOAT
  12: 8, // DOUBLE
}

/** 单个值字节长度的安全上限(真正的巨块只有 MakerNotes 一类,Windows 不展示) */
const MAX_KEEP_VALUE = 32768

interface TiffEntry {
  tag: number
  type: number
  count: number
  /** 值字节总长(type × count) */
  byteLen: number
  /** ≤4 字节内联在条目中(源字节序原样 4 字节) */
  inline: boolean
  /** 非 inline 时值在源 TIFF 的偏移 */
  srcOffset: number
  rawValue: Buffer
  /** 整形后值的新偏移(非 inline,由布局阶段填充) */
  newOffset?: number
}

function makeReaders(tiff: Buffer, le: boolean) {
  return {
    read16: (o: number) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o)),
    read32: (o: number) => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o)),
  }
}

function readBuf32(buf: Buffer, le: boolean): number {
  return le ? buf.readUInt32LE(0) : buf.readUInt32BE(0)
}

function parseIfd(tiff: Buffer, offset: number, le: boolean): TiffEntry[] | null {
  if (offset < 8 || offset + 2 > tiff.length) return null
  const { read16, read32 } = makeReaders(tiff, le)
  const count = read16(offset)
  if (count === 0 || count > 512) return null
  if (offset + 2 + count * 12 > tiff.length) return null
  const entries: TiffEntry[] = []
  for (let i = 0; i < count; i++) {
    const e = offset + 2 + i * 12
    const tag = read16(e)
    const type = read16(e + 2)
    const size = TYPE_SIZES[type]
    if (size === undefined) continue
    const cnt = read32(e + 4)
    const byteLen = size * cnt
    const rawValue = Buffer.from(tiff.subarray(e + 8, e + 12))
    entries.push({
      tag,
      type,
      count: cnt,
      byteLen,
      inline: byteLen <= 4,
      srcOffset: byteLen <= 4 ? 0 : read32(e + 8),
      rawValue,
    })
  }
  return entries
}

/**
 * 超限 EXIF 的压缩整形:保留 IFD0 / ExifIFD / GPS / Interop 的全部标准标签,
 * 剥离 MakerNotes(0x927C)与缩略图 IFD1,重算全部偏移,输出紧凑 TIFF。
 * 失败(BigTIFF/结构异常)返回 null,由调用方回退多段透传。
 */
function compactExifTiff(tiff: Buffer): Buffer | null {
  if (tiff.length < 8) return null
  const le = tiff[0] === 0x49
  if (tiff[0] !== 0x49 && tiff[0] !== 0x4d) return null
  const { read16, read32 } = makeReaders(tiff, le)
  if (read16(2) !== 42) return null // BigTIFF(43)不支持,回退
  const ifd0Off = read32(4)

  const ifd0 = parseIfd(tiff, ifd0Off, le)
  if (!ifd0) return null

  let exifOff = -1
  let gpsOff = -1
  const ifd0Kept: TiffEntry[] = []
  for (const e of ifd0) {
    if (e.tag === 0x8769 && e.inline) {
      exifOff = readBuf32(e.rawValue, le) // ExifIFD 指针,重新生成
    } else if (e.tag === 0x8825 && e.inline) {
      gpsOff = readBuf32(e.rawValue, le) // GPS 指针,重新生成
    } else if (e.tag === 0x0201 || e.tag === 0x0202) {
      continue // 缩略图指针(异常位置)
    } else {
      ifd0Kept.push(e)
    }
  }

  let interopOff = -1
  const exifKept: TiffEntry[] = []
  const exifIfd = exifOff >= 0 ? parseIfd(tiff, exifOff, le) : null
  if (exifIfd) {
    for (const e of exifIfd) {
      if (e.tag === 0x927c) continue // MakerNotes
      if (e.tag === 0xa005 && e.inline) {
        interopOff = readBuf32(e.rawValue, le) // Interop 指针,重新生成
        continue
      }
      if (e.byteLen > MAX_KEEP_VALUE) continue
      if (!e.inline && e.srcOffset + e.byteLen > tiff.length) continue
      exifKept.push(e)
    }
  }

  const gpsKept: TiffEntry[] = []
  const gpsIfd = gpsOff >= 0 ? parseIfd(tiff, gpsOff, le) : null
  if (gpsIfd) {
    for (const e of gpsIfd) {
      if (e.byteLen > MAX_KEEP_VALUE) continue
      if (!e.inline && e.srcOffset + e.byteLen > tiff.length) continue
      gpsKept.push(e)
    }
  }

  const interopKept: TiffEntry[] = []
  const interopIfd = interopOff >= 0 ? parseIfd(tiff, interopOff, le) : null
  if (interopIfd) {
    for (const e of interopIfd) {
      if (e.byteLen > MAX_KEEP_VALUE) continue
      if (!e.inline && e.srcOffset + e.byteLen > tiff.length) continue
      interopKept.push(e)
    }
  }

  // 指针条目仅在其子 IFD 解析成功时重新生成
  const hasExif = exifIfd !== null
  const hasGps = gpsIfd !== null
  const hasInterop = interopIfd !== null
  if (hasExif) ifd0Kept.push({ tag: 0x8769, type: 4, count: 1, byteLen: 4, inline: true, srcOffset: 0, rawValue: Buffer.alloc(4) })
  if (hasGps) ifd0Kept.push({ tag: 0x8825, type: 4, count: 1, byteLen: 4, inline: true, srcOffset: 0, rawValue: Buffer.alloc(4) })
  if (hasInterop) exifKept.push({ tag: 0xa005, type: 4, count: 1, byteLen: 4, inline: true, srcOffset: 0, rawValue: Buffer.alloc(4) })

  // 布局:头 + 各 IFD(仅存在的)+ 值数据区
  const ifd0Size = 2 + ifd0Kept.length * 12 + 4
  const exifSize = hasExif ? 2 + exifKept.length * 12 + 4 : 0
  const gpsSize = hasGps ? 2 + gpsKept.length * 12 + 4 : 0
  const interopSize = hasInterop ? 2 + interopKept.length * 12 + 4 : 0
  const exifNew = hasExif ? 8 + ifd0Size : -1
  const gpsNew = hasGps ? 8 + ifd0Size + exifSize : -1
  const interopNew = hasInterop ? 8 + ifd0Size + exifSize + gpsSize : -1
  let valueCursor = 8 + ifd0Size + exifSize + gpsSize + interopSize

  // 为非内联值分配新偏移
  interface Copy {
    src: number
    dst: number
    len: number
  }
  const copies: Copy[] = []
  const assign = (entries: TiffEntry[]) => {
    for (const e of entries) {
      if (!e.inline) {
        copies.push({ src: e.srcOffset, dst: valueCursor, len: e.byteLen })
        e.newOffset = valueCursor
        valueCursor += e.byteLen
      }
    }
  }
  assign(ifd0Kept)
  assign(exifKept)
  assign(gpsKept)
  assign(interopKept)

  const w16 = (buf: Buffer, o: number, v: number) => (le ? buf.writeUInt16LE(v, o) : buf.writeUInt16BE(v, o))
  const w32 = (buf: Buffer, o: number, v: number) => (le ? buf.writeUInt32LE(v, o) : buf.writeUInt32BE(v, o))
  /** 写一个 IFD:count / 条目(指针条目值取 pointerMap,内联取原 4 字节,其余取新偏移)+ next=0 */
  const writeIfd = (buf: Buffer, base: number, entries: TiffEntry[], pointerMap: Map<number, number>) => {
    w16(buf, base, entries.length)
    entries.forEach((e, i) => {
      const at = base + 2 + i * 12
      w16(buf, at, e.tag)
      w16(buf, at + 2, e.type)
      w32(buf, at + 4, e.count)
      if (pointerMap.has(e.tag)) {
        w32(buf, at + 8, pointerMap.get(e.tag)!)
      } else if (e.inline) {
        e.rawValue.copy(buf, at + 8)
      } else {
        w32(buf, at + 8, e.newOffset ?? 0)
      }
    })
    w32(buf, base + 2 + entries.length * 12, 0) // next IFD = 0(IFD1 缩略图丢弃)
  }

  const out = Buffer.alloc(valueCursor)
  out[0] = tiff[0]
  out[1] = tiff[1]
  out[2] = tiff[2]
  out[3] = tiff[3]
  w32(out, 4, 8)
  const pointer0 = new Map<number, number>()
  if (hasExif) pointer0.set(0x8769, exifNew)
  if (hasGps) pointer0.set(0x8825, gpsNew)
  writeIfd(out, 8, ifd0Kept, pointer0)
  if (hasExif) writeIfd(out, exifNew, exifKept, hasInterop ? new Map([[0xa005, interopNew]]) : new Map())
  if (hasGps) writeIfd(out, gpsNew, gpsKept, new Map())
  if (hasInterop) writeIfd(out, interopNew, interopKept, new Map())
  for (const c of copies) tiff.copy(out, c.dst, c.src, c.src + c.len)

  return out
}

/** 元数据插在 SOI 之后、JFIF/其他段之前 —— 与相机原始布局一致。
 *  实测发现:Windows 照片属性处理器对「APP0 在 Exif 前」的布局会丢失部分 Exif 读取
 *  (原图是 Exif 先于一切,资源管理器可读;透传进 APP0 后的文件却读不到)。 */
function findInsertOffset(target: Buffer): number {
  if (!isJpeg(target)) return -1
  return 2
}

/** 把 IFD0 中 Orientation(tag 0x0112)的值改为 1;条目不存在则跳过 */
function patchOrientation(tiff: Buffer): void {
  const little = tiff[0] === 0x49 // 'II' = little-endian
  const read16 = (o: number) => (little ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o))
  const read32 = (o: number) => (little ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o))

  const ifd0 = read32(4)
  if (ifd0 + 2 > tiff.length) return
  const count = read16(ifd0)
  for (let i = 0; i < count; i++) {
    const entry = ifd0 + 2 + i * 12
    if (entry + 12 > tiff.length) return
    if (read16(entry) === 0x0112) {
      const type = read16(entry + 2)
      const valueCount = read32(entry + 4)
      if (valueCount !== 1) return
      if (type === 3) {
        if (little) tiff.writeUInt16LE(1, entry + 8)
        else tiff.writeUInt16BE(1, entry + 8)
      } else if (type === 4) {
        if (little) tiff.writeUInt32LE(1, entry + 8)
        else tiff.writeUInt32BE(1, entry + 8)
      }
      return
    }
  }
}

/** 导出文件名:仅取 basename,防路径注入 */
export function safeExportName(name: string): string {
  return path.basename(name).replace(/[\\/:*?"<>|]/g, '_')
}
