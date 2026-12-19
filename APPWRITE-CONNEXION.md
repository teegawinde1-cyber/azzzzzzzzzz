# Connexion Appwrite — MangaToAnime AI

## Projet

- Endpoint : https://fra.cloud.appwrite.io/v1
- Project ID : 6b27171c0016c109c8f0
- Bucket ID : manga-sources
- Bucket : MangaToAnime AI - Sources

## Mode d'utilisation : un seul utilisateur

MangaToAnime AI est actuellement un studio personnel. L'application ne doit pas proposer d'inscription publique ni de création de comptes pour d'autres personnes.

Prévoir uniquement un écran de connexion (email + mot de passe) avec Appwrite Account. Le propriétaire crée/active son compte une seule fois depuis Appwrite Console. L'application ne doit jamais intégrer de clé API serveur ni stocker un mot de passe en clair.

Après connexion, utiliser la session Appwrite pour téléverser dans le bucket. À la déconnexion, masquer la bibliothèque cloud et fermer la session. Ne pas afficher de bouton « créer un compte » ou « s'inscrire ».

## Sécurité du bucket

Le bucket autorise la création de fichiers aux utilisateurs authentifiés (`create(\"users\")`). La sécurité au niveau des fichiers est activée. Les fichiers créés via la session utilisateur doivent rester privés et appartenir à ce seul compte. Ne pas rendre le bucket public.

Le SDK Web officiel et `Storage.createFile()` doivent être utilisés pour les transferts avec reprise/blocs. Le découpage SDK en requêtes de 5 Mo fiabilise le transport, mais ne réduit pas la taille logique du fichier.

## Limite actuelle

La taille maximale configurée du bucket est de 50 000 000 octets (50 Mo). Le PDF de 84 Mo ne peut donc pas être envoyé comme un seul fichier dans ce bucket, même si le SDK le transfère par blocs.

Pour accepter le manga de 84 Mo sans changer d'offre, il faut développer un découpage réel du document en plusieurs PDF indépendants de moins de 50 Mo, ou une stratégie équivalente, puis enregistrer un manifeste pour retrouver l'ordre des parties. Ce mécanisme n'est pas encore développé.

## Domaine web

Le domaine GitHub Pages est enregistré comme plateforme Web dans Appwrite : `teegawinde1-cyber.github.io`. Une plateforme `localhost` est également présente pour les essais locaux.

## À faire

1. L'écran de connexion privé et le téléversement vers le bucket sont intégrés au site (fichiers `cloud.js`, `index.html`, `app.js`).
2. Créer le compte propriétaire depuis Appwrite Console > Auth > Users, puis se connecter sur le site. Le site ne propose aucun formulaire d'inscription.
3. Tester la connexion et un petit téléversement depuis le site publié.
4. Ajouter ensuite la gestion des gros mangas (84 Mo) avec fractionnement réel.
5. Ajouter une bibliothèque cloud permettant de parcourir et télécharger les fichiers déjà envoyés.

Documentation SDK :
https://appwrite.io/docs/references/cloud/client-web/storage
