/**
 * QM-26 Ajouter une image à une question : image d'illustration d'une question de quiz.
 * Une seule image par question ; envoyer une nouvelle image remplace l'ancienne.
 * (QM-27 n'en lit que l'adresse ; la branche QM-26 complète ce fichier avec les règles d'envoi.)
 */
export interface QuestionImage {
  mediaId: string
  /** URL relative servie par le serveur de l'IUT (`/api/medias/{uuid}`), jamais un lien externe. */
  url: string
}
