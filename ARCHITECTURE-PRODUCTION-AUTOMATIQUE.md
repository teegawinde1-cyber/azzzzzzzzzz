# Architecture de la production automatique

## Objectif

L'utilisateur doit pouvoir importer un manga (PDF ou images), lancer la production et laisser MangaToAnime AI préparer automatiquement un épisode. Il ne doit pas avoir à découper les pages, écrire les dialogues ou construire le storyboard.

## État réel au moment de cette étape

- Le studio actuel est une application HTML/CSS/JavaScript statique.
- Les fichiers et scènes sont sauvegardés dans IndexedDB sur l'appareil et dans le navigateur.
- La limite d'import actuelle est de 40 Mo par fichier.
- Aucun transfert vers un serveur, traitement PDF, OCR, analyse IA, génération vidéo, synthèse vocale ou export MP4 n'est encore opérationnel.
- Une limite plus élevée dans le navigateur ne constituerait pas à elle seule une solution fiable pour les gros fichiers.

## Architecture cible

### 1. Import et transfert résumable

- Vérifier le type, la taille, le nom et l'intégrité du fichier avant transfert.
- Créer une session d'envoi côté serveur et attribuer un identifiant de document.
- Envoyer le document en morceaux (par exemple 8 Mio), avec progression visible.
- Permettre de reprendre un transfert interrompu sans recommencer depuis zéro.
- Vérifier l'intégrité du fichier assemblé (taille et empreinte) avant de le déclarer reçu.
- Ne pas conserver le seul exemplaire du manga dans le stockage temporaire du navigateur.

### 2. Préparation PDF par lots

- Lire le PDF côté serveur, pas en chargeant toutes les pages simultanément sur le téléphone.
- Extraire le nombre de pages, les dimensions et les métadonnées utiles.
- Traiter un petit lot de pages à la fois et enregistrer l'avancement.
- Préserver l'ordre original des pages et prévoir la lecture droite-à-gauche lorsque le manga l'exige.
- Détecter les pages illisibles ou protégées et afficher une erreur compréhensible.

### 3. Compréhension automatique de l'histoire

- Détecter les cases, bulles, textes, personnages et décors.
- Extraire et ordonner les dialogues.
- Construire une fiche de référence des personnages (apparence, vêtements, traits distinctifs).
- Déduire les scènes, actions, émotions, plans et transitions.
- Générer automatiquement le storyboard ; la validation humaine reste facultative.

### 4. Production audiovisuelle

- Générer les plans animés à partir du storyboard et des références visuelles.
- Maintenir la cohérence des personnages entre les plans.
- Générer les voix françaises, les bruitages et la musique.
- Assembler les plans, le son et les transitions en un épisode MP4 de 20 à 25 minutes.

### 5. Gestion des tâches

- Utiliser une file de tâches côté serveur avec états : en attente, transfert, analyse, storyboard, animation, audio, assemblage, terminé ou échec.
- Enregistrer l'avancement après chaque lot pour permettre une reprise.
- Afficher une progression honnête dans le studio.
- Ne jamais afficher « terminé » si le fichier vidéo n'a pas réellement été produit.

## Contraintes de coût et de sécurité

- Cible budgétaire : 0 $. Utiliser uniquement des quotas gratuits et des services dont les conditions sont vérifiées.
- Les quotas gratuits peuvent changer, être limités ou ne pas inclure la génération vidéo. Une production cinéma de 20 à 25 minutes ne peut donc pas être promise gratuitement et sans limite.
- Ne pas ajouter de clé API, jeton ou mot de passe dans le dépôt GitHub ou dans le code navigateur.
- Avant d'activer un fournisseur cloud, vérifier ses quotas, les limites de taille, la durée de conservation et les éventuelles exigences de carte bancaire.
- Prévoir suppression des fichiers sources et résultats à la demande.
- L'usage personnel ne donne pas automatiquement les droits d'adapter une œuvre protégée ; privilégier les œuvres originales, du domaine public ou utilisées avec autorisation.

## Ordre de réalisation

1. Définir et tester le stockage cloud et le transfert résumable.
2. Remplacer la dépendance à IndexedDB pour les gros documents, tout en gardant une sauvegarde locale facultative.
3. Ajouter l'extraction PDF par lots et la reprise après interruption.
4. Ajouter l'analyse des pages et la bible de personnages.
5. Ajouter la génération automatique du storyboard.
6. Intégrer les services de vidéo, voix et audio selon les quotas réellement disponibles.
7. Ajouter l'assemblage MP4, le suivi des tâches et les tests de bout en bout.

## Règle de développement

Ne pas augmenter la limite d'import actuelle et ne pas afficher de bouton de génération simulé avant que le stockage et le traitement correspondants soient réellement opérationnels. Le manga de 84 Mo servira de test de validation du transfert résumable une fois cette infrastructure disponible.
