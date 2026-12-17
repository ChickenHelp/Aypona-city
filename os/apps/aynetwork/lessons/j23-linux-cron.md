# ⏰ J23 — Linux : cron, logrotate, bash

> **Semaine 4 · Jour 23 · 2h** · Track : Linux

## 🎯 Objectifs

- Planifier des tâches récurrentes avec cron
- Comprendre les anacron et timers systemd (alternatives)
- Configurer logrotate pour les logs personnalisés
- Écrire un script bash robuste pour l'automatisation sysadmin

---

## 📖 Théorie

### cron : le planificateur historique

**cron** lit les **crontabs** (tables) et exécute des commandes à intervalles définis.

Localisations :
- `/etc/crontab` : crontab système (avec colonne USER)
- `/etc/cron.d/` : fichiers crontab additionnels
- `/etc/cron.daily/`, `weekly/`, `monthly/` : scripts exécutés automatiquement
- `crontab -e` (par utilisateur) : crontab personnel

### Syntaxe crontab

5 champs temporels + commande :
```
* * * * * <commande>
│ │ │ │ │
│ │ │ │ └── jour de la semaine (0-6, 0=dimanche)
│ │ │ └──── mois (1-12)
│ │ └────── jour du mois (1-31)
│ └──────── heure (0-23)
└────────── minute (0-59)
```

Exemples :
```
30 2 * * *           /usr/local/bin/backup.sh        # Tous les jours à 2h30
0 */6 * * *          /usr/local/bin/sync.sh          # Toutes les 6h
*/15 * * * *         /usr/local/bin/check.sh         # Toutes les 15 min
0 9 * * 1            /usr/local/bin/weekly.sh        # Tous les lundis à 9h
0 0 1 * *            /usr/local/bin/monthly.sh       # 1er du mois minuit
@reboot              /usr/local/bin/onboot.sh        # Au démarrage
```

Variables au début du crontab :
```
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
MAILTO=jed@example.com         # Envoie les sorties par mail (si MTA configuré)
```

### Gestion des crontabs

```bash
# Voir ma crontab
crontab -l

# Éditer
crontab -e

# Supprimer
crontab -r          # ATTENTION : sans confirmation par défaut

# Crontab d'un autre user (root)
sudo crontab -u jed -l

# Lister les répertoires cron.* qui tournent automatiquement
ls /etc/cron.daily/
```

### anacron : pour les machines pas toujours allumées

`cron` rate les tâches si la machine est éteinte au moment voulu (ex: laptop la nuit).

**anacron** check au démarrage si une tâche périodique a été ratée et la rattrape. Précision plus grossière (jour).

```
# /etc/anacrontab
1     5     cron.daily      run-parts --report /etc/cron.daily
7     10    cron.weekly     run-parts --report /etc/cron.weekly
@monthly 15 cron.monthly    run-parts --report /etc/cron.monthly
```

→ "Période en jours" + "delay en min après boot" + identifiant + commande

### systemd timers : l'alternative moderne

systemd remplace progressivement cron sur les distros modernes.

Crée un **service** + un **timer** :

`/etc/systemd/system/monbackup.service` :
```
[Unit]
Description=Backup script
[Service]
Type=oneshot
ExecStart=/usr/local/bin/backup.sh
```

`/etc/systemd/system/monbackup.timer` :
```
[Unit]
Description=Run backup daily at 2:30

[Timer]
OnCalendar=*-*-* 02:30:00
Persistent=true       # Rattrape les exécutions ratées (comme anacron)

[Install]
WantedBy=timers.target
```

Activer :
```bash
sudo systemctl enable --now monbackup.timer
systemctl list-timers
```

Avantages : intégration avec journald, dépendances, ressources (cgroups).

### logrotate : la rotation des logs

Les logs grossissent indéfiniment. **logrotate** :
- Renomme/compresse les fichiers de logs anciens
- Garde un historique (ex: 7 jours, 4 semaines)
- Crée un nouveau fichier vide pour la suite

Configuration globale : `/etc/logrotate.conf`
Configurations par appli : `/etc/logrotate.d/`

Exemple `/etc/logrotate.d/mon-app` :
```
/var/log/mon-app/*.log {
    daily
    rotate 14
    compress
    delaycompress
    missingok
    notifempty
    create 0640 mon-app mon-app
    sharedscripts
    postrotate
        /usr/bin/systemctl reload mon-app > /dev/null 2>/dev/null || true
    endscript
}
```

Options :
- `daily` / `weekly` / `monthly` : fréquence
- `rotate N` : garde N fichiers archivés
- `compress` / `delaycompress` : gzip les anciens
- `missingok` : pas d'erreur si fichier absent
- `notifempty` : pas de rotation si vide
- `create` : crée le nouveau fichier avec perms/owner/group
- `postrotate` / `endscript` : script à exécuter après (souvent reload du service)

Tester sans appliquer :
```bash
sudo logrotate -d /etc/logrotate.d/mon-app          # Dry-run
sudo logrotate -f /etc/logrotate.d/mon-app          # Force la rotation
```

### Bash : les bases pour scripter

#### Structure d'un script

```bash
#!/bin/bash
set -euo pipefail        # Mode strict (essentiel)

# -e : exit si une commande échoue
# -u : erreur si variable non définie
# -o pipefail : exit si une commande dans un pipe échoue
```

#### Variables et conditions

```bash
NAME="World"
GREETING="Hello, $NAME"

if [ -f /tmp/test.txt ]; then
    echo "Le fichier existe"
elif [ -d /tmp ]; then
    echo "Le dossier existe"
else
    echo "Rien"
fi
```

#### Tests usuels

| Test | Signification |
|------|---------------|
| `-f file` | Fichier existe et est un fichier |
| `-d dir` | Dossier existe |
| `-e path` | Existe (fichier ou dossier) |
| `-r file` | Lisible |
| `-w file` | Écrivable |
| `-x file` | Exécutable |
| `-z str` | Chaîne vide |
| `-n str` | Chaîne non vide |
| `n -eq m` | Égalité numérique |
| `s1 = s2` | Égalité chaîne |

#### Boucles

```bash
for file in /var/log/*.log; do
    echo "Processing $file"
done

for i in {1..5}; do
    echo "Iteration $i"
done

while read line; do
    echo "Line: $line"
done < /etc/hosts
```

#### Fonctions

```bash
log() {
    local level=$1
    local message=$2
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] [$level] $message"
}

log "INFO" "Script started"
log "ERROR" "Something failed"
```

#### Arguments

```bash
#!/bin/bash
# $0 = nom du script
# $1, $2, ... = arguments positionnels
# $# = nombre d'arguments
# $@ = tous les arguments
# $? = code de retour de la dernière commande

if [ $# -lt 1 ]; then
    echo "Usage: $0 <argument>"
    exit 1
fi
```

---

## 🧪 Lab — cron + logrotate + script bash

### Étape 1 — Premier cron utilisateur (15 min)

```bash
crontab -e
```

(Si premier lancement, choisis un éditeur, je recommande `nano`.)

Ajoute :
```
# Test cron toutes les minutes (pour vérifier que ça marche)
* * * * * /bin/date >> /tmp/cron-test.log 2>&1
```

Attends 2-3 minutes :
```bash
cat /tmp/cron-test.log
```

- [ ] Tu vois les dates ajoutées ✅

Supprime ensuite (sinon ton /tmp se remplit) :
```bash
crontab -e
# Commente ou supprime la ligne
```

### Étape 2 — Cron utile : backup quotidien (30 min)

Crée un script `/usr/local/bin/backup-home.sh` :

```bash
#!/bin/bash
set -euo pipefail

# ============================
# Backup quotidien des /home
# ============================

BACKUP_DIR="/var/backups/home"
RETENTION_DAYS=7
DATE=$(date '+%Y-%m-%d')
LOG_FILE="/var/log/backup-home.log"

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" | tee -a "$LOG_FILE"
}

log "=== Backup start ==="

# Crée le dossier de backup si absent
mkdir -p "$BACKUP_DIR"

# Compresse /home dans un fichier daté
BACKUP_FILE="$BACKUP_DIR/home-$DATE.tar.gz"
if tar -czf "$BACKUP_FILE" -C / home 2>/dev/null; then
    log "Backup OK: $BACKUP_FILE ($(du -h "$BACKUP_FILE" | cut -f1))"
else
    log "ERROR: Backup failed"
    exit 1
fi

# Nettoie les vieux backups (> RETENTION_DAYS)
find "$BACKUP_DIR" -name "home-*.tar.gz" -mtime +$RETENTION_DAYS -delete
log "Cleaned backups older than $RETENTION_DAYS days"

log "=== Backup done ==="
```

Rends exécutable et teste :
```bash
sudo chmod +x /usr/local/bin/backup-home.sh
sudo /usr/local/bin/backup-home.sh
ls /var/backups/home/
cat /var/log/backup-home.log
```

Ajoute au cron root :
```bash
sudo crontab -e
```

Ajoute :
```
# Backup /home tous les jours à 2h30
30 2 * * * /usr/local/bin/backup-home.sh
```

### Étape 3 — Configurer logrotate pour ton backup.log (15 min)

Crée `/etc/logrotate.d/backup-home` :

```
/var/log/backup-home.log {
    weekly
    rotate 8
    compress
    delaycompress
    missingok
    notifempty
    create 0640 root root
}
```

Teste :
```bash
sudo logrotate -d /etc/logrotate.d/backup-home
# -d = dry-run, montre ce qu'il ferait

sudo logrotate -f /etc/logrotate.d/backup-home
# -f = force, exécute maintenant
ls /var/log/backup-home*
# Tu vois backup-home.log + backup-home.log.1 (le précédent)
```

### Étape 4 — Convertir en systemd timer (bonus 30 min)

Au lieu de cron, utilise systemd timer.

`/etc/systemd/system/backup-home.service` :
```
[Unit]
Description=Backup /home daily

[Service]
Type=oneshot
ExecStart=/usr/local/bin/backup-home.sh
```

`/etc/systemd/system/backup-home.timer` :
```
[Unit]
Description=Run backup-home daily at 2:30

[Timer]
OnCalendar=*-*-* 02:30:00
Persistent=true

[Install]
WantedBy=timers.target
```

Active :
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now backup-home.timer

# Lister tous les timers
systemctl list-timers

# Voir le prochain trigger pour ton timer
systemctl list-timers backup-home.timer
```

Désactive le cron en parallèle :
```bash
sudo crontab -e
# Commente la ligne backup-home.sh
```

### Étape 5 — Script bash plus avancé : healthcheck (30 min)

Crée `/usr/local/bin/healthcheck.sh` :

```bash
#!/bin/bash
set -euo pipefail

# ============================
# Health Check Serveur
# ============================

LOG_FILE="/var/log/healthcheck.log"
ALERT_EMAIL="jed@aypona.lab"     # Si MTA configuré
DISK_THRESHOLD=80                # % d'utilisation max
MEM_THRESHOLD=85
LOAD_THRESHOLD=4.0

# Couleurs (pour le terminal)
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log() {
    local level=$1
    shift
    echo -e "[$(date '+%Y-%m-%d %H:%M:%S')] [$level] $*" | tee -a "$LOG_FILE"
}

# Check disk usage
check_disk() {
    log "INFO" "Checking disk usage..."
    df -h | awk 'NR>1 {gsub("%","",$5); if ($5+0 > '$DISK_THRESHOLD') print $6, $5"%"}' | while read mount usage; do
        log "WARN" "Disk usage HIGH on $mount: $usage"
    done
}

# Check memory
check_memory() {
    log "INFO" "Checking memory..."
    USED_PCT=$(free | awk '/Mem:/ {printf "%.0f", $3/$2*100}')
    if [ "$USED_PCT" -gt "$MEM_THRESHOLD" ]; then
        log "WARN" "Memory usage HIGH: ${USED_PCT}%"
    else
        log "INFO" "Memory OK: ${USED_PCT}%"
    fi
}

# Check load average
check_load() {
    log "INFO" "Checking load average..."
    LOAD=$(uptime | awk -F'load average:' '{print $2}' | awk -F',' '{print $1}' | tr -d ' ')
    log "INFO" "Load: $LOAD"
    if awk "BEGIN {exit !($LOAD > $LOAD_THRESHOLD)}"; then
        log "WARN" "Load HIGH: $LOAD"
    fi
}

# Check critical services
check_services() {
    log "INFO" "Checking critical services..."
    SERVICES=("ssh" "nftables")
    for svc in "${SERVICES[@]}"; do
        if systemctl is-active --quiet "$svc"; then
            log "INFO" "Service $svc: OK"
        else
            log "ERROR" "Service $svc: DOWN"
        fi
    done
}

# Run all checks
main() {
    log "INFO" "=== Healthcheck started ==="
    check_disk
    check_memory
    check_load
    check_services
    log "INFO" "=== Healthcheck done ==="
}

main "$@"
```

Rends exécutable et teste :
```bash
sudo chmod +x /usr/local/bin/healthcheck.sh
sudo /usr/local/bin/healthcheck.sh
cat /var/log/healthcheck.log
```

Cron toutes les 15 min :
```bash
sudo crontab -e
```

Ajoute :
```
*/15 * * * * /usr/local/bin/healthcheck.sh
```

### Étape 6 — Vérifier le suivi (10 min)

```bash
# Logs du cron lui-même
sudo journalctl -u cron --since "1 hour ago"

# Tes logs applicatifs
sudo tail -f /var/log/healthcheck.log
```

---

## 🏋️ Exercices de validation

1. **Quelle est la signification de `*/15 * * * *` ?**
2. **Différence entre cron et anacron ?**
3. **Que fait `Persistent=true` dans un timer systemd ?**
4. **Pourquoi `delaycompress` dans logrotate ?**
5. **Que fait `set -euo pipefail` en bash ?**
6. **Comment tester un logrotate sans appliquer ?**

<details>
<summary>📋 Solutions</summary>

1. Toutes les 15 minutes (à 0, 15, 30, 45 de chaque heure)
2. cron exécute à des moments précis (rate si machine éteinte). anacron rattrape les exécutions périodiques manquées au démarrage suivant.
3. Si le système était éteint au moment où le timer devait s'exécuter, il est exécuté dès le démarrage suivant (équivalent anacron)
4. Compresse seulement le 2ème plus ancien fichier, pas le plus récent qui pourrait encore être en écriture par l'application
5. -e : exit on error / -u : erreur sur variable non définie / -o pipefail : exit si une commande dans un pipe échoue. **Triade essentielle** pour des scripts robustes.
6. `logrotate -d /etc/logrotate.d/<config>` (dry-run, montre ce qu'il ferait sans le faire)

</details>

---

## ⚠️ Pièges courants

- **PATH dans cron** : par défaut, le PATH dans cron est minimal (`/usr/bin:/bin`). Tes commandes peuvent être introuvables. Soit définis PATH dans la crontab, soit utilise les chemins absolus.
- **`crontab -r` sans confirmation** : EFFACE TOUTE TA CRONTAB. Si tu fais ça par erreur, c'est foutu (sauf si tu as un backup).
- **Heures et timezone** : cron utilise la TZ système. Si tu changes la TZ après config, vérifie.
- **Logs cron silencieux** : par défaut, la sortie est envoyée par mail (si MTA configuré) puis perdue. Toujours rediriger : `>> /var/log/mon-script.log 2>&1`
- **Script qui ne marche qu'à la main** : variables d'environnement absentes dans cron (HOME, USER, PATH). Définis-les explicitement dans le script.
- **logrotate sans `notifempty`** : tu peux faire tourner des logs vides → multiplie les `mon-app.log.1.gz` vides.
- **Bash sans `set -e`** : un échec silencieux passe inaperçu, le script continue avec des données corrompues. **Toujours** `set -euo pipefail`.

---

## 📚 Ressources

- **Lecture FR** : it-connect.fr → "cron Linux"
- **systemd timers** : https://www.freedesktop.org/software/systemd/man/systemd.timer.html
- **Bash strict mode** : http://redsymbol.net/articles/unofficial-bash-strict-mode/
- **Crontab.guru** : https://crontab.guru/ (parser visuel pour valider tes expressions)

---

## ✅ Checklist finale

- [ ] Premier cron test fonctionnel
- [ ] Script `backup-home.sh` créé et planifié
- [ ] logrotate configuré pour les logs du backup
- [ ] Conversion en systemd timer testée
- [ ] Script `healthcheck.sh` opérationnel
- [ ] Logs visibles dans journalctl et /var/log/
- [ ] `set -euo pipefail` utilisé dans tous tes scripts
- [ ] 6 exercices de validation réussis
- [ ] Score auto-éval /10
