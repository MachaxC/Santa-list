# 🎅 Ma liste au Père Noël

Une liste de souhaits de Noël à partager avec ta famille, en temps réel.
- **Toi :** tu ajoutes des souhaits (nom, lien vers une boutique, photo, détails) à tout moment, et tu partages le lien.
- **Les invités :** ils ouvrent le lien, choisissent un cadeau avec « Je l’offre », et il est réservé pour tous les autres.
- **La surprise est préservée :** le serveur refuse de montrer les réservations à la propriétaire de la liste.

## Comment c’est fait
- **L’appli** (`src/`) : React + Vite, installable sur le téléphone (PWA).
- **Le serveur** (`server/`) : un petit programme Node.js qui sert l’appli et l’API `/api`.
- **Les données** : une base **PostgreSQL**. Les tables sont créées automatiquement au premier démarrage.
  L’adresse de la base se règle dans le fichier `.env` (variable `DATABASE_URL`).

Pour mettre l’appli en ligne sur ton propre serveur (Raspberry Pi), voir **[SERVER.md](SERVER.md)**.

## Lancer l’appli sur Windows

### 1. Prérequis (une seule fois)
- **Node.js 22.13 ou plus** (idéalement la version LTS). Ouvre **PowerShell** et tape :

      winget install OpenJS.NodeJS.LTS

  Ou télécharge l’installeur « LTS » sur https://nodejs.org. **Ferme puis rouvre PowerShell**, puis vérifie avec `node -v`.

- **Les dépendances du projet**. Dans PowerShell, va dans le dossier du projet puis installe :

      cd C:\chemin\vers\santa-list
      npm install

  Astuce : dans l’Explorateur de fichiers, ouvre le dossier `santa-list`, tape `powershell` dans la barre d’adresse puis Entrée. PowerShell s’ouvre directement dans ce dossier.

- **PostgreSQL**. Dans PowerShell :
  Remplace `MOT_DE_PASSE` par un mot de passe de ton choix

      winget install PostgreSQL.PostgreSQL.17 --override "--mode unattended --unattendedmodeui minimal --superpassword MOT_DE_PASSE"
  L’installeur demande un mot de passe pour l’utilisateur `postgres` : note-le. Ensuite, crée l’utilisateur et la base de l’appli (remplace `MOT_DE_PASSE` par un mot de passe de ton choix) :

      & "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -c "CREATE USER santa PASSWORD 'MOT_DE_PASSE'" -c "CREATE DATABASE santa OWNER santa"

  Enfin, copie `.env.example` en `.env` et mets-y le même mot de passe :

      copy .env.example .env
      notepad .env

  > Tu as Docker ? Une seule commande suffit à la place :
  > `docker run -d --name santa-pg --restart unless-stopped -e POSTGRES_USER=santa -e POSTGRES_PASSWORD=MOT_DE_PASSE -e POSTGRES_DB=santa -p 5432:5432 postgres:17`

> Si PowerShell affiche « l’exécution de scripts est désactivée sur ce système » en lançant `npm`, tape une seule fois :
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, puis réessaie.

### 2. Démarrer

    npm run dev

Une seule commande lance le serveur (lignes `[serveur]`) et l’appli (lignes `[appli]`).
Ouvre ensuite **http://localhost:5173** dans ton navigateur.

L’appli se recharge toute seule quand tu modifies le code, et le serveur redémarre tout seul quand tu modifies `server/`. Pour arrêter : `Ctrl+C`.

Les données sont gardées dans PostgreSQL : elles restent quand tu arrêtes et relances.
Si le serveur affiche « Impossible de se connecter à PostgreSQL », vérifie que PostgreSQL tourne et que `DATABASE_URL` est correct dans `.env`.

> Tu avais déjà des listes avec l’ancienne version (fichier `data/santa.db`) ? Copie-les dans PostgreSQL une fois pour toutes avec `npm run import-sqlite`. Tu peux le relancer sans risque : ce qui est déjà importé n’est pas dupliqué.

### 3. Tester sur ton téléphone (même Wi-Fi)
1. Dans PowerShell, tape `ipconfig` et note l’« Adresse IPv4 » de ta carte Wi-Fi (par exemple `192.168.1.42`).
2. Sur le téléphone, ouvre `http://192.168.1.42:5173`.
3. La première fois, Windows demande d’autoriser Node.js dans le pare-feu : coche **Réseaux privés** puis **Autoriser**.

En `http://` simple, le bouton « Partager » et l’installation sur l’écran d’accueil peuvent ne pas marcher : il faut le `https://` du vrai serveur (voir [SERVER.md](SERVER.md)).

### 4. Jouer plusieurs personnes à la fois
Chaque navigateur compte comme une personne différente. Pour simuler Marie, Lulu et Julie sur le même ordinateur :
- une fenêtre normale = Marie ;
- une **fenêtre InPrivate / de navigation privée** = Lulu ;
- **un autre navigateur** (Edge, Firefox, Chrome…) = Julie.

Crée une famille avec l’une, copie le lien « Inviter dans la famille » et ouvre-le dans les autres fenêtres.

### 5. Repartir de zéro

    npm run reset

Cela efface toutes les listes, familles, réservations et souhaits (ça marche même si `npm run dev` tourne). Recharge ensuite la page d’accueil : elle oublie toute seule ce qui n’existe plus.

Pour qu’un navigateur oublie aussi *qui tu es* (et devienne une nouvelle personne), efface les données du site. Dans Edge ou Chrome : F12 → **Application** → **Stockage** → **Effacer les données du site**, puis recharge la page. Fermer une fenêtre privée suffit aussi.

### 6. Tests
Ils vérifient notamment que la propriétaire ne peut jamais voir les réservations, qu’un cadeau ne peut être réservé qu’une fois, que seuls les propriétaires peuvent supprimer une liste ou une famille, etc. Ils utilisent un PostgreSQL temporaire en mémoire (PGlite) : pas besoin que PostgreSQL tourne, et tes données ne sont pas touchées.

    npm test

### 7. Tester la version finale (optionnel)
C’est exactement ce qui tournera sur le serveur :

    npm run build      # crée le site optimisé dans dist\
    npm start          # le sert, avec l’API, sur http://localhost:3000

### Ports utilisés
| Service | Port |
|---|---|
| Appli en développement (`npm run dev`) | 5173 |
| Serveur + API (`npm run dev` et `npm start`) | 3000 |
| PostgreSQL | 5432 |

Si un port est occupé, `npm run dev` tourne sans doute déjà dans une autre fenêtre : ferme-la.
Pour changer le port du serveur : `$env:PORT=4000; npm start` (PowerShell). En mode `dev`, l’appli s’attend à trouver le serveur sur le port 3000.

## Bon à savoir
- **Qui est qui :** chaque navigateur ou téléphone reçoit un identifiant secret aléatoire, gardé dans le navigateur. Modifie ta liste depuis le téléphone où tu l’as créée. Effacer les données de ce navigateur fait perdre le droit de modification.
- **Supprimer une liste :** bouton « 🗑️ Supprimer ma liste » en bas de ta liste. Les souhaits et les réservations sont effacés, et la liste disparaît de toutes les familles.
- **Supprimer une famille :** bouton « 🗑️ Supprimer la famille » en bas de la page de la famille. Seule la personne qui l’a créée le voit. Le lien de la famille ne marche plus, mais les listes de chacun restent, avec leur propre lien.
- **Photos :** elles sont compressées dans le navigateur (JPEG d’environ 800 px) puis enregistrées dans la base.
- **Temps réel :** quand quelqu’un réserve un cadeau ou ajoute un souhait, les autres écrans se mettent à jour tout seuls.
