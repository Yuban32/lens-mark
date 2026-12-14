import type { PhotoItem } from './photo'
import { renderWatermark } from './render'
import type { WatermarkSettings } from './settings'

export interface ExportOptions {
  dir: string
  format: 'jpeg' | 'png'
  /** 0.1–1,仅 JPEG */
  quality: number
  suffix: string
}

export interface ExportResult {
  total: number
  succeeded: number
  exifWritten: number
  failed: number
}

interface IpcExportResult {
  path: string
  exifWritten: boolean
}

function canvasToBlob(canvas: HTMLCanvasElement, format: 'jpeg' | 'png', quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), `image/${format}`, quality)
  })
}

export function exportFilename(name: string, opts: ExportOptions): string {
  const base = name.replace(/\.[^.]+$/, '')
  return `${base}${opts.suffix}.${opts.format === 'jpeg' ? 'jpg' : 'png'}`
}

/** 批量导出:逐张全分辨率渲染 → toBlob → 主进程回写 EXIF 并写盘。 */
export async function exportPhotos(
  photos: PhotoItem[],
  settings: WatermarkSettings,
  opts: ExportOptions,
  onProgress?: (i: number, n: number) => void,
): Promise<ExportResult> {
  const result: ExportResult = { total: photos.length, succeeded: 0, exifWritten: 0, failed: 0 }

  for (let i = 0; i < photos.length; i++) {
    const photo = photos[i]
    onProgress?.(i + 1, photos.length)
    try {
      const canvas = await renderWatermark(photo, settings)
      const blob = await canvasToBlob(canvas, opts.format, opts.quality)
      const buffer = await blob.arrayBuffer()
      // 仅 JPEG 目标格式才读取原文件字节用于回写
      const exifSource = opts.format === 'jpeg' ? await photo.file.arrayBuffer() : null
      const res = (await window.ipcRenderer.invoke('export:save', {
        buffer,
        exifSource,
        dir: opts.dir,
        filename: exportFilename(photo.name, opts),
      })) as IpcExportResult
      result.succeeded += 1
      if (res.exifWritten) result.exifWritten += 1
    } catch {
      result.failed += 1
    }
    // 让出主线程,保证进度 UI 刷新
    await new Promise((r) => window.setTimeout(r, 0))
  }
  return result
}
