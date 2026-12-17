/**
 * Reconnaissance d'une image par sa signature (magic bytes), pour le serveur mock (QM-26).
 * Version simplifiée de app/medias/images.py : mêmes formats, mêmes refus, sans contrôle des CRC PNG.
 */
export type ImageSniff =
  | { ok: true; mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/svg+xml' }
  | { ok: false; reason: 'FORMAT' | 'UNREADABLE' }

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function startsWith(bytes: Uint8Array, prefix: number[], offset = 0): boolean {
  return prefix.every((value, i) => bytes[offset + i] === value)
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, end))
}

/** Blocs PNG enchaînés jusqu'à IEND, sans dépasser la fin du fichier. */
function pngComplete(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let position = PNG.length
  let first = true
  while (position + 12 <= bytes.length) {
    const length = view.getUint32(position)
    const name = ascii(bytes, position + 4, position + 8)
    const end = position + 12 + length
    if (end > bytes.length || (first && name !== 'IHDR')) return false
    if (name === 'IEND') return true
    first = false
    position = end
  }
  return false
}

export function sniffImage(bytes: Uint8Array): ImageSniff {
  if (startsWith(bytes, PNG)) {
    return pngComplete(bytes) ? { ok: true, mimeType: 'image/png' } : { ok: false, reason: 'UNREADABLE' }
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    const complete = bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9
    return complete ? { ok: true, mimeType: 'image/jpeg' } : { ok: false, reason: 'UNREADABLE' }
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') {
    const size = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true)
    return size + 8 <= bytes.length ? { ok: true, mimeType: 'image/webp' } : { ok: false, reason: 'UNREADABLE' }
  }
  const text = new TextDecoder().decode(bytes)
  if (text.slice(0, 1024).includes('<svg')) {
    // Pas de déclaration d'entité (« billion laughs ») et une racine refermée.
    const complete = !text.includes('<!ENTITY') && /<\/svg>\s*$|\/>\s*$/.test(text.trim())
    return complete ? { ok: true, mimeType: 'image/svg+xml' } : { ok: false, reason: 'UNREADABLE' }
  }
  return { ok: false, reason: 'FORMAT' }
}
