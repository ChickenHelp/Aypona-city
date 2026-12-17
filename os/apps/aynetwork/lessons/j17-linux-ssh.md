# 🔐 J17 — Linux : SSH hardening & fail2ban

> **Semaine 3 · Jour 17 · 2h** · Track : Linux

## 🎯 Objectifs

- Sécuriser correctement un accès SSH (clés, sans password, port custom)
- Installer et configurer fail2ban pour bloquer les attaques par force brute
- Comprendre les fichiers de config SSH et les options critiques
- Mettre en place un bastion / jump host

---

## 📖 Théorie

### SSH (Secure SHell), c'est quoi ?

Protocole standard pour l'accès distant chiffré. Successeur de Telnet (qui transmettait les passwords en clair — catastrophique).

**Composants** :
- **SSH server** (`sshd`) : tourne sur la machine distante (port 22 par défaut)
- **SSH client** (`ssh`) : sur ta machine, se connecte au serveur
- **Clés** : asymétriques (publique + privée) pour l'auth sans password

### Authentification : 3 méthodes

1. **Password** : le serveur demande ton mot de passe. **À DÉSACTIVER en prod** (vulnérable au brute force)
2. **Clé publique** : tu déposes ta clé publique sur le serveur (`~/.ssh/authorized_keys`), tu gardes la clé privée localement. **Recommandé**
3. **2FA / MFA** : combinaison clé + OTP (Google Authenticator, YubiKey). **Top sécurité**

### Algorithmes de clés

| Algo | Recommandation | Note |
|------|----------------|------|
| **Ed25519** | ✅ Préféré | Moderne, rapide, sûr |
| **RSA 4096** | ✅ Acceptable | Compatible partout |
| RSA 2048 | ⚠️ Vieux | OK mais préférer ed25519 |
| ECDSA | ⚠️ Mitigé | Polémique sur la confiance des courbes NIST |
| DSA | ❌ Obsolète | À ne pas utiliser |

### Fichiers de config SSH

#### Côté serveur : `/etc/ssh/sshd_config`

Options critiques pour la sécurité :

```
# Port custom (taping security through obscurity, mais ça réduit le bruit)
Port 2222

# Désactiver root login direct
PermitRootLogin no

# Désactiver password
PasswordAuthentication no
ChallengeResponseAuthentication no
KbdInteractiveAuthentication no

# Forcer l'auth par clé
PubkeyAuthentication yes
AuthorizedKeysFile .ssh/authorized_keys

# Limiter les utilisateurs autorisés
AllowUsers jed admin

# Banner d'avertissement (légal)
Banner /etc/ssh/banner.txt

# Timeout des sessions
ClientAliveInterval 300
ClientAliveCountMax 2

# Désactiver les redirections X11
X11Forwarding no

# Désactiver TCP forwarding (si pas besoin)
AllowTcpForwarding no
```

#### Côté client : `~/.ssh/config`

```
Host srv1
    HostName 192.168.1.10
    User jed
    Port 2222
    IdentityFile ~/.ssh/id_ed25519

Host srv2
    HostName 192.168.1.20
    User admin
    ProxyJump srv1     # Passe par srv1 (bastion)

Host *
    ServerAliveInterval 60
    ServerAliveCountMax 3
    Compression yes
```

Usage : `ssh srv1` suffit, plus besoin de retenir IP/user/port.

### fail2ban : bouclier anti-brute-force

**Principe** : scan les logs en temps réel. Si une IP fait trop de tentatives échouées, **ban automatique via iptables/nftables**.

Composants :
- **Filter** : regex qui détecte les tentatives échouées dans les logs (`/etc/fail2ban/filter.d/sshd.conf`)
- **Jail** : règle "tant de tentatives en tant de temps = ban X minutes"
- **Action** : ce qu'il fait quand il ban (drop iptables, email…)

### Bastion (jump host)

Pour atteindre les serveurs internes depuis Internet, on n'expose **pas tous les SSH**. On expose **un seul** : le **bastion**. Tous les flux SSH passent par lui (avec auth forte, logs, IDS).

```
Toi (Internet)
   │
   ▼
[Bastion SSH] (le seul exposé)
   │
   ├─→ srv-web (interne)
   ├─→ srv-db (interne)
   └─→ srv-app (interne)
```

Côté client, `ProxyJump` (option SSH) automatise.

---

## 🧪 Lab — SSH hardening + fail2ban

### Étape 1 — Setup clés SSH (15 min)

Sur ton Mac (si pas déjà fait) :

```bash
# Génère une clé ed25519
ssh-keygen -t ed25519 -C "jed@imac"

# Quand on te demande où sauvegarder : Enter (défaut ~/.ssh/id_ed25519)
# Passphrase : optionnel mais recommandé en prod

# Vérifie
ls -la ~/.ssh/
# Tu dois voir id_ed25519 (privée) et id_ed25519.pub (publique)
```

Copie la clé publique sur ta VM Debian :

```bash
ssh-copy-id jed@<IP-debian>
# Tape le password de jed une dernière fois

# Teste : tu te connectes maintenant sans password
ssh jed@<IP-debian>
```

### Étape 2 — Hardening sshd (20 min)

Sur la VM Debian, édite `/etc/ssh/sshd_config` :

```bash
sudo nano /etc/ssh/sshd_config
```

Modifie ou ajoute :

```
# Port custom (optionnel, voir piège ci-dessous)
Port 22                              # Garde 22 pour ce lab, mais 2222 en prod

# Pas de root direct
PermitRootLogin no

# Pas de password
PasswordAuthentication no
ChallengeResponseAuthentication no
KbdInteractiveAuthentication no
UsePAM yes                           # Garde yes mais sans password

# Auth par clé
PubkeyAuthentication yes

# Limiter aux users précis
AllowUsers jed admin

# Timeout
ClientAliveInterval 300
ClientAliveCountMax 2

# Pas de X11 ni TCP forwarding si pas nécessaire
X11Forwarding no
```

⚠️ **Avant de redémarrer SSH** :
1. Vérifie que tu peux te connecter par clé (déjà fait)
2. Garde une console ouverte sur la VM (via VMware console) au cas où

```bash
# Vérifier la syntaxe
sudo sshd -t
# Aucune sortie = OK

# Reload
sudo systemctl reload ssh
```

Test :
```bash
# Doit toujours marcher (clé)
ssh jed@<IP-debian>

# Doit échouer (password désactivé)
ssh autre-user@<IP-debian>
```

### Étape 3 — Banner d'avertissement (5 min)

Crée `/etc/ssh/banner.txt` :
```
==========================================
  AVERTISSEMENT
  
  Cet ordinateur est privé. L'accès non
  autorisé est interdit et puni par la loi.
  Toute activité est enregistrée.
==========================================
```

Ajoute dans `sshd_config` :
```
Banner /etc/ssh/banner.txt
```

Reload SSH. À la prochaine connexion, le banner s'affiche.

### Étape 4 — Installation et config fail2ban (30 min)

```bash
sudo apt update
sudo apt install -y fail2ban

# Le fichier par défaut est jail.conf, on crée notre jail.local
sudo cp /etc/fail2ban/jail.conf /etc/fail2ban/jail.local
sudo nano /etc/fail2ban/jail.local
```

Modifie / ajoute dans la section `[DEFAULT]` :
```
bantime  = 1h
findtime = 10m
maxretry = 5

# Whitelist : ne jamais bannir ces IPs
ignoreip = 127.0.0.1/8 192.168.1.0/24
```

Active la jail SSH dans `[sshd]` (descend dans le fichier) :
```
[sshd]
enabled = true
port    = ssh
logpath = %(sshd_log)s
backend = systemd
```

Démarre :
```bash
sudo systemctl restart fail2ban
sudo systemctl enable fail2ban

# Vérifier
sudo systemctl status fail2ban
sudo fail2ban-client status
sudo fail2ban-client status sshd
```

### Étape 5 — Test fail2ban (15 min)

Depuis ton Mac (ou un autre PC), tente 5 connexions avec un mauvais mot de passe :

```bash
# Force l'auth par password (test du fail2ban)
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no badtest@<IP-debian>

# Tape n'importe quoi 5 fois
```

Après ~5 essais, tu seras banni. Vérifie sur la VM :

```bash
sudo fail2ban-client status sshd
# Tu vois ton IP dans la liste "Banned IP list"

# Ou directement
sudo iptables -L -n | grep <ton-IP>
```

Pour te débannir :
```bash
sudo fail2ban-client set sshd unbanip <ton-IP>
```

### Étape 6 — SSH config côté client (15 min)

Sur ton Mac, édite `~/.ssh/config` :

```bash
nano ~/.ssh/config
```

Ajoute :
```
Host debian1
    HostName 192.168.1.10
    User jed
    Port 22
    IdentityFile ~/.ssh/id_ed25519

Host *
    ServerAliveInterval 60
    Compression yes
```

Maintenant tu te connectes avec :
```bash
ssh debian1
```

Permissions du fichier :
```bash
chmod 600 ~/.ssh/config
```

### Étape 7 — Bastion / ProxyJump (15 min)

Si tu as 2 VMs (debian1 = bastion, debian2 = serveur interne) :

Sur ton Mac, `~/.ssh/config` :
```
Host bastion
    HostName 192.168.1.10        # Accessible depuis "Internet"
    User jed

Host srv-interne
    HostName 192.168.99.20       # Interne, pas accessible directement
    User jed
    ProxyJump bastion
```

Connexion :
```bash
ssh srv-interne
# SSH passe automatiquement par bastion
```

⚠️ Pour que ça marche, ta clé publique doit être déposée sur **les deux** machines.

### Étape 8 — Logs et monitoring (10 min)

```bash
# Logs SSH (qui se connecte)
sudo journalctl -u ssh | tail

# Logs fail2ban (qui est banni)
sudo tail -f /var/log/fail2ban.log

# Liste des bans actifs
sudo fail2ban-client status sshd
```

### Étape 9 — Snapshot (5 min)

- [ ] Prends un snapshot VMware "Debian-J17-SSH-secured"

---

## 🏋️ Exercices de validation

1. **Pourquoi désactiver `PermitRootLogin` ?**
2. **Différence ed25519 vs RSA ?**
3. **Que fait `ssh-copy-id` ?**
4. **À quoi sert `ProxyJump` ?**
5. **Quels paramètres clés de la jail fail2ban ?**
6. **Comment se débannir manuellement ?**
7. **Quel risque à changer le port SSH de 22 à 2222 ?**

<details>
<summary>📋 Solutions</summary>

1. Pour forcer les attaquants à connaître AUSSI un nom d'utilisateur valide (pas juste le password de root). Force aussi l'usage de `sudo` qui est tracé dans les logs.
2. Ed25519 = moderne, plus rapide à générer/vérifier, taille plus petite, pas de craintes sur les courbes (contrairement à ECDSA). RSA = standard historique, compatibilité maximale.
3. Copie ta clé publique vers `~/.ssh/authorized_keys` sur le serveur distant
4. Faire transiter une connexion SSH par un autre serveur (bastion). Permet d'atteindre des serveurs internes sans les exposer.
5. `bantime`, `findtime`, `maxretry` (durée du ban, fenêtre de détection, nombre d'essais max)
6. `sudo fail2ban-client set <jail> unbanip <IP>`
7. **Faible** : sécurité par l'obscurité. Réduit le bruit des scanners automatiques mais ne protège pas contre une attaque ciblée. Bonus : tes propres outils peuvent avoir besoin de config.

</details>

---

## ⚠️ Pièges courants

- **Se kicker dehors** : tu désactives le password, mais ta clé ne marche pas (mauvaise permission, mauvais user…). **Toujours tester l'auth par clé AVANT de désactiver le password.**
- **`~/.ssh/authorized_keys` mal permissioné** : doit être 600 et le dossier `~/.ssh/` en 700. Sinon SSH ignore la clé silencieusement.
- **fail2ban et NAT** : si tu as un NAT entre toi et le serveur, plusieurs clients partagent une IP. Un ban affecte tout le monde derrière. Adapte `bantime` et `maxretry` en conséquence.
- **Whitelister tout** : si tu mets `ignoreip = 0.0.0.0/0`, fail2ban ne ban plus rien. Limite à ton LAN.
- **`AllowUsers` mal configuré** : tu te bloques toi-même si tu oublies ton user. Toujours tester avant fermeture de session.
- **ufw / nftables / iptables** : si fail2ban utilise iptables et ton firewall utilise nftables (ou inverse), les bans peuvent ne pas s'appliquer. Cohérence requise. (J18 couvre nftables.)

---

## 📚 Ressources

- **Vidéo FR** : YouTube → "Hardening SSH"
- **Lecture FR** : it-connect.fr → "SSH hardening" et "fail2ban"
- **Mozilla SSH Guidelines** : https://infosec.mozilla.org/guidelines/openssh
- **fail2ban wiki** : https://github.com/fail2ban/fail2ban/wiki

---

## ✅ Checklist finale

- [ ] Clé SSH ed25519 générée et déposée sur Debian
- [ ] Connexion sans password fonctionnelle
- [ ] `PasswordAuthentication no` actif
- [ ] `PermitRootLogin no` actif
- [ ] `AllowUsers` configuré
- [ ] Banner d'avertissement affiché à la connexion
- [ ] fail2ban installé et actif
- [ ] Test de ban réussi (5 mauvais essais → IP bannie)
- [ ] Débannissement manuel testé
- [ ] `~/.ssh/config` sur ton Mac avec aliases
- [ ] Bonus : ProxyJump testé (si 2 VMs)
- [ ] 7 exercices de validation réussis
- [ ] Score auto-éval /10
