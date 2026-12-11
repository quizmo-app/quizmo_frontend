/** Nombre maximal de versions conservées par cours lors d'une restauration (QM-29). */
export const MAX_KEPT_VERSIONS = 3

/** Origine d'une version de cours : import initial/mise à jour ou restauration d'une ancienne version. */
export type VersionOrigin = 'IMPORT' | 'RESTAURATION'

/** Une version conservée dans l'historique d'un cours (QM-29). */
export interface CourseVersion {
  id: string
  versionNumber: number
  pageCount: number
  isCurrent: boolean
  origin: VersionOrigin
  sourceVersionId: string | null
  quizCount?: number
  createdAt?: Date
}

/** Trie les versions de la plus récente à la plus ancienne sans muter la liste d'origine. */
export function sortVersionsDescending(versions: CourseVersion[]): CourseVersion[] {
  return [...versions].sort((a, b) => b.versionNumber - a.versionNumber)
}

/** Vrai s'il existe au moins une ancienne version restaurable (RR-09 : indisponible avec une seule version). */
export function hasRestorableVersions(versions: CourseVersion[]): boolean {
  return versions.length > 1 && versions.some((version) => !version.isCurrent)
}

/** Vrai si cette version précise peut être restaurée par l'enseignant depuis l'éditeur. */
export function canRestoreVersion(
  version: Pick<CourseVersion, 'isCurrent'>,
  versions: CourseVersion[],
  locked: boolean,
  archived: boolean,
): boolean {
  return !locked && !archived && !version.isCurrent && hasRestorableVersions(versions)
}

/**
 * Version qui sera purgée lors d'une restauration si le plafond de versions conservées est atteint (RR-02).
 * Retourne `null` tant que le cours a moins de `maxVersions` versions.
 */
export function versionPurgedOnRestore(
  versions: CourseVersion[],
  maxVersions = MAX_KEPT_VERSIONS,
): CourseVersion | null {
  if (versions.length < maxVersions) return null
  return versions.reduce<CourseVersion | null>(
    (oldest, current) => (oldest === null || current.versionNumber < oldest.versionNumber ? current : oldest),
    null,
  )
}

/** Numéro de la version source d'une restauration, si elle figure encore dans l'historique conservé. */
export function sourceVersionNumberOf(
  version: Pick<CourseVersion, 'sourceVersionId'>,
  versions: CourseVersion[],
): number | null {
  if (!version.sourceVersionId) return null
  return versions.find((candidate) => candidate.id === version.sourceVersionId)?.versionNumber ?? null
}
