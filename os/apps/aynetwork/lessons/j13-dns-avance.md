# 🔍 J13 — DNS avancé : reverse, master/slave, AXFR

> **Semaine 2 · Jour 13 (samedi) · 4h** · Track : Réseau

## 🎯 Objectifs

- Créer une zone reverse (PTR) pour la résolution IP → nom
- Configurer un duo master/slave BIND9
- Comprendre les transferts de zone (AXFR/IXFR)
- Maîtriser `dig` pour le troubleshooting DNS

---

## 📖 Théorie

### Reverse DNS : pourquoi ?

Le **reverse DNS** (résolution IP → nom) sert à :
- **Email** : la plupart des serveurs mail rejettent un envoi si le PTR ne match pas le helo (anti-spam)
- **Logs** : voir des noms au lieu d'IPs
- **Authentification** : SSH avec `UseDNS yes`, certaines apps
- **Vérifications** : confirmer qu'une IP appartient à qui elle prétend

### La zone in-addr.arpa

Pour la reverse, on utilise le domaine spécial `in-addr.arpa`, **avec les octets inversés**.

Pour le réseau `192.168.1.0/24`, la zone reverse est :
```
1.168.192.in-addr.arpa
```

Et un PTR ressemble à :
```
10  IN  PTR  srv.lab.local.
```

Ce qui veut dire : `192.168.1.10` (1.168.192 inversé + .10) → `srv.lab.local`

### Master / Slave (Primary / Secondary)

Une zone DNS doit toujours avoir **plusieurs serveurs autoritaires** pour la résilience.

- **Master** (Primary) : détient la zone éditable
- **Slave** (Secondary) : copie en lecture seule, se synchronise depuis le master

Si le master tombe, les slaves continuent de répondre aux clients (mais plus de modifs possibles).

Les slaves se mettent à jour automatiquement via **transferts de zone** :
- **AXFR** (Authoritative full transfer) : transfert complet
- **IXFR** (Incremental transfer) : seulement les changements depuis le dernier serial

Le slave interroge le master selon le SOA :
- **Refresh** (3600s par défaut) : intervalle de check
- Si serial > celui en cache → transfert (AXFR ou IXFR)
- **Notify** (push) : le master peut notifier les slaves immédiatement après modif

### Sécurité des transferts

⚠️ Les AXFR doivent être **restreints** : sinon, n'importe qui peut récupérer toute ta zone DNS (énumération attaque). On utilise :
- **`allow-transfer`** : liste blanche d'IPs autorisées
- **TSIG** (Transaction Signature) : authentification cryptographique

### `dig` en profondeur

```bash
# Requête simple
dig example.com                # A par défaut
dig example.com A
dig example.com AAAA           # IPv6
dig example.com MX
dig example.com NS
dig example.com SOA
dig example.com ANY            # Tous les types (souvent bloqué)

# Via un serveur précis
dig @8.8.8.8 example.com

# Sortie courte
dig +short example.com

# Sans les sections inutiles
dig +noall +answer example.com

# Trace complète depuis la racine
dig +trace example.com

# Reverse DNS
dig -x 8.8.8.8

# Transfert de zone (si autorisé)
dig @ns1.example.com example.com AXFR

# Récursion désactivée (voir seulement le cache)
dig +norecurse @8.8.8.8 example.com

# Latence et serveur utilisé en bas du résultat :
# ;; Query time: 25 msec
# ;; SERVER: 8.8.8.8#53(8.8.8.8)
```

### Sections de la sortie `dig`

```
;; QUESTION SECTION:        ← ce que tu demandes
;example.com.    IN    A

;; ANSWER SECTION:          ← la réponse directe
example.com.  300  IN  A  93.184.216.34

;; AUTHORITY SECTION:       ← qui est autoritaire pour cette zone
example.com.  3600  IN  NS  a.iana-servers.net.

;; ADDITIONAL SECTION:      ← infos bonus (souvent les IPs des NS)
a.iana-servers.net.  3600  IN  A  199.43.135.53
```

---

## 🧪 Lab — Reverse DNS + Master/Slave

### Partie 1 — Reverse DNS sur ton BIND existant (45 min)

#### Étape 1 — Ajouter la zone reverse

Édite `/etc/bind/named.conf.local` :

```
zone "lab.local" {
    type master;
    file "/etc/bind/db.lab.local";
};

zone "1.168.192.in-addr.arpa" {
    type master;
    file "/etc/bind/db.192.168.1";
    allow-transfer { 192.168.1.20; };       ! IP de ton futur slave
};
```

(Adapte `1.168.192.in-addr.arpa` à ton réseau réel. Pour 10.20.30.0/24, ce serait `30.20.10.in-addr.arpa`.)

#### Étape 2 — Créer le fichier de zone reverse

```bash
sudo nano /etc/bind/db.192.168.1
```

Contenu :
```
$TTL    604800
@       IN      SOA     ns1.lab.local. admin.lab.local. (
                              2026060801         ; Serial
                              3600
                              1800
                              604800
                              86400 )

@       IN      NS      ns1.lab.local.

; PTR records (dernier octet IN PTR nom)
10      IN      PTR     ns1.lab.local.
20      IN      PTR     srv.lab.local.
30      IN      PTR     www.lab.local.
40      IN      PTR     mail.lab.local.
```

#### Étape 3 — Vérifier et recharger

```bash
sudo named-checkzone 1.168.192.in-addr.arpa /etc/bind/db.192.168.1
sudo systemctl reload bind9
```

#### Étape 4 — Tester le reverse

```bash
dig @localhost -x 192.168.1.20
```

- [ ] Réponse : `srv.lab.local.` en PTR
- [ ] Pareil pour `192.168.1.10`, `192.168.1.30`, `192.168.1.40`

### Partie 2 — Master/Slave BIND9 (1h30)

Tu vas créer une 2ème VM Debian qui sera le **slave**.

#### Étape 1 — Cloner la VM Debian (15 min)

- [ ] Sur VMware Fusion, clique droit sur ta VM Debian → Create Linked Clone (rapide) ou Full Clone
- [ ] Nomme : `srv-debian-02-slave`
- [ ] Démarre la VM clonée
- [ ] **Important** : change l'hostname et l'IP pour éviter les conflits :
  ```bash
  sudo hostnamectl set-hostname srv-debian-02
  sudo nano /etc/hostname
  sudo nano /etc/hosts          # Adapte aussi ici
  
  # Si IP statique, modifie /etc/network/interfaces ou Netplan
  # Si DHCP, vérifie que l'IP est différente (souvent oui automatiquement)
  ```
- [ ] Reboot et note la nouvelle IP

Pour la suite, on va supposer :
- **Master** : 192.168.1.10 (srv-debian-01)
- **Slave** : 192.168.1.20 (srv-debian-02)

#### Étape 2 — Préparer le master (5 min)

Sur le master, édite `/etc/bind/named.conf.local` pour autoriser les transferts vers le slave :

```
zone "lab.local" {
    type master;
    file "/etc/bind/db.lab.local";
    allow-transfer { 192.168.1.20; };
    also-notify { 192.168.1.20; };
};

zone "1.168.192.in-addr.arpa" {
    type master;
    file "/etc/bind/db.192.168.1";
    allow-transfer { 192.168.1.20; };
    also-notify { 192.168.1.20; };
};
```

Ajoute ns2 à la zone lab.local pour qu'elle annonce le slave (`/etc/bind/db.lab.local`) :

```
; Name servers
@       IN      NS      ns1.lab.local.
@       IN      NS      ns2.lab.local.

; A records
ns1     IN      A       192.168.1.10
ns2     IN      A       192.168.1.20
```

⚠️ **Incrémente le serial** (par ex. `2026060802`).

Recharge :
```bash
sudo systemctl reload bind9
```

#### Étape 3 — Configurer le slave (15 min)

Sur le slave (srv-debian-02), installe BIND9 :
```bash
sudo apt update
sudo apt install -y bind9 bind9utils dnsutils
```

Édite `/etc/bind/named.conf.local` :

```
zone "lab.local" {
    type slave;
    masters { 192.168.1.10; };
    file "/var/cache/bind/db.lab.local";
};

zone "1.168.192.in-addr.arpa" {
    type slave;
    masters { 192.168.1.10; };
    file "/var/cache/bind/db.192.168.1";
};
```

⚠️ Sur un slave, le fichier de zone est dans `/var/cache/bind/`, pas `/etc/bind/`. C'est BIND qui le crée tout seul après transfert.

Edit `/etc/bind/named.conf.options` (idem master, écoute partout, allow-query LAN).

Vérifie et recharge :
```bash
sudo named-checkconf
sudo systemctl reload bind9
```

#### Étape 4 — Vérifier le transfert (10 min)

Sur le slave :
```bash
sudo journalctl -u bind9 -f
```

Tu dois voir :
```
zone lab.local/IN: Transfer started
transfer of 'lab.local/IN' from 192.168.1.10#53: connected using ...
transfer of 'lab.local/IN' from 192.168.1.10#53: Transfer completed
```

Vérifie le fichier :
```bash
ls -la /var/cache/bind/
sudo cat /var/cache/bind/db.lab.local
```

- [ ] Le fichier existe et contient ta zone

#### Étape 5 — Tester le slave (10 min)

Depuis ton Mac :
```bash
dig @192.168.1.20 srv.lab.local
```

- [ ] Réponse OK (transférée par le master)

#### Étape 6 — Tester la propagation (15 min)

Modifie un record sur le master, par exemple ajoute `app.lab.local A 192.168.1.50` :

```bash
sudo nano /etc/bind/db.lab.local
# Ajoute la ligne
# IMPORTANT : incrémente le serial !

sudo named-checkzone lab.local /etc/bind/db.lab.local
sudo systemctl reload bind9
```

Sur le slave (logs en temps réel) :
```bash
sudo journalctl -u bind9 -f
```

- [ ] Tu vois un nouveau Transfer started/completed (grâce à `also-notify`)

Test :
```bash
dig @192.168.1.20 app.lab.local
```

- [ ] Réponse : 192.168.1.50 ✅

#### Étape 7 — Tester un AXFR manuel (5 min)

Depuis le slave (autorisé) :
```bash
dig @192.168.1.10 lab.local AXFR
```

- [ ] Tu vois TOUTE la zone affichée

Depuis ton Mac (non autorisé) :
```bash
dig @192.168.1.10 lab.local AXFR
```

- [ ] Tu vois : `Transfer failed`

C'est exactement ce qu'on veut : seuls les slaves listés peuvent récupérer la zone.

#### Étape 8 — TSIG (auth cryptographique, optionnel - 15 min)

Si tu veux pousser la sécurité, génère une clé partagée :

```bash
sudo tsig-keygen lab-transfer > /etc/bind/transfer.key
```

Inclus dans master et slave, et utilise `key "lab-transfer";` dans `allow-transfer` et `masters`.

(Pour la première lecture, skip TSIG, c'est facultatif.)

---

## 🏋️ Exercices de validation

1. **Quelle est la zone reverse pour 10.20.30.0/24 ?**
2. **AXFR vs IXFR ?**
3. **Pourquoi restreindre `allow-transfer` ?**
4. **À quoi sert `also-notify` ?**
5. **Que faire après modif d'une zone sur le master pour propager au slave ?**
6. **Pourquoi le fichier slave est dans `/var/cache/bind/` et pas `/etc/bind/` ?**

<details>
<summary>📋 Solutions</summary>

1. `30.20.10.in-addr.arpa` (les octets inversés du préfixe réseau)
2. AXFR = full transfer (toute la zone). IXFR = incremental (uniquement les diffs depuis le serial connu). IXFR plus efficace si peu de changements.
3. Sinon n'importe qui peut télécharger ta zone DNS et énumérer tous tes serveurs (recon attaque). Best practice : whitelist des slaves uniquement.
4. Le master notifie les slaves immédiatement après une modif (au lieu d'attendre le refresh interval). Convergence rapide.
5. (1) Incrémenter le serial dans le SOA, (2) `systemctl reload bind9`, (3) `also-notify` envoie une NOTIFY au slave, qui déclenche un transfert
6. Parce que c'est un fichier généré par BIND (depuis le transfert), pas une config humaine. `/var/cache/bind/` est inscriptible par l'user `bind`.

</details>

---

## ⚠️ Pièges courants

- **Serial pas incrémenté** : les modifs ne se propagent pas au slave. Cas le plus classique de "ça ne marche pas".
- **Allow-transfer manquant** : le slave n'arrive pas à récupérer la zone. Logs slave : "REFUSED" du master.
- **Slave ne peut pas écrire dans `/var/cache/bind/`** : problème de permissions. Vérifier `chown bind:bind /var/cache/bind/`.
- **Firewall bloque port 53 TCP** : AXFR utilise TCP (pas UDP comme les requêtes). Si firewall, ouvre TCP/53 aussi.
- **Octets inversés** : oubli classique dans le nom de la zone reverse. C'est `1.168.192.in-addr.arpa`, pas `192.168.1.in-addr.arpa`.
- **TTL trop élevé pendant les tests** : tu modifies, mais le cache fait croire que rien n'a changé. Utilise `+nocookie +short` ou flush le cache (`sudo systemd-resolve --flush-caches` ou `dig` sur le serveur direct).

---

## 📚 Ressources

- **Lecture FR** : it-connect.fr → "BIND9 reverse" et "BIND9 master slave"
- **Doc officielle** : https://bind9.readthedocs.io/
- **DNS Visualizer** : https://dnsviz.net

---

## ✅ Checklist finale

- [ ] Zone reverse `1.168.192.in-addr.arpa` créée et fonctionnelle
- [ ] `dig -x 192.168.1.20` répond correctement
- [ ] 2ème VM Debian clonée comme slave
- [ ] Slave configuré pour `lab.local` et la zone reverse
- [ ] Transfert AXFR fonctionnel (logs BIND OK)
- [ ] `dig @slave srv.lab.local` répond
- [ ] Modification sur master → propagation au slave validée
- [ ] AXFR refusé pour les non-autorisés
- [ ] 6 exercices de validation réussis
- [ ] Score auto-éval /10
