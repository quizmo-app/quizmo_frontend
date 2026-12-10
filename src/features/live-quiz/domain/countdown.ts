/**
 * Compte à rebours affiché (RP-05) : le serveur envoie le temps restant avec chaque `question:debut`,
 * mesuré par son horloge. On le convertit en échéance sur l'horloge monotone locale (`performance.now`),
 * ce qui ignore l'heure du téléphone, même décalée.
 */
export function deadlineFrom(remainingSeconds: number, receivedAtMs: number): number {
  return receivedAtMs + Math.max(0, remainingSeconds) * 1000
}

/** Secondes entières restantes, jamais négatives (arrondi au-dessus : « 1 » jusqu'à la fin). */
export function secondsLeft(deadlineMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000))
}

/** Part du temps écoulée, de 0 à 1, pour la barre de progression. */
export function elapsedRatio(deadlineMs: number, durationSeconds: number, nowMs: number): number {
  if (durationSeconds <= 0) return 1
  const left = Math.max(0, deadlineMs - nowMs) / 1000
  return Math.min(1, Math.max(0, 1 - left / durationSeconds))
}
