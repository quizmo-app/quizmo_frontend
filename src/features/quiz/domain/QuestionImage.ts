/**
 * QM-26 Ajouter une image à une question : image d'illustration d'une question de quiz.
 * Une seule image par question ; envoyer une nouvelle image remplace l'ancienne.
 */
import type { AppErrorCode } from '@/shared/domain/AppError'

export interface QuestionImage {
  mediaId: string
  /** URL relative servie par le serveur de l'IUT (`/api/medias/{uuid}`), jamais un lien externe. */
  url: string
}

/** Taille maximale d'une image : 5 Mo (5 Mo pile est accepté). */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

/** Formats acceptés, par extension (pré-contrôle) ; le serveur revérifie la signature réelle du fichier. */
export const ACCEPTED_IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'svg'] as const

/** Valeur de l'attribut `accept` du sélecteur de fichier. */
export const IMAGE_ACCEPT = '.png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml'

/** Libellé affiché à l'enseignant. */
export const ACCEPTED_IMAGE_LABEL = 'PNG, JPEG, WebP ou SVG, 5 Mo maximum'

export interface ImageFileInfo {
  name: string
  size: number
}

/**
 * Pré-contrôle côté client (étape 2 du scénario nominal) : extension, puis poids.
 * Il évite un envoi voué à l'échec ; le serveur reste seul juge (signature, fichier abîmé).
 */
export function checkImageFile(file: ImageFileInfo): AppErrorCode | null {
  const extension = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : ''
  if (!(ACCEPTED_IMAGE_EXTENSIONS as readonly string[]).includes(extension)) return 'IMAGE_FORMAT_REFUSED'
  if (file.size > MAX_IMAGE_BYTES) return 'IMAGE_TOO_LARGE'
  return null
}

/** « 850 Ko », « 4,8 Mo ». */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`
  return `${(bytes / (1024 * 1024)).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`
}
