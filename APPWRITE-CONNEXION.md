# Connexion Appwrite — MangaToAnime AI

## Projet connecté

- Endpoint : https://fra.cloud.appwrite.io/v1
- Project ID : 6b27171c0016c109c8f0
- Bucket ID : manga-sources
- Bucket : MangaToAnime AI - Sources

## Sécurité du bucket

Le bucket autorise la création de fichiers uniquement aux utilisateurs connectés (`create("users")`). La sécurité au niveau des fichiers est activée : ne rendez pas le bucket public et ne publiez jamais de clé API Appwrite dans le navigateur.

Le site devra proposer une connexion Appwrite (compte utilisateur) avant d'envoyer des fichiers. Utiliser le SDK Web officiel et `Storage.createFile()` : le SDK découpe automatiquement les fichiers en blocs de 5 Mo.

## Limite actuelle

La taille maximale configurée du bucket est de 50 000 000 octets (50 Mo). Le découpage en blocs améliore la fiabilité du transfert, mais ne contourne pas la taille maximale du fichier. Le PDF de 84 Mo ne peut donc pas encore être téléversé comme un seul fichier dans ce bucket.

Pour le prendre en charge sans changer d'offre, il faudra ajouter une fonction de découpage du PDF en plusieurs fichiers indépendants de moins de 50 Mo, puis gérer leur réassemblage côté serveur ou leur lecture comme volumes séparés. Ce travail n'est pas encore implémenté.

## Domaine web

Avant les essais depuis le site publié, ajouter le domaine exact du site dans Appwrite > Project > Platforms > Add platform > Web. Ne pas utiliser une clé API serveur dans le code du navigateur.

## Référence SDK

La documentation officielle Appwrite indique que les SDK gèrent automatiquement les téléversements par blocs (5 Mo par requête) pour les fichiers volumineux :
https://appwrite.io/docs/references/cloud/client-web/storage
