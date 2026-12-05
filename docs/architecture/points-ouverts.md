# Points ouverts

Retirer chaque point une fois tranché, et reporter les choix techniques dans [decisions.md](decisions.md).

## À trancher avant le lot 1

1. **Commande des animations.** Son principe est [validé](decisions.md), mais ni son emplacement ni sa forme, absents de la V9. Ils seront proposés au lot 1, dans la composition réelle.
2. **Traductions anglaises.** Elles attendent une [validation](../content/DOELYS_traductions_anglaises_V1.md), de même que le mot à mettre en couleur dans le titre anglais.

## À trancher avant le lot 3

3. **Demandes de devis.** Le cahier des charges ne décrit qu'un formulaire de contact. Le backend accepte les deux types, mais les champs d'un devis restent à définir.
4. **Limites de saisie.** La V9 et le cahier des charges diffèrent : 100 ou 120 caractères pour le nom, 12 ou 10 au minimum pour le message. Le backend applique le cahier des charges.
5. **Statuts de traitement.** `new`, `in_progress` et `closed` sont une proposition. Sans espace d'administration, ils se modifient directement en base.
6. **Protection contre les abus (F-19).** Obligatoire avant la mise en production, car le formulaire permettrait sinon d'envoyer des accusés de réception en masse à des tiers. À prévoir : limitation du débit, validation stricte, taille maximale des requêtes, protection contre les robots et observabilité.

## À fournir avant la mise en ligne

7. **Resend :** domaine vérifié, adresse d'expédition et adresse de réception des demandes.
8. **Données personnelles :** durée de conservation et procédure de suppression.
9. **Publication :** hébergement, nom de domaine, identité juridique, pages légales et canal de secours.
10. **Textes :** formulation exacte de « Pourquoi DOELYS ? », libellé « missions techniques ciblées » et premier bouton de l'accueil (« Ce que nous construisons » dans la V9, « Découvrir nos solutions » à l'origine).
11. **Identité visuelle :** logo final, police définitive et visuel Restovaer.

## Documentation

12. **Documents cités mais absents :** `DOELYS_charte_visuelle_direction_07_v1.md` et `DOELYS_tokens_direction_07.css`. Les valeurs de la V9 servent de référence en attendant.
13. **Cahier des charges :** il classe encore l'anglais en évolution ultérieure et prévoit des routes sans préfixe de langue. Les [décisions du 5 décembre](decisions.md) prévalent.
