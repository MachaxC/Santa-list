# 🍓 Installer l’appli sur un Raspberry Pi

Ce guide met l’appli en ligne sur ton Raspberry Pi, accessible à toute la famille en `https://`, même hors de chez toi.

À la fin, tu auras :
- l’appli qui tourne en permanence et redémarre toute seule (même après une coupure de courant) ;
- une adresse du type `https://noel-marie.duckdns.org` ;
- une sauvegarde automatique de la base chaque nuit.

Compte environ une heure. Les commandes `sur le Pi` se tapent dans un terminal du Raspberry Pi (directement, ou en SSH depuis Windows). Les commandes `sur Windows` se tapent dans PowerShell.

---

## 0. Ce qu’il te faut
- Un **Raspberry Pi 3, 4, 5 ou Zero 2 W** avec **Raspberry Pi OS 64 bits** (Lite suffit), branché sur ta box (câble Ethernet conseillé).
- L’accès à l’interface de ta **box internet** (Freebox, Livebox, Bbox…), pour ouvrir deux ports.
- 10 minutes pour créer un compte gratuit sur **https://www.duckdns.org** (connexion avec Google ou GitHub).

Si ton Pi n’est pas encore installé : avec **Raspberry Pi Imager** (sur Windows), choisis « Raspberry Pi OS (64-bit) » et, dans les réglages (⚙️), **active SSH**, choisis un nom d’utilisateur et un mot de passe et, si besoin, le Wi-Fi.

## 1. Se connecter au Pi depuis Windows
Sur Windows (PowerShell) :

    ssh ton_utilisateur@raspberrypi.local

Si `raspberrypi.local` ne marche pas, trouve l’adresse IP du Pi dans l’interface de ta box (liste des appareils), puis `ssh ton_utilisateur@192.168.1.50`.

Vérifie que le système est bien en 64 bits (sur le Pi) :

    uname -m        # doit afficher aarch64

## 2. Installer Node.js et PostgreSQL (sur le Pi)

    sudo apt update && sudo apt upgrade -y
    curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
    sudo apt install -y nodejs postgresql
    node -v         # doit afficher v24.x (22.13 minimum)

Crée l’utilisateur et la base de l’appli (remplace `MOT_DE_PASSE` par un mot de passe de ton choix, et garde-le pour l’étape 4) :

    sudo -u postgres psql -c "CREATE USER santa PASSWORD 'MOT_DE_PASSE'" -c "CREATE DATABASE santa OWNER santa"

PostgreSQL démarre tout seul avec le Pi et n’écoute que sur le Pi lui-même : il n’est pas visible depuis internet.

## 3. Copier le projet sur le Pi
Le Pi n’a pas accès aux fichiers de ton ordinateur. Deux façons de faire :

**A. Avec Git (pratique pour les mises à jour)** : mets le projet dans un dépôt privé (GitHub, GitLab…), puis sur le Pi :

    git clone https://github.com/ton-compte/santa-list.git ~/santa-list

**B. Avec une archive** : sur Windows, dans le dossier du projet :

    tar.exe -a -c -f ..\santa-list.zip --exclude=node_modules --exclude=dist --exclude=data --exclude=.env .
    scp ..\santa-list.zip ton_utilisateur@raspberrypi.local:~

Puis sur le Pi :

    sudo apt install -y unzip
    unzip ~/santa-list.zip -d ~/santa-list

> Tu veux garder les listes déjà créées sur ton PC ? Fais une copie de ta base PostgreSQL sur Windows :
> `& "C:\Program Files\PostgreSQL\17\bin\pg_dump.exe" -U santa -d santa --data-only -f santa.sql`
> puis envoie-la sur le Pi : `scp santa.sql ton_utilisateur@raspberrypi.local:~`. Tu l’importeras à l’étape 4.

## 4. Construire et tester (sur le Pi)

    cd ~/santa-list
    cp .env.example .env
    nano .env          # mets le mot de passe choisi à l’étape 2, puis Ctrl+O, Entrée, Ctrl+X
    chmod 600 .env
    npm ci
    npm test
    npm run build
    npm start

Si tu as apporté tes listes depuis ton PC (étape 3), importe-les **après** ce premier `npm start` (qui crée les tables) :

    psql postgres://santa:MOT_DE_PASSE@localhost/santa -f ~/santa.sql

Depuis ton PC ou ton téléphone (sur le même Wi-Fi), ouvre `http://raspberrypi.local:3000` (ou l’IP du Pi). L’appli doit s’afficher. Arrête avec `Ctrl+C`.

## 5. Lancer l’appli automatiquement (sur le Pi)
On crée un service `systemd` : l’appli démarre avec le Pi et redémarre toute seule si elle plante.
Copie-colle ce bloc en entier (il remplit ton nom d’utilisateur et ton dossier tout seul) :

    sudo tee /etc/systemd/system/santa-list.service > /dev/null <<EOF
    [Unit]
    Description=Ma liste au Pere Noel
    After=network.target postgresql.service
    Requires=postgresql.service

    [Service]
    User=$(whoami)
    WorkingDirectory=$HOME/santa-list
    ExecStart=$(which node) --env-file=.env server/index.js
    Environment=PORT=3000
    Restart=always
    RestartSec=5

    [Install]
    WantedBy=multi-user.target
    EOF

    sudo systemctl daemon-reload
    sudo systemctl enable --now santa-list
    systemctl status santa-list        # doit afficher « active (running) »

Pour voir ce que fait l’appli : `journalctl -u santa-list -f` (`Ctrl+C` pour quitter).

## 6. Une adresse internet fixe (DuckDNS)
Ta box change d’adresse IP de temps en temps. DuckDNS donne un nom fixe qui suit ces changements.

1. Sur https://www.duckdns.org, connecte-toi, choisis un nom (ex. `noel-marie`) et clique **add domain**. Note ton **token** affiché en haut.
2. Sur le Pi, mets à jour l’adresse toutes les 5 minutes (remplace `NOM` et `TOKEN`) :

       mkdir -p ~/duckdns
       echo 'curl -s "https://www.duckdns.org/update?domains=NOM&token=TOKEN&ip=" -o ~/duckdns/duck.log' > ~/duckdns/duck.sh
       chmod 700 ~/duckdns/duck.sh
       (crontab -l 2>/dev/null; echo "*/5 * * * * ~/duckdns/duck.sh") | crontab -
       ~/duckdns/duck.sh && cat ~/duckdns/duck.log     # doit afficher OK

   Garde ce token pour toi : il permet de modifier ton adresse DuckDNS.

## 7. Ouvrir les ports sur ta box
Dans l’interface de ta box, cherche **Redirection de ports** (ou NAT/PAT) et ajoute deux règles vers l’IP du Pi :

| Port externe | Port interne | Protocole | Vers |
|---|---|---|---|
| 80 | 80 | TCP | IP du Pi |
| 443 | 443 | TCP | IP du Pi |

Pense aussi à donner au Pi une **IP fixe** (« bail DHCP statique » dans la box) pour que la règle reste valable.

On n’ouvre **pas** le port 3000 : c’est Caddy (étape suivante) qui reçoit les visites et les transmet à l’appli.

## 8. Le HTTPS avec Caddy (sur le Pi)
Caddy obtient et renouvelle tout seul un certificat HTTPS gratuit. Le `https://` est nécessaire pour installer l’appli sur l’écran d’accueil et pour le bouton « Partager ».

    sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
    sudo apt update && sudo apt install -y caddy

Puis configure-le (remplace `noel-marie` par ton nom DuckDNS) :

    echo 'noel-marie.duckdns.org {
        encode gzip
        reverse_proxy localhost:3000
    }' | sudo tee /etc/caddy/Caddyfile
    sudo systemctl reload caddy

Attends une minute, puis ouvre `https://noel-marie.duckdns.org` sur ton téléphone **en 4G** (pas en Wi-Fi) pour vérifier que ça marche depuis l’extérieur. 🎉

En cas de souci : `journalctl -u caddy -n 50`. La plupart du temps, c’est un port mal redirigé dans la box.

## 9. Sauvegarde automatique (sur le Pi)
Toutes les données sont dans la base PostgreSQL `santa`. On en fait une copie chaque nuit à 3 h, et on garde les 14 dernières :

    mkdir -p ~/santa-backups
    (crontab -l 2>/dev/null; echo '0 3 * * * sudo -u postgres pg_dump -Fc santa > $HOME/santa-backups/santa-$(date +\%F).dump && ls -1t ~/santa-backups/*.dump | tail -n +15 | xargs -r rm') | crontab -

Pour récupérer une sauvegarde sur Windows : `scp ton_utilisateur@raspberrypi.local:~/santa-backups/santa-2026-12-24.dump .`

Pour restaurer (⚠️ remplace tout le contenu actuel) :

    sudo systemctl stop santa-list
    sudo -u postgres pg_restore --clean --if-exists -d santa < ~/santa-backups/santa-2026-12-24.dump
    sudo systemctl start santa-list

## 10. Mettre à jour l’appli
Après avoir modifié le code sur ton PC, récupère la nouvelle version sur le Pi (`git pull`, ou une nouvelle archive comme à l’étape 3, **sans** écraser le fichier `.env`), puis :

    cd ~/santa-list
    npm ci
    npm run build
    sudo systemctl restart santa-list

Les téléphones qui ont installé l’appli prennent la nouvelle version à leur prochaine ouverture.

## Aide-mémoire

| Je veux… | Commande (sur le Pi) |
|---|---|
| savoir si l’appli tourne | `systemctl status santa-list` |
| voir ses messages | `journalctl -u santa-list -f` |
| la redémarrer | `sudo systemctl restart santa-list` |
| tout effacer (⚠️ définitif) | `cd ~/santa-list && npm run reset` |
| voir la taille de la base | `sudo -u postgres psql -c "SELECT pg_size_pretty(pg_database_size('santa'))"` |
| ouvrir la base à la main | `sudo -u postgres psql santa` |

## Et si je ne veux pas ouvrir de ports sur ma box ?
Une alternative est **Cloudflare Tunnel** : le Pi se connecte lui-même à Cloudflare, sans redirection de ports, avec le HTTPS inclus. Il faut en revanche un nom de domaine géré par Cloudflare (environ 10 € par an). Dans ce cas, saute les étapes 6, 7 et 8 et suis le guide « Create a remotely-managed tunnel » de Cloudflare, en pointant le tunnel vers `http://localhost:3000`.
