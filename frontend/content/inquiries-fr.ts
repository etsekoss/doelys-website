export const inquiriesFr = {
  title: "Demandes de contact", description: "Consultez les demandes reçues et suivez leur traitement.",
  navigation: "Navigation de l’administration", overview: "Vue d’ensemble", management: "Gestion", security: "Compte et sécurité",
  deniedTitle: "Accès réservé", deniedText: "Votre rôle ne permet pas de consulter les demandes de contact.",
  filters: "Filtrer les demandes", status: "Statut", kind: "Type", allStatuses: "Tous les statuts", allKinds: "Tous les types",
  apply: "Appliquer", reset: "Réinitialiser", invalidFilters: "Les filtres ou le numéro de page sont invalides. Réinitialisez la liste.",
  emptyTitle: "Aucune demande à afficher", emptyText: "Aucune demande ne correspond aux filtres actuels.",
  name: "Nom", email: "Adresse e-mail", date: "Date de réception", locale: "Langue de la demande", message: "Message", details: "Ouvrir la demande",
  previous: "Page précédente", next: "Page suivante", page: "Page", total: "Demandes trouvées", back: "Retour aux demandes",
  detailTitle: "Détail de la demande", reference: "Référence", treatment: "Traitement", save: "Enregistrer le statut", saving: "Enregistrement…",
  saved: "Le statut a été enregistré.", conflict: "Cette demande a été modifiée entre-temps. Le statut actuel est affiché ; vérifiez-le avant de réessayer.",
  failure: "Le statut n’a pas pu être enregistré. Réessayez.", invalid: "Choisissez un statut valide.",
  forbidden: "Cette action n’a pas pu être vérifiée. Rechargez la page et réessayez.",
  notFound: "Demande introuvable", notFoundText: "Cette demande n’existe pas ou n’est plus disponible.",
  statuses: { new: "Nouvelle", in_progress: "En cours", closed: "Clôturée" },
  kinds: { contact: "Contact", quote: "Devis" }, languages: { fr: "Français", en: "Anglais" },
};
export type InquiriesContent = typeof inquiriesFr;
