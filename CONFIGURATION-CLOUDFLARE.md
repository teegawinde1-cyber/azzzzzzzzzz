# Mise en place du stockage cloud (Cloudflare R2)

Cette étape prépare le service de réception des mangas volumineux. Le code est dans `cloudflare-worker/src/index.js`, mais il n'est PAS encore déployé et le site ne lui envoie encore aucun fichier.

## Pourquoi Cloudflare R2 ?

La documentation officielle annonce un quota gratuit R2 de 10 Go-mois, 1 million d'opérations de classe A et 10 millions de classe B par mois, avec transfert sortant gratuit. Le quota est partagé par le compte et peut être dépassé : il faut surveiller l'usage et ne pas autoriser de facturation payante si le budget reste strictement nul.

Le transfert multipart R2 permet de reprendre les blocs qui échouent. Le Worker reçoit des blocs de 8 Mio au lieu d'un unique gros fichier. Le manga de 84 Mo tient dans le quota de stockage annoncé, sous réserve de l'espace déjà utilisé sur le compte.

Sources officielles :
- https://developers.cloudflare.com/r2/pricing/
- https://developers.cloudflare.com/r2/api/workers/workers-multipart-usage/
- https://developers.cloudflare.com/r2/platform/limits/

## Configuration nécessaire dans le compte Cloudflare

1. Créer ou ouvrir un compte Cloudflare.
2. Dans R2 Object Storage, créer un bucket nommé exactement `mangatoanime-sources`, en stockage Standard.
3. Dans Workers & Pages, créer un Worker nommé `mangatoanime-upload`.
4. Déployer le contenu de `cloudflare-worker/src/index.js` comme code du Worker (ou déployer avec Wrangler depuis un environnement de développement).
5. Ajouter le binding R2 au Worker :
   - Variable / Binding : `MANGA_BUCKET`
   - Bucket : `mangatoanime-sources`
6. Ajouter un secret Worker nommé `UPLOAD_TOKEN` avec une longue valeur aléatoire privée. Ne jamais le mettre dans GitHub, dans un message public ou dans le code source.
7. Déployer le Worker et noter son adresse `https://…workers.dev`.

Le fichier `wrangler.toml` contient déjà le nom du Worker et le binding attendus. Avec Wrangler, la commande de déploiement est `npx wrangler deploy`; le secret peut être ajouté avec `npx wrangler secret put UPLOAD_TOKEN`.

## Sécurité et limites actuelles

- Toutes les routes API exigent le secret Bearer.
- Le secret n'est pas inclus dans le dépôt.
- Le code accepte PDF et images courantes, avec une taille maximale configurée de 200 Mo.
- Les blocs sont limités à 8 Mio ; le navigateur devra conserver localement l'identifiant du transfert et les ETags pour pouvoir reprendre après une interruption.
- L'API ne doit pas être utilisée par le site avant que le Worker, le bucket, le secret et le test de transfert soient configurés.
- Le CORS est ouvert pour permettre le prototype web ; le secret reste obligatoire. Avant une ouverture publique, restreindre l'origine au domaine réel du studio et ajouter une authentification utilisateur et une protection contre les abus.
- Le Worker ne fournit pas encore l'analyse PDF, l'OCR, le storyboard, l'animation ou l'export MP4.

## Attention au budget

Cloudflare indique un quota R2 gratuit de 10 Go-mois pour le stockage Standard. Les opérations au-delà des quotas peuvent être facturées. Vérifier le tableau de bord de facturation avant utilisation et ne pas activer de dépassement payant. Les conditions d'inscription et de paiement peuvent varier selon le pays et le compte.
