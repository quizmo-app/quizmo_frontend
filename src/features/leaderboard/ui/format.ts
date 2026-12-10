/** « 1er », « 2e », « 10e ». */
export function formatRank(rank: number): string {
  return rank === 1 ? '1er' : `${rank}e`
}

/** « 0 pt », « 1 pt », « 1 700 pts ». */
export function formatPoints(points: number): string {
  return `${points.toLocaleString('fr-FR')} ${Math.abs(points) > 1 ? 'pts' : 'pt'}`
}
