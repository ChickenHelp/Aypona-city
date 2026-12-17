# 🐧 J10 — Linux base : Debian, systemd, users

> **Semaine 2 · Jour 10 · 2h** · Track : Linux

## 🎯 Objectifs

- Installer un serveur Debian 12 en VM
- Connaître les commandes Linux essentielles d'un sysadmin
- Comprendre systemd et la gestion des services
- Maîtriser la gestion des utilisateurs et permissions

---

## 📖 Théorie

### Pourquoi Debian ?

- **Stable** : utilisé en production dans 90% des serveurs Linux
- **Léger** : tourne avec 512 Mo de RAM minimum
- **Sans surprise** : pas de surcouches commerciales (contrairement à RHEL/Ubuntu)
- **APT** : gestionnaire de paquets simple et fiable
- **Standards** : si tu connais Debian, tu connais 80% des distros Linux server

Alternatives :
- **Ubuntu Server** : dérivé de Debian, plus moderne, soutenu par Canonical
- **RHEL / Rocky / AlmaLinux** : Red Hat & dérivés, utilisé en grand compte, payant pour RHEL
- **Alpine** : ultra-léger (5 Mo), utilisé en containers Docker

### Structure d'un système Linux

| Dossier | Rôle |
|---------|------|
| `/` | Racine du système |
| `/home/` | Dossiers utilisateurs |
| `/root/` | Dossier de root |
| `/etc/` | Fichiers de configuration |
| `/var/log/` | Logs système |
| `/var/lib/` | Données applicatives |
| `/usr/bin/` | Binaires utilisateurs |
| `/usr/sbin/` | Binaires admin |
| `/opt/` | Logiciels tiers |
| `/tmp/` | Fichiers temporaires (vidés au reboot) |
| `/proc/` | Pseudo-système (états du kernel, processus) |
| `/sys/` | Pseudo-système (matériel) |
| `/dev/` | Fichiers de périphériques |

### systemd : le gestionnaire d'init et services

Sur Debian moderne, **systemd** gère tout : démarrage, services, logs, sessions.

Commandes essentielles :

```bash
# Démarrer/arrêter un service
sudo systemctl start nginx
sudo systemctl stop nginx
sudo systemctl restart nginx
sudo systemctl reload nginx     # Recharge la config sans coupure

# Activer/désactiver au boot
sudo systemctl enable nginx     # Démarre auto au boot
sudo systemctl disable nginx

# Statut
sudo systemctl status nginx
sudo systemctl is-active nginx
sudo systemctl is-enabled nginx

# Logs avec journald
sudo journalctl -u nginx              # Logs de nginx
sudo journalctl -u nginx -f           # Suivre en temps réel
sudo journalctl -u nginx --since "1 hour ago"
sudo journalctl -p err                # Uniquement les erreurs
```

### Gestion des utilisateurs

| Commande | Action |
|----------|--------|
| `sudo useradd -m -s /bin/bash jed` | Créer user `jed` avec home et shell bash |
| `sudo passwd jed` | Définir le mot de passe |
| `sudo userdel -r jed` | Supprimer user + son /home |
| `sudo usermod -aG sudo jed` | Ajouter `jed` au groupe `sudo` |
| `id jed` | Voir les groupes de `jed` |
| `groups jed` | Idem, plus court |
| `who` | Qui est connecté |
| `w` | Qui est connecté + activité |
| `su - jed` | Devenir l'user `jed` |
| `sudo -u jed <cmd>` | Exécuter une commande en tant que `jed` |

### Fichiers `/etc/passwd` et `/etc/shadow`

```bash
cat /etc/passwd | head
# root:x:0:0:root:/root:/bin/bash
# username:password_placeholder:UID:GID:GECOS:home:shell
```

Le mot de passe haché est dans `/etc/shadow` (lisible seulement par root).

### Permissions Linux : rwx et chmod

Chaque fichier a 3 niveaux de permissions :
- **User (u)** : propriétaire
- **Group (g)** : groupe propriétaire
- **Others (o)** : tout le monde

Chaque niveau a 3 droits :
- **r (read)** = 4
- **w (write)** = 2
- **x (execute)** = 1

Notation octale :
- `chmod 755 script.sh` = rwxr-xr-x (user RWX, group RX, others RX)
- `chmod 644 fichier.txt` = rw-r--r--
- `chmod 600 mdp.txt` = rw-------
- `chmod 700 dossier_perso/` = rwx------

Notation symbolique :
```bash
chmod u+x script.sh     # Ajouter x au user
chmod g-w fichier.txt   # Retirer w au group
chmod o=r fichier.txt   # Others : juste read
```

### Propriétaire et groupe

```bash
chown jed:jed fichier.txt          # User=jed, Group=jed
chown -R jed:dev /home/projet      # Récursif sur tout un dossier
chgrp dev fichier.txt              # Juste changer le groupe
```

### Commandes essentielles à mémoriser

| Commande | Usage |
|----------|-------|
| `ls -la` | Lister fichiers avec détails |
| `pwd` | Chemin courant |
| `cd /chemin` | Changer de dossier |
| `cp src dst` | Copier |
| `mv src dst` | Déplacer / renommer |
| `rm fichier` | Supprimer |
| `rm -rf dossier/` | Supprimer dossier récursif (DANGEREUX) |
| `cat fichier` | Afficher contenu |
| `less fichier` | Afficher paginé (q pour quitter) |
| `tail -f log.txt` | Suivre les nouvelles lignes |
| `head -20 fichier` | 20 premières lignes |
| `grep "pattern" fichier` | Chercher dans un fichier |
| `find /etc -name "*.conf"` | Chercher des fichiers |
| `df -h` | Espace disque |
| `du -sh dossier/` | Taille d'un dossier |
| `free -h` | RAM utilisée |
| `top` / `htop` | Processus en temps réel |
| `ps aux \| grep nginx` | Chercher un processus |
| `kill <pid>` | Tuer un processus |
| `ss -tulpn` | Ports en écoute |
| `ip a` | Interfaces réseau |
| `ip r` | Table de routage |

---

## 🧪 Lab — Installation Debian + setup

### Étape 1 — Créer la VM Debian dans VMware Fusion (15 min)

- [ ] VMware Fusion → File → New → Install from disc or image
- [ ] Sélectionne ton ISO Debian 12 (~/Documents/Lab-ISOs/)
- [ ] Settings VM : 2 vCPU, 2 Go RAM, 20 Go disque
- [ ] Network : "Share with my Mac" (NAT)
- [ ] Démarre la VM

### Étape 2 — Installation Debian (20 min)

- [ ] Language : English (ou French si préféré, mais c'est plus standard en EN pour les logs)
- [ ] Location : France
- [ ] Hostname : `srv-debian-01`
- [ ] Domain : `lab.local`
- [ ] Root password : choisis un solide (note dans Aypona Keychain)
- [ ] User : `jed` + mot de passe
- [ ] Partitionning : Guided - use entire disk → All files in one partition
- [ ] Software selection : décoche "Debian desktop environment" + coche "SSH server" + "standard system utilities"
- [ ] Install GRUB : Yes, sur /dev/sda
- [ ] Termine et reboot

### Étape 3 — Premiers pas (10 min)

Login en tant que `jed` :
```bash
# Voir l'IP
ip a

# Vérifier la connectivité
ping -c 4 8.8.8.8
```

- [ ] Note l'IP de la VM
- [ ] Depuis ton Mac, connecte-toi en SSH :
  ```bash
  ssh jed@<IP-debian>
  ```

### Étape 4 — Mettre à jour le système (5 min)

```bash
sudo apt update
sudo apt upgrade -y
```

- [ ] Si `sudo` n'est pas configuré : `su -` (devient root), puis `apt install sudo`, puis `usermod -aG sudo jed`, déconnecte-toi et reconnecte-toi.

### Étape 5 — Installer des outils utiles (5 min)

```bash
sudo apt install -y vim htop net-tools curl wget tree git
```

### Étape 6 — Gestion utilisateurs (15 min)

Crée 2 nouveaux users :
```bash
sudo useradd -m -s /bin/bash dev1
sudo passwd dev1

sudo useradd -m -s /bin/bash dev2
sudo passwd dev2

# Crée un groupe "developpeurs"
sudo groupadd developpeurs

# Ajoute dev1 et dev2 au groupe
sudo usermod -aG developpeurs dev1
sudo usermod -aG developpeurs dev2

# Vérifie
id dev1
groups dev2
```

- [ ] Crée un dossier partagé :
  ```bash
  sudo mkdir /home/projet
  sudo chown root:developpeurs /home/projet
  sudo chmod 770 /home/projet
  sudo chmod g+s /home/projet     # Sticky bit groupe (nouveaux fichiers héritent du groupe)
  ```
- [ ] Connecte-toi en tant que `dev1` (`su - dev1`), crée un fichier dans `/home/projet/test.txt`
- [ ] Connecte-toi en tant que `dev2`, vérifie que tu peux lire et écrire
- [ ] Connecte-toi en tant que `jed` → tu ne peux pas accéder (sauf via sudo)

### Étape 7 — systemd : explorer (15 min)

```bash
# Lister tous les services actifs
systemctl list-units --type=service

# Statut SSH
systemctl status ssh

# Voir les logs SSH des dernières 24h
sudo journalctl -u ssh --since "24 hours ago"

# Logs en temps réel
sudo journalctl -u ssh -f
```

- [ ] Dans un 2ème terminal, connecte-toi en SSH → tu vois la connexion apparaître dans les logs
- [ ] Quitte avec Ctrl+C

### Étape 8 — Permissions pratique (15 min)

```bash
cd ~
mkdir test_perms
cd test_perms

# Crée un fichier exécutable
echo '#!/bin/bash' > hello.sh
echo 'echo "Hello $USER"' >> hello.sh

# Essaie de l'exécuter — refusé (pas de x)
./hello.sh

# Ajoute x
chmod +x hello.sh
./hello.sh                  # OK

# Voir les permissions
ls -la hello.sh
# -rwxr-xr-x ...

# Test : retire les permissions au groupe et others
chmod 700 hello.sh
ls -la hello.sh
# -rwx------ ...

# Crée un fichier confidentiel
echo "mot_de_passe_root: secret123" > confidentiel.txt
chmod 600 confidentiel.txt
ls -la confidentiel.txt
# -rw-------
```

### Étape 9 — Configurer SSH key (10 min)

Plus jamais de mot de passe pour se connecter à ton serveur :

Sur ton Mac :
```bash
# Génère une clé si tu n'en as pas
ssh-keygen -t ed25519 -C "jed@imac"

# Copie la clé publique vers le serveur
ssh-copy-id jed@<IP-debian>
```

- [ ] Teste : `ssh jed@<IP-debian>` → tu te connectes sans mot de passe ✅
- [ ] Vérifie sur le serveur : `cat ~/.ssh/authorized_keys`

### Étape 10 — Snapshot de la VM (5 min)

- [ ] Dans VMware Fusion → Virtual Machine → Snapshots → Take Snapshot
- [ ] Nomme : "Debian-J10-base-config"
- [ ] Tu pourras revenir à ce point clean si tu casses tout plus tard

---

## 🏋️ Exercices de validation

1. **Quelle commande pour ajouter un user à un groupe ?**
2. **Quelle est la notation octale de rwxr--r-- ?**
3. **Différence entre `systemctl restart` et `systemctl reload` ?**
4. **Où sont stockés les hash de mots de passe ?**
5. **Comment voir les ports en écoute ?**
6. **Que fait `chmod 600 fichier` ?**

<details>
<summary>📋 Solutions</summary>

1. `sudo usermod -aG <groupe> <user>` — le `-a` (append) est crucial sinon tu remplaces tous les groupes !
2. 744 (4=r pour u, 2+1=3 mais c'est 7=4+2+1, donc 744)
3. `restart` arrête et redémarre le service (coupure). `reload` recharge la config sans coupure (pas tous les services le supportent).
4. `/etc/shadow` (lisible seulement par root)
5. `ss -tulpn` (ou `netstat -tulpn` mais ss est moderne)
6. Donne lecture+écriture au propriétaire uniquement, rien aux autres

</details>

---

## ⚠️ Pièges courants

- **`usermod -G` sans `-a`** : remplace tous les groupes au lieu d'ajouter. **Toujours utiliser `-aG`**.
- **`rm -rf /`** : tue ton système. **JAMAIS sans triple vérification du chemin**.
- **Edit `/etc/passwd` à la main** : risqué. Utiliser `vipw` (lock atomique).
- **Mot de passe SSH** : désactive-le après avoir mis les clés (`PasswordAuthentication no` dans `/etc/ssh/sshd_config`)
- **Logs disque saturé** : `journalctl --vacuum-time=7d` pour limiter à 7 jours
- **PATH incorrect après edit `.bashrc`** : si tu casses PATH, plus aucune commande ne marche. Recovery : `/bin/bash` direct, puis `export PATH=/usr/bin:/bin:/usr/sbin:/sbin`

---

## 📚 Ressources

- **Vidéo FR** : YouTube → "Cocadmin Linux pour débutants"
- **Site FR** : it-connect.fr → tutos Linux
- **Lecture EN** : "The Linux Command Line" — William Shotts (livre PDF gratuit)
- **Drill** : AyNetwork module Linux (29 questions)

---

## ✅ Checklist finale

- [ ] VM Debian 12 installée et accessible en SSH
- [ ] User `jed` avec sudo configuré
- [ ] 2 users dev1/dev2 + groupe developpeurs + dossier partagé
- [ ] Comprendre rwx et notation octale
- [ ] systemd : start/stop/enable/status/logs maîtrisés
- [ ] Connexion SSH par clé (sans mot de passe)
- [ ] Snapshot VMware "Debian-J10-base-config" pris
- [ ] 6 exercices de validation réussis
- [ ] Score auto-éval /10
