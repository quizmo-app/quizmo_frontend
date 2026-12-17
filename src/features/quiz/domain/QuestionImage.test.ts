import { describe, expect, it } from 'vitest'
import { checkImageFile, formatFileSize, MAX_IMAGE_BYTES } from './QuestionImage'

describe('checkImageFile (pré-contrôle QM-26)', () => {
  it('accepte PNG, JPEG, WebP et SVG, quelle que soit la casse (RIMG-01, RIMG-02)', () => {
    for (const name of ['a.png', 'b.JPG', 'c.jpeg', 'd.webp', 'e.Svg']) {
      expect(checkImageFile({ name, size: 1024 })).toBeNull()
    }
  })

  it('accepte 5 Mo pile et refuse 5 Mo + 1 octet (RIMG-03, RIMG-04)', () => {
    expect(checkImageFile({ name: 'a.png', size: MAX_IMAGE_BYTES })).toBeNull()
    expect(checkImageFile({ name: 'a.png', size: MAX_IMAGE_BYTES + 1 })).toBe('IMAGE_TOO_LARGE')
  })

  it('refuse les autres formats et les fichiers sans extension (RIMG-05)', () => {
    expect(checkImageFile({ name: 'anim.gif', size: 10 })).toBe('IMAGE_FORMAT_REFUSED')
    expect(checkImageFile({ name: 'cours.pdf', size: 10 })).toBe('IMAGE_FORMAT_REFUSED')
    expect(checkImageFile({ name: 'image', size: 10 })).toBe('IMAGE_FORMAT_REFUSED')
  })

  it('laisse passer un .exe renommé en .png : seul le serveur lit la signature (RIMG-06)', () => {
    expect(checkImageFile({ name: 'programme.png', size: 10 })).toBeNull()
  })
})

describe('formatFileSize', () => {
  it('Ko sous 1 Mo, Mo au-delà', () => {
    expect(formatFileSize(850 * 1024)).toBe('850 Ko')
    expect(formatFileSize(MAX_IMAGE_BYTES)).toBe('5 Mo')
  })
})
