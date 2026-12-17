# 🧱 J18 — nftables sur Debian

> **Semaine 3 · Jour 18 · 2h** · Track : Linux

## 🎯 Objectifs

- Comprendre la différence iptables / nftables
- Maîtriser la structure tables / chains / rules
- Écrire un ruleset complet pour un serveur Linux
- Persister les règles au reboot

---

## 📖 Théorie

### iptables vs nftables

**iptables** : firewall Linux historique, depuis 1998. Complexe, 4 tables séparées (filter, nat, mangle, raw), syntaxe verbeuse.

**nftables** : remplaçant officiel depuis Linux 3.13 (2014). Plus simple, plus rapide, syntaxe unifiée. Sur Debian 11+, nftables est le **défaut**.

```
# Voir le backend par défaut sur Debian
update-alternatives --display iptables
```

Sur Debian moderne, `iptables` n'est qu'un wrapper qui parle à nftables en coulisses. Mais autant écrire directement en nftables.

### Concepts de base

**Hiérarchie** :
```
Table
 └── Chain
      └── Rule
```

- **Table** : conteneur principal. Une table = une "family" (`ip`, `ip6`, `inet`=both, `arp`, `bridge`, `netdev`)
- **Chain** : ensemble de règles, attaché à un **hook** du kernel (input, output, forward…)
- **Rule** : une condition + une action

### Hooks (points d'interception kernel)

| Hook | Quand |
|------|-------|
| **prerouting** | Avant la décision de routage (entrée brute) |
| **input** | Pour les paquets destinés au système local |
| **forward** | Paquets qui traversent le système (routage) |
| **output** | Paquets émis par le système local |
| **postrouting** | Après la décision de routage (sortie finale) |

Pour un firewall classique sur un serveur :
- Hook **input** = ce qui arrive sur ce serveur
- Hook **output** = ce qu'il envoie
- Hook **forward** = si le serveur fait du routage (sinon non utilisé)

### Politique par défaut

Chaque chain peut avoir une **policy** : `accept` ou `drop`.

Best practice :
- **input** : default drop, n'accepter que les services autorisés
- **forward** : default drop si pas de routage
- **output** : généralement accept (tu fais confiance à ton propre serveur)

### Conntrack : suivi des connexions

nftables fait du **stateful firewall** via le **conntrack** (connection tracking). On utilise les états :
- **new** : nouvelle connexion
- **established** : connexion en cours, déjà acceptée
- **related** : connexion liée (ex: data FTP liée à control FTP)
- **invalid** : paquet hors-état (souvent à drop)

**Pattern essentiel** :
```
ct state established,related accept
ct state invalid drop
```

→ Une fois une connexion établie, le retour est automatique. Tu n'as pas à autoriser le retour explicitement.

### Syntaxe nftables

Exemple complet :

```nft
table inet filter {
    chain input {
        type filter hook input priority 0; policy drop;
        
        ct state established,related accept
        ct state invalid drop
        iif lo accept
        
        # ICMP (ping)
        ip protocol icmp accept
        ip6 nexthdr icmpv6 accept
        
        # SSH
        tcp dport 22 accept
        
        # HTTP/HTTPS si serveur web
        tcp dport { 80, 443 } accept
    }
    
    chain forward {
        type filter hook forward priority 0; policy drop;
    }
    
    chain output {
        type filter hook output priority 0; policy accept;
    }
}
```

### Commandes nft

```bash
# Lister toutes les règles
sudo nft list ruleset

# Lister une table
sudo nft list table inet filter

# Ajouter une règle
sudo nft add rule inet filter input tcp dport 8080 accept

# Supprimer une règle (besoin du handle)
sudo nft list ruleset -a   # affiche les handles
sudo nft delete rule inet filter input handle 12

# Sauvegarder
sudo nft list ruleset > /etc/nftables.conf

# Recharger depuis fichier
sudo nft -f /etc/nftables.conf

# Flush (vider) tout
sudo nft flush ruleset
```

### Sets : groupes nommés

```nft
set blocked_ips {
    type ipv4_addr
    elements = { 1.2.3.4, 5.6.7.8 }
}

# Ajout dynamique
nft add element inet filter blocked_ips { 9.10.11.12 }
```

### Compteurs et logs

```nft
tcp dport 22 counter accept
tcp dport 22 log prefix "SSH-attempt: " accept
```

Affiche avec `nft list ruleset` les paquets/bytes comptés.

---

## 🧪 Lab — Firewall complet pour serveur Debian

### Étape 1 — Backup config actuelle (5 min)

Sur ta VM Debian :

```bash
# Backup
sudo cp /etc/nftables.conf /etc/nftables.conf.bak

# État actuel
sudo nft list ruleset
```

### Étape 2 — Écrire un ruleset complet (30 min)

Crée `/etc/nftables.conf` :

```bash
sudo nano /etc/nftables.conf
```

Contenu :

```nft
#!/usr/sbin/nft -f

# Vider toutes les tables existantes
flush ruleset

table inet filter {
    
    # Set d'IPs whitelistées (admin)
    set admin_ips {
        type ipv4_addr
        elements = { 192.168.1.10, 192.168.1.11 }
    }
    
    # Set de ports autorisés depuis le LAN
    set lan_allowed_ports {
        type inet_service
        elements = { 22, 80, 443, 53 }
    }
    
    chain input {
        type filter hook input priority filter; policy drop;
        
        # Loopback toujours OK
        iif lo accept
        
        # Stateful : laisser passer les retours
        ct state established,related accept
        ct state invalid drop
        
        # ICMP (ping) limité (anti-flood)
        ip protocol icmp icmp type { echo-request } limit rate 5/second accept
        ip6 nexthdr icmpv6 limit rate 5/second accept
        
        # SSH depuis admin uniquement
        ip saddr @admin_ips tcp dport 22 accept
        
        # HTTP/HTTPS depuis n'importe où (si serveur web)
        tcp dport { 80, 443 } accept
        
        # DNS si le serveur fait office de DNS (sinon supprimer)
        # tcp dport 53 ip saddr 192.168.1.0/24 accept
        # udp dport 53 ip saddr 192.168.1.0/24 accept
        
        # Logger les paquets droppés (limité pour pas flooder)
        limit rate 10/minute log prefix "nft-drop-input: " level info
        
        # Compteur visible
        counter drop
    }
    
    chain forward {
        type filter hook forward priority filter; policy drop;
        
        # Si pas de routage, on drop tout. Sinon ajouter règles.
        counter drop
    }
    
    chain output {
        type filter hook output priority filter; policy accept;
        
        # Compteur sortie (pour stats)
        counter
    }
}
```

### Étape 3 — Tester la syntaxe (2 min)

```bash
sudo nft -c -f /etc/nftables.conf
# -c = check only, ne pas appliquer
```

- [ ] Aucune erreur → OK
- [ ] Erreur → corrige avant de continuer

### Étape 4 — Appliquer (5 min)

⚠️ **AVANT D'APPLIQUER** : assure-toi d'avoir :
- Une console VMware ouverte au cas où tu te kickerais
- Ta propre IP dans `admin_ips`

```bash
sudo nft -f /etc/nftables.conf

# Vérifier
sudo nft list ruleset
```

- [ ] SSH depuis ton Mac (si IP dans admin_ips) → OK
- [ ] SSH depuis une autre IP → KO (drop)
- [ ] HTTP depuis ton Mac → OK (si nginx tourne)

### Étape 5 — Activer au boot (5 min)

```bash
sudo systemctl enable nftables
sudo systemctl status nftables
```

Au prochain reboot, les règles seront chargées automatiquement.

### Étape 6 — Tests de stress (15 min)

Depuis ton Mac :

```bash
# Ping (autorisé limité)
ping -c 20 <IP-debian>

# Test SSH (autorisé si dans admin_ips)
ssh jed@<IP-debian>

# Test depuis une IP NON whitelistée — simule en faisant un nmap
nmap -p 22,80,443,8080 <IP-debian>
```

- [ ] Port 22 : open si ton IP est whitelistée, filtered/closed sinon
- [ ] Port 80, 443 : open
- [ ] Port 8080 : closed (non autorisé)

### Étape 7 — Observer les compteurs (10 min)

```bash
sudo nft list ruleset
```

Tu vois maintenant :
```
counter drop  packets 42 bytes 4256
```

Tu connais combien de paquets ont été droppés par chaque règle. Pratique pour debug.

### Étape 8 — Lire les logs de drop (10 min)

```bash
sudo journalctl -k -f
# Ou
sudo dmesg -w
```

Quand un paquet est droppé et que le `log` matche, tu vois :
```
nft-drop-input: IN=ens33 OUT= SRC=... DST=... PROTO=TCP SPT=... DPT=8080 ...
```

C'est précieux pour comprendre ce qui essaie de te joindre.

### Étape 9 — Sets dynamiques (15 min)

Ajout dynamique d'une IP dans le set blocked_ips :

```bash
# Ajout
sudo nft add element inet filter admin_ips { 192.168.1.50 }

# Vérifier
sudo nft list set inet filter admin_ips

# Suppression
sudo nft delete element inet filter admin_ips { 192.168.1.50 }
```

⚠️ Les changements faits avec `nft add element` sont **temporaires** (en mémoire). Pour persister : édite `/etc/nftables.conf` et `nft -f`.

### Étape 10 — Cohabitation avec fail2ban (10 min)

Si tu as fail2ban (J17) avec backend `iptables`, et nftables actif, **conflit possible**.

Configure fail2ban pour utiliser le backend `nftables` :

`/etc/fail2ban/jail.local` :
```
banaction = nftables-multiport
```

Ou plus moderne :
```
banaction = nftables
```

Restart fail2ban :
```bash
sudo systemctl restart fail2ban
```

Vérifie qu'une nouvelle table apparaît :
```bash
sudo nft list tables
# Tu dois voir une table "filter" (la tienne) + "f2b-table" (fail2ban)
```

---

## 🏋️ Exercices de validation

1. **Quels hooks pour le trafic entrant vers le serveur local ?**
2. **À quoi sert `ct state established,related accept` ?**
3. **Différence entre set et règle inline ?**
4. **Comment limiter le ping à 5/sec ?**
5. **Comment voir les paquets droppés en temps réel ?**
6. **Pourquoi backuper `/etc/nftables.conf` avant de modifier ?**

<details>
<summary>📋 Solutions</summary>

1. `input` (pour les paquets destinés à la machine elle-même)
2. Stateful : autorise automatiquement les paquets de retour pour les connexions déjà acceptées. Sans ça, il faudrait autoriser explicitement le retour.
3. Set = liste nommée réutilisable. Règle inline = liste écrite directement dans la règle. Set = plus maintenable et modifiable dynamiquement.
4. `ip protocol icmp icmp type { echo-request } limit rate 5/second accept`
5. `sudo journalctl -k -f` (kernel) ou via `nft monitor` (events nftables)
6. Si tu casses la config et que tu te kick, tu peux restaurer via la console : `cp /etc/nftables.conf.bak /etc/nftables.conf && nft -f /etc/nftables.conf`

</details>

---

## ⚠️ Pièges courants

- **`policy drop` sans avoir autorisé SSH** : tu te kickes. Garde une console VMware ouverte.
- **Oublier `iif lo accept`** : tes apps locales (postgres, MySQL) ne peuvent plus se parler en localhost. Symptôme : applis qui timeout sur 127.0.0.1.
- **`policy drop` sur output sans règles** : ton serveur ne peut plus rien envoyer, y compris les réponses. Reste `policy accept` sur output sauf besoin spécifique.
- **Mixer iptables et nftables sans coordination** : fail2ban (iptables) + nftables peuvent diverger. Choisis un backend cohérent.
- **Pas de `ct state established,related`** : tu ne reçois plus les réponses à tes requêtes sortantes. Symptôme : `curl` timeout.
- **Règles dans le mauvais ordre** : nftables évalue de haut en bas, première match wins. Un `accept` après un `drop` est inutile.

---

## 📚 Ressources

- **Doc officielle** : https://wiki.nftables.org/
- **Lecture FR** : it-connect.fr → "nftables"
- **Cheatsheet** : https://wiki.archlinux.org/title/Nftables
- **Migration iptables → nftables** : https://wiki.nftables.org/wiki-nftables/index.php/Moving_from_iptables_to_nftables

---

## ✅ Checklist finale

- [ ] Ruleset nftables complet écrit dans `/etc/nftables.conf`
- [ ] Syntaxe vérifiée avec `nft -c -f`
- [ ] Ruleset appliqué avec `nft -f`
- [ ] Service `nftables` activé au boot
- [ ] SSH limité à `admin_ips` testé (allow + deny)
- [ ] HTTP/HTTPS accessible depuis tout
- [ ] Logs des drops lisibles dans journalctl
- [ ] Set dynamique testé (add/delete element)
- [ ] Cohabitation fail2ban + nftables OK
- [ ] Snapshot VMware pris
- [ ] 6 exercices de validation réussis
- [ ] Score auto-éval /10
