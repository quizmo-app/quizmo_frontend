/**
 * Erreurs métier partagées (shared kernel).
 * Indépendantes du transport : l'infrastructure traduit les statuts HTTP
 * (400, 401, 403, 404, 409, 413, 415, 422, 5xx, coupure réseau) vers ces codes.
 */
export type AppErrorCode =
  | 'UNAUTHENTICATED' // 401 : JWT absent ou expiré → redirection CU1.1
  | 'FORBIDDEN' // 403 : cours d'un autre enseignant
  | 'NOT_FOUND' // 404 : cours introuvable
  | 'COURSE_ARCHIVED' // contrôle « cours non archivé »
  | 'PDF_UNAVAILABLE' // contrôle « PDF disponible »
  | 'MISSING_TITLE' // 400 (CU1.2) : titre de cours manquant
  | 'FILE_TOO_LARGE' // 413 (CU1.2) : PDF > 50 Mo
  | 'INVALID_FORMAT' // 415 (CU1.2) : fichier absent ou pas un PDF
  | 'UNREADABLE_PDF' // 422 (CU1.2) : PDF illisible ou chiffré
  | 'SERVER_UNAVAILABLE' // 503 (CU1.2/CU1.3) : base de données indisponible
  | 'FIELD_REQUIRED' // 400 (CU1.3) : champ obligatoire vide (titre de quiz, énoncé…)
  | 'QUIZ_NO_QUESTION' // 400 (CU1.3) : quiz sans aucune question
  | 'DURATION_INVALID' // 400 (CU1.3) : durée de question absente ou hors bornes
  | 'MCQ_OPTION_COUNT_INVALID' // 400 (CU1.3) : QCM à moins de 2 ou plus de 8 options
  | 'MCQ_NO_CORRECT_ANSWER' // 400 (CU1.3) : QCM sans aucune bonne réponse
  | 'MCQ_MULTIPLE_WITHOUT_FLAG' // 400 (CU1.3) : plusieurs bonnes réponses sans choix multiple
  | 'OPEN_ANSWER_REQUIRED' // 400 (CU1.3) : question notée sans réponse acceptée
  | 'POSITION_INVALID' // 400 (CU1.3/CU1.4) : position d'insertion hors du cours
  | 'QUIZ_INVALID' // 422 (CU1.4) : quiz sans question ou d'un autre cours
  | 'VERSION_NOT_CURRENT' // 409 (CU1.4) : insertion sur une version qui n'est plus la courante
  | 'QUIZ_ALREADY_INSERTED' // 409 (CU1.4) : quiz déjà inséré dans cette version
  | 'NETWORK' // coupure réseau → état « Interrompue »
  | 'COURSE_LOCKED' // 409 : présentation en cours, cours verrouillé (QM-17)
  | 'INVALID_STRUCTURE' // 422 : position de quiz hors des pages
  | 'QUESTION_NOT_CLOSED' // 409 (QM-21) : question encore en cours, résultats non disponibles
  | 'QUIZ_IN_SESSION' // 409 (QM-24) : séance de ce quiz en cours, barème figé
  | 'QUESTIONS_WITHOUT_CORRECT_ANSWER' // 422 (QM-24) : passage en Noté sans bonne réponse
  | 'POINTS_INVALID' // 400 (QM-24) : points hors bornes (0..2000) ou non entiers
  | 'IMAGE_TOO_LARGE' // 413 (QM-26) : image de plus de 5 Mo
  | 'IMAGE_FORMAT_REFUSED' // 415 (QM-26) : format d'image non accepté
  | 'IMAGE_UNREADABLE' // 415 (QM-26) : image abîmée ou incomplète
  | 'QUESTION_NOT_FOUND' // 404 (QM-26) : question introuvable
  | 'QUIZ_FORBIDDEN' // 403 (QM-26) : quiz d'un autre enseignant
  | 'LIVE_SESSION_NOT_FOUND' // 404 (QM-19) : séance ou question introuvable
  | 'LIVE_FORBIDDEN' // 403 (QM-19) : séance d'un autre enseignant
  | 'LIVE_NO_PARTICIPANT' // 409 (QM-15) : aucun étudiant dans la salle d'attente
  | 'LIVE_ACTION_REFUSED' // 409 (QM-19) : transition refusée (question déjà close ou en cours…)
  | 'PARTICIPANT_UNKNOWN' // 401 (CU3.4) : jeton participant absent ou inconnu
  | 'NOT_A_PARTICIPANT' // 403 (CU3.4) : l'étudiant n'a pas participé à cette séance
  | 'SESSION_NOT_FOUND' // 404 (CU3.4) : séance de quiz introuvable
  | 'QUIZ_NOT_FOUND' // 404 (CU1.7) : quiz introuvable ou déjà supprimé
  | 'QUIZ_NOT_OWNED' // 403 (CU1.7) : quiz d'un cours d'un autre enseignant
  | 'QUIZ_LOCKED' // 409 (CU1.7) : cours en séance, quiz non modifiable
  | 'QUIZ_HAS_ERRORS' // 400 (CU1.7) : quiz refusé, erreurs par champ
  | 'DUPLICATE_FORBIDDEN' // 403 (QM-30) : quiz source ou cours cible d'un autre enseignant
  | 'TARGET_COURSE_NOT_FOUND' // 404 (QM-30) : cours cible introuvable
  | 'TARGET_COURSE_LOCKED' // 409 (QM-30) : cours cible en séance
  | 'VERSION_ALREADY_CURRENT' // 409 (QM-29) : restauration de la version déjà active
  | 'VERSION_NOT_FOUND' // 404 (QM-29) : version introuvable ou d'un autre cours
  | 'VERSION_HISTORY_UNAVAILABLE' // 405 (QM-29) : historique non encore exposé par le serveur
  | 'INVALID_VERSION_ID' // 400/422 (QM-29) : identifiant de version mal formé
  | 'UNKNOWN'

export class AppError extends Error {
  readonly code: AppErrorCode

  constructor(code: AppErrorCode, message?: string) {
    super(message ?? defaultMessages[code])
    this.name = 'AppError'
    this.code = code
  }

  static from(error: unknown): AppError {
    if (error instanceof AppError) return error
    // Le détail technique reste en console : l'enseignant voit un message actionnable.
    console.error(error)
    return new AppError('UNKNOWN')
  }
}

/**
 * Messages affichés à l'enseignant (charte : vouvoiement, dire quoi faire, sans s'excuser,
 * nommer les choses comme l'enseignant les voit).
 */
export const defaultMessages: Record<AppErrorCode, string> = {
  UNAUTHENTICATED: 'Votre session a expiré. Reconnectez-vous pour continuer.',
  FORBIDDEN: "Ce cours appartient à un autre enseignant. Choisissez l'un de vos cours dans le tableau de bord.",
  NOT_FOUND: 'Ce cours est introuvable. Vérifiez le lien ou choisissez un cours dans le tableau de bord.',
  COURSE_ARCHIVED: 'Ce cours est archivé. Choisissez un cours non archivé pour lancer la présentation.',
  PDF_UNAVAILABLE: "Le PDF de ce cours n'est pas encore disponible. Réessayez dans quelques instants ou importez-le de nouveau.",
  MISSING_TITLE: 'Veuillez saisir le titre du cours.',
  FILE_TOO_LARGE:
    'Le fichier dépasse la taille maximale autorisée (50 Mo). Choisissez un PDF plus léger (compression, découpage).',
  INVALID_FORMAT: 'Le fichier doit être au format PDF.',
  UNREADABLE_PDF: 'Le PDF est illisible ou protégé. Fournissez un PDF non protégé, réexporté depuis la source.',
  SERVER_UNAVAILABLE: 'Réessayez dans quelques minutes ou prévenez l’administrateur.',
  FIELD_REQUIRED: 'Ce champ est obligatoire.',
  QUIZ_NO_QUESTION: 'Un quiz doit contenir au moins une question.',
  DURATION_INVALID: 'La durée doit être un nombre entier valide.',
  MCQ_OPTION_COUNT_INVALID: 'Un QCM doit avoir entre 2 et 8 options.',
  MCQ_NO_CORRECT_ANSWER: 'Un QCM doit avoir au moins une bonne réponse.',
  MCQ_MULTIPLE_WITHOUT_FLAG: 'Une seule bonne réponse sans choix multiple.',
  OPEN_ANSWER_REQUIRED: 'Une question notée doit avoir au moins une réponse acceptée.',
  POSITION_INVALID: 'La position choisie est hors du cours.',
  QUIZ_INVALID: "Ce quiz n'a pas de question, ou n'appartient pas à ce cours. Choisissez un autre quiz ou ajoutez-lui une question.",
  VERSION_NOT_CURRENT: 'Seule la version courante du cours accepte de nouvelles insertions.',
  QUIZ_ALREADY_INSERTED: 'Ce quiz est déjà inséré dans cette version. Déplacez l’insertion existante ou choisissez un autre quiz.',
  NETWORK: 'La connexion au serveur est interrompue. Vérifiez votre réseau, puis reprenez la présentation.',
  COURSE_LOCKED: 'Une présentation de ce cours est en cours. Terminez-la pour modifier ou supprimer le cours.',
  INVALID_STRUCTURE:
    'Position invalide : un quiz est placé hors des pages du cours. Replacez-le entre la première et la dernière page, puis enregistrez.',
  QUIZ_NOT_FOUND: 'Ce quiz est introuvable : il a peut-être été supprimé. Revenez au cours pour voir ses quiz.',
  QUIZ_NOT_OWNED: 'Ce quiz appartient à un autre enseignant. Choisissez un quiz de l’un de vos cours.',
  QUIZ_LOCKED: 'Ce cours est en cours de présentation. Terminez la séance avant de modifier ou supprimer ce quiz.',
  QUIZ_HAS_ERRORS: 'Le quiz contient des erreurs. Corrigez les champs signalés, puis enregistrez.',
  DUPLICATE_FORBIDDEN: 'Vous ne pouvez dupliquer que vos propres quiz, et seulement vers l’un de vos cours.',
  TARGET_COURSE_NOT_FOUND: 'Le cours choisi est introuvable : il a peut-être été supprimé. Choisissez un autre cours.',
  TARGET_COURSE_LOCKED:
    'Le cours choisi est en cours de présentation. Terminez la séance avant d’y copier un quiz, ou choisissez un autre cours.',
  IMAGE_TOO_LARGE: "L'image dépasse la taille maximale autorisée (5 Mo). Réduisez ou compressez l'image, puis réessayez.",
  IMAGE_FORMAT_REFUSED: "Format d'image non accepté. Choisissez une image PNG, JPEG, WebP ou SVG.",
  IMAGE_UNREADABLE:
    "L'image est illisible (fichier abîmé ou incomplet). Réenregistrez-la depuis votre logiciel d'image, puis réessayez.",
  QUESTION_NOT_FOUND: 'Cette question est introuvable. Revenez au cours, puis rouvrez le quiz.',
  QUIZ_FORBIDDEN: 'Ce quiz appartient à un autre enseignant : vous ne pouvez pas modifier ses images.',
  LIVE_SESSION_NOT_FOUND: 'Cette séance de quiz est introuvable. Clôturez le quiz, puis relancez-le depuis la présentation.',
  LIVE_FORBIDDEN: 'Cette séance de quiz appartient à un autre enseignant.',
  LIVE_NO_PARTICIPANT: 'Aucun étudiant n’a rejoint le quiz. Attendez qu’au moins un étudiant saisisse le code.',
  LIVE_ACTION_REFUSED: 'Cette action n’est plus possible : l’état de la question a changé. Rechargez l’écran du quiz.',
  // Messages vus par l'étudiant (CU3.4), même voix : vouvoiement, dire quoi faire.
  PARTICIPANT_UNKNOWN:
    "Ce navigateur n'a pas rejoint la séance. Rejoignez-la avec le code affiché au tableau pour voir le classement.",
  NOT_A_PARTICIPANT: "Vous n'avez pas participé à cette séance : son classement est réservé à ses participants.",
  SESSION_NOT_FOUND: 'Cette séance est introuvable. Vérifiez le lien ou demandez le code à votre enseignant.',
  QUESTION_NOT_CLOSED: 'La question est encore en cours. Clôturez-la pour consulter ses résultats.',
  QUIZ_IN_SESSION: 'Une séance de ce quiz est en cours. Terminez-la pour modifier le barème.',
  QUESTIONS_WITHOUT_CORRECT_ANSWER:
    'Certaines questions n’ont pas de bonne réponse. Ajoutez une bonne réponse avant de passer ce quiz en mode Noté.',
  POINTS_INVALID: 'Les points doivent être un nombre entier compris entre 0 et 2000.',
  VERSION_ALREADY_CURRENT: 'Cette version est déjà active.',
  VERSION_NOT_FOUND: 'Cette version est introuvable ou n’appartient pas à ce cours. Rechargez l’historique des versions.',
  VERSION_HISTORY_UNAVAILABLE: 'L’historique des versions n’est pas encore disponible sur le serveur.',
  INVALID_VERSION_ID: 'Identifiant de version invalide. Rechargez l’historique des versions puis réessayez.',
  UNKNOWN: 'Le serveur ne répond pas comme prévu. Réessayez dans quelques instants.',
}
