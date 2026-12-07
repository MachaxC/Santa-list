# 🎅 Ma liste au Père Noël

Une liste de souhaits de Noël à partager avec ta famille, en temps réel.
- **Toi :** tu ajoutes des souhaits (nom, lien vers une boutique, photo, détails) à tout moment, et tu partages le lien.
- **Les invités :** ils ouvrent le lien, choisissent un cadeau avec « Je l’offre », et il est réservé pour tous les autres.
- **La surprise est préservée :** les règles de sécurité Firestore empêchent la propriétaire de la liste de lire les réservations.

## Configuration Firebase (gratuite, une seule fois)
1. Va sur https://console.firebase.google.com puis clique sur **Ajouter un projet** (Analytics n’est pas nécessaire).
2. **Créer → Firestore Database → Créer une base de données** (mode production, emplacement EU).
3. **Créer → Authentication → Commencer → Mode de connexion → Anonyme → Activer**.
4. **Paramètres du projet → Vos applications → Web (</>)** : enregistre l’application, puis copie les valeurs de configuration dans un nouveau fichier `.env` (voir `.env.example`).
5. Lance `npx firebase login`, puis `npx firebase use --add` et choisis ton projet.
6. Lance `npm run deploy`. La commande affiche ton adresse (`https://<projet>.web.app`).

Sur ton téléphone, ouvre l’adresse puis choisis **Ajouter à l’écran d’accueil** (menu ⋮ de Chrome, ou bouton Partager dans Safari).

## Lancer l’appli en local pour tester

Pas besoin de compte Firebase : l’appli tourne sur ton ordinateur avec une **fausse base de données locale** (l’émulateur Firebase). Les données sont effacées quand tu l’arrêtes.

### 1. Prérequis (une seule fois)
- **Node.js 20 ou plus** : vérifie avec `node -v`.
- **Java 21**, nécessaire à l’émulateur. Dans un terminal WSL normal (pas via Claude, car `sudo` demande ton mot de passe) :

      sudo apt install -y openjdk-21-jre-headless

- **Les dépendances du projet**, depuis le dossier `santa-list` :

      npm install

### 2. Démarrer (deux terminaux)

    # Terminal 1 : la base de données locale (Firestore + connexion anonyme)
    npm run emulators
    # attends « All emulators ready! »

    # Terminal 2 : l’appli
    npm run dev:emu

Ouvre ensuite **http://localhost:5173** dans ton navigateur.

L’appli se recharge toute seule quand tu modifies le code. Pour arrêter, fais `Ctrl+C` dans chaque terminal.

### 3. Jouer plusieurs personnes à la fois
Chaque navigateur compte comme une personne différente. Pour simuler Marie, Lulu et Julie sur le même ordinateur :
- une fenêtre normale = Marie ;
- une **fenêtre de navigation privée** = Lulu ;
- **un autre navigateur** (Edge, Firefox…) = Julie.

Crée une famille avec l’une, copie le lien « Inviter dans la famille » et ouvre-le dans les autres fenêtres.

### 4. Repartir de zéro
Avec l’émulateur lancé :

    npm run reset

Cela efface toutes les listes, familles, réservations et personnes. Dans chaque navigateur, efface aussi les données du site pour qu’il oublie qui tu es. Dans Chrome : F12 → **Application** → **Stockage** → **Effacer les données du site**, puis recharge la page. Fermer une fenêtre privée suffit aussi.

### 5. Tests de sécurité
Ils vérifient notamment que la propriétaire ne peut jamais voir les réservations, qu’un cadeau ne peut être réservé qu’une fois, et que le blocage vaut dans toutes les familles.

    npm run test:rules            # si l’émulateur n’est PAS lancé (il le démarre tout seul)
    npm run test:rules:running    # si l’émulateur tourne déjà dans un autre terminal

⚠️ Les tests effacent les données de l’émulateur.

### 6. Tester la version finale (optionnel)

    npm run build      # crée le site optimisé dans dist/
    npm run preview    # le sert sur http://localhost:4173

Sans fichier `.env`, cette version essaie de se connecter au vrai Firebase. Elle ne sert donc qu’une fois Firebase configuré (voir plus haut).

### Ports utilisés
| Service | Port |
|---|---|
| Appli (dev) | 5173 |
| Firestore (émulateur) | 8181 (8080 est déjà pris sur cette machine) |
| Connexion anonyme (émulateur) | 9099 |

Si un port est occupé (« port taken »), un émulateur tourne sans doute déjà dans un autre terminal : ferme-le ou réutilise-le.

## Bon à savoir
- La propriétaire est reconnue par navigateur/téléphone. Modifie ta liste depuis le téléphone où tu l’as créée. Effacer les données de ce navigateur fait perdre le droit de modification.
- Les photos sont compressées dans le navigateur (JPEG d’environ 800 px) et stockées dans Firestore, donc pas besoin de l’offre payante Storage.
