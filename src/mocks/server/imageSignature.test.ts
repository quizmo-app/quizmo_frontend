import { describe, expect, it } from 'vitest'
import { sniffImage } from './imageSignature'

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)))

function chunk(name: string, data: number[] = []): number[] {
  const length = [0, 0, 0, data.length]
  return [...length, ...[...name].map((c) => c.charCodeAt(0)), ...data, 0, 0, 0, 0]
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const png = bytes(PNG_SIG, chunk('IHDR', new Array(13).fill(0)), chunk('IEND'))

describe('sniffImage', () => {
  it('reconnaît PNG, JPEG, WebP et SVG par leur contenu', () => {
    expect(sniffImage(png)).toEqual({ ok: true, mimeType: 'image/png' })
    expect(sniffImage(bytes([0xff, 0xd8, 0xff, 0xe0, 1, 2, 0xff, 0xd9]))).toEqual({ ok: true, mimeType: 'image/jpeg' })
    expect(sniffImage(bytes('RIFF', [4, 0, 0, 0], 'WEBP'))).toEqual({ ok: true, mimeType: 'image/webp' })
    expect(sniffImage(bytes('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toEqual({ ok: true, mimeType: 'image/svg+xml' })
  })

  it('refuse un GIF, un PDF ou un exécutable, quelle que soit l’extension (RIMG-05, RIMG-06)', () => {
    expect(sniffImage(bytes('GIF89a', [0, 0]))).toEqual({ ok: false, reason: 'FORMAT' })
    expect(sniffImage(bytes('%PDF-1.7'))).toEqual({ ok: false, reason: 'FORMAT' })
    expect(sniffImage(bytes('MZ', [0x90, 0]))).toEqual({ ok: false, reason: 'FORMAT' })
  })

  it('refuse un PNG tronqué et un SVG à entités (RIMG-07)', () => {
    expect(sniffImage(png.subarray(0, png.length - 12))).toEqual({ ok: false, reason: 'UNREADABLE' })
    expect(sniffImage(bytes('<!DOCTYPE svg [<!ENTITY a "b">]><svg></svg>'))).toEqual({ ok: false, reason: 'UNREADABLE' })
  })
})
