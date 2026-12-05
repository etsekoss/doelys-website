# Points ouverts

Retirer chaque point une fois tranché, et reporter les choix techniques dans [decisions.md](decisions.md).

## À trancher avant le lot 1

1. **Arrêt des animations.** L'exigence F-24 demande de pouvoir désactiver le mouvement continu, mais la V9 n'a aucune commande pour le faire. Proposition : un bouton pause dans la barre basse de l'accueil, en face du lien « Pourquoi DOELYS ? », dans le même style rond.
2. **Traductions anglaises.** Elles attendent une [validation](../content/DOELYS_traductions_anglaises_V1.md).

## À trancher avant le lot 3

3. **Demandes de devis.** Le cahier des charges ne décrit qu'un formulaire de contact. Le backend accepte les deux types, mais les champs d'un devis restent à définir.
4. **Limites de saisie.** La V9 et le cahier des charges diffèrent : 100 ou 120 caractères pour le nom, 12 ou 10 au minimum pour le message. Le backend applique le cahier des charges.
5. **Confirmation au visiteur.** F-16 la prévoit après acceptation par le service de réception. Avec PostgreSQL comme source de vérité, elle intervient dès l'enregistrement, avant l'envoi des e-mails.
6. **Statuts de traitement.** `new`, `in_progress` et `closed` sont une proposition. Sans espace d'administration, ils se modifient directement en base.
7. **Protection contre les abus (F-19).** Elle est indispensable avant la mise en ligne : sans elle, le formulaire permettrait d'envoyer des accusés de réception en masse à des tiers.

## À fournir avant la mise en ligne

8. **Resend :** domaine vérifié, adresse d'expédition et adresse de réception des demandes.
9. **Données personnelles :** durée de conservation et procédure de suppression.
10. **Publication :** hébergement, nom de domaine, identité juridique, pages légales et canal de secours.
11. **Textes :** formulation exacte de « Pourquoi DOELYS ? », libellé « missions techniques ciblées » et premier bouton de l'accueil (« Ce que nous construisons » dans la V9, « Découvrir nos solutions » à l'origine).
12. **Identité visuelle :** logo final, police définitive et visuel Restovaer.

## Documentation

13. **Documents cités mais absents :** `DOELYS_charte_visuelle_direction_07_v1.md` et `DOELYS_tokens_direction_07.css`. Les valeurs de la V9 servent de référence en attendant.
14. **`AGENTS.md` :** il présente encore la stack, les routes et PostgreSQL comme des propositions. Sa mise à jour demande un accord explicite.
15. **Cahier des charges :** il classe encore l'anglais en évolution ultérieure et prévoit des routes sans préfixe de langue. Les [décisions du 5 décembre](decisions.md) prévalent.
