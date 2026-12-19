# Environnement MangaToAnime AI (Windows 10, 4 Go RAM)

Ce projet est conçu pour être développé depuis un navigateur et exécuté dans le cloud. Le PC local sert principalement à ouvrir le studio, modifier les fichiers légers et gérer GitHub. Il ne doit pas effectuer de rendu 3D ni de génération vidéo IA.

## Option recommandée : GitHub Codespaces

1. Ouvrir le dépôt : https://github.com/teegawinde1-cyber/azzzzzzzzzz
2. Cliquer sur **Code**, puis **Codespaces**.
3. Choisir **Create codespace on main**.
4. Si GitHub propose le choix de machine, commencer avec la plus petite machine disponible (2 cœurs suffisent pour ce prototype).
5. Attendre l'installation de l'environnement. Le navigateur ouvrira Visual Studio Code dans le cloud.
6. Dans le terminal intégré, lancer le serveur de prévisualisation :

   ```bash
   python3 -m http.server 8000
   ```

7. Ouvrir le port 8000 lorsqu'il est proposé pour voir le studio.

Le fichier `.devcontainer/devcontainer.json` prépare automatiquement un environnement Node.js 22 dans le cloud. Le prototype actuel reste un site HTML/CSS/JavaScript statique : aucune installation de dépendances n'est nécessaire.

## Utilisation gratuite et précautions

- Les comptes GitHub personnels Free incluent actuellement un quota mensuel de Codespaces (calcul et stockage). Le calcul est comptabilisé en heures-cœur : une machine à 2 cœurs consomme 2 heures-cœur par heure d'utilisation.
- Arrêter le Codespace quand vous avez terminé : menu Codespaces > Stop.
- Vérifier le quota et les paramètres de facturation dans GitHub. Ne pas activer de dépenses supplémentaires ni ajouter de moyen de paiement pour ce projet à 0 $.
- Le quota gratuit n'est pas illimité et peut être épuisé. Si c'est le cas, revenir à l'édition directe sur GitHub jusqu'au renouvellement.

## Option locale facultative

Si le PC est 64 bits et reste réactif, Visual Studio Code peut être installé avec l'installateur **User Setup**. Il demande peu de ressources comparé à un IDE complet, mais avec 4 Go de RAM, fermer les autres applications avant de l'ouvrir. Ne pas installer Blender, Unreal Engine, Unity ou de gros modèles IA en local.

Téléchargement officiel : https://code.visualstudio.com/

## Organisation de travail

- Modifier et sauvegarder les fichiers dans le dépôt GitHub.
- Garder les images sources de test petites et en nombre limité.
- Tester d'abord une seule page et une courte séquence.
- Ne jamais stocker de clés API, mots de passe ou jetons dans le dépôt.
- Les fichiers importés dans le prototype actuel restent dans le navigateur ; ils ne sont pas envoyés vers un serveur.

## État actuel du prototype

Le studio permet de sélectionner des PDF et images et d'afficher une bibliothèque temporaire dans le navigateur. L'analyse IA des cases, la génération d'animation, les voix et l'export MP4 ne sont pas encore implémentés.
