# Points ouverts

Retirer chaque point une fois tranché, et reporter les choix techniques dans [decisions.md](decisions.md).

## À valider

1. **Textes ajoutés pendant le développement.** Ils couvrent la commande des animations, les messages d'erreur du formulaire, la mention sur les données, la page 404 et le contenu des pages légales, en français et en anglais. Ils sont listés à la fin des [traductions](../content/DOELYS_traductions_anglaises_V1.md#textes-ajoutés-pendant-le-développement).
2. **Ajouts à la V9.** La V9 ne prévoit ni ces éléments ni leur emplacement. Ils sont décrits dans les [décisions](decisions.md) :
   - le lien vers l'autre langue ;
   - la commande des animations ;
   - la page de contact sans JavaScript ;
   - les pages légales ;
   - la page 404.

## Toujours en attente

3. **Demandes de devis.** Le cahier des charges ne décrit qu'un formulaire de contact. Le backend accepte les deux types, mais les champs d'un devis restent à définir. Le site n'envoie que des demandes de contact.
4. **Limites de saisie.** La V9 et le cahier des charges diffèrent : 100 ou 120 caractères pour le nom, 12 ou 10 au minimum pour le message. Le site et le backend appliquent le cahier des charges.
5. **Statuts de traitement.** `new`, `in_progress` et `closed` sont une proposition. Sans espace d'administration, ils se modifient directement en base.
6. **En-tête entre 821 et 1020 pixels.** En français, les liens de l'en-tête passent sur deux lignes, et le globe glisse derrière « Notre approche ». La V9 fait de même jusqu'à 970 pixels. Les 50 pixels d'écart viennent du lien « EN ». Le design n'a pas été modifié : réduire les espacements ou la taille du texte serait un choix de design.
7. **Page 404 sans JavaScript.** Le code 404 et la balise `noindex` sont corrects, mais sans JavaScript la page reste blanche. Next.js 16 ne rend la page 404 d'une langue que dans le navigateur. Les deux contournements possibles sont une page 404 unique sans langue, qui repose sur une option expérimentale, ou une copie de toutes les adresses du site dans `proxy.ts`. Aucun ne semble justifié pour un cas aussi rare.

## À fournir avant la mise en ligne

8. **Moyen de contact de secours.** Le message d'échec validé invite à utiliser « le moyen de contact indiqué ». Ce moyen (adresse e-mail ou téléphone) doit donc apparaître près du formulaire.
9. **Resend :** domaine vérifié, adresse d'expédition et adresse de réception des demandes. Les webhooks de suivi de la remise des e-mails viendront ensuite.
10. **Données personnelles :** durée de conservation des demandes et de l'empreinte de l'adresse IP, procédure de suppression et droits des personnes. Ces sections de la politique de confidentialité affichent « À compléter avant la mise en ligne ».
11. **Mentions légales :** éditeur, responsable de la publication et hébergeur. Ces sections affichent aussi « À compléter avant la mise en ligne ».
12. **Publication :** hébergement, nom de domaine (`SITE_URL`) et jeton `API_TOKEN` de production. Le proxy placé devant Next.js doit ajouter l'adresse du visiteur à la fin de `X-Forwarded-For`. Sinon, tous les visiteurs partageraient la même limite horaire.
13. **Textes :** formulation exacte de « Pourquoi DOELYS ? », libellé « missions techniques ciblées » et premier bouton de l'accueil (« Ce que nous construisons » dans la V9, « Découvrir nos solutions » à l'origine). Le site suit la V9.
14. **Identité visuelle :** logo final, police définitive et visuel Restovaer. Le site affiche la marque provisoire de la V9.

## Documentation

15. **Documents cités mais absents :** `DOELYS_charte_visuelle_direction_07_v1.md` et `DOELYS_tokens_direction_07.css`. Les valeurs de la V9 servent de référence en attendant.
16. **Cahier des charges :** il classe encore l'anglais en évolution ultérieure et prévoit des routes sans préfixe de langue. Les [décisions du 5 décembre](decisions.md) prévalent.
