/**
 * Ordre des choix sur l'écran étudiant : mélangé pour chaque étudiant, pour limiter la copie
 * sur le voisin. Le mélange dépend d'une graine (jeton participant + question) et non du hasard,
 * pour que l'ordre reste le même quand le serveur renvoie la question à la reconnexion.
 */
export function shuffleChoices<T>(choices: readonly T[], seed: string): T[] {
  const random = mulberry32(hashString(seed))
  const shuffled = [...choices]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled
}

/** FNV-1a 32 bits. */
function hashString(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** Générateur pseudo-aléatoire à graine, valeurs dans [0, 1). */
function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
