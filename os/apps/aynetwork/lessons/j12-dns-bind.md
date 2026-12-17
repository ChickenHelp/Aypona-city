# 🌍 J12 — DNS & BIND9

> **Semaine 2 · Jour 12 · 2h** · Track : Réseau

## 🎯 Objectifs

- Comprendre comment fonctionne une résolution DNS de bout en bout
- Connaître les types d'enregistrements (A, AAAA, CNAME, MX, NS, PTR, TXT, SRV)
- Installer et configurer BIND9 sur Debian
- Créer une zone forward simple

---

## 📖 Théorie

### Le problème

Les humains retiennent `google.com`, pas `142.250.190.78`. **DNS** (Domain Name System) traduit les noms en IPs.

### Architecture DNS

```
   . (racine)
   ├── com
   │   ├── google.com
   │   └── exemple.com
   ├── fr
   │   └── ovh.fr
   └── org
```

Le système est **hiérarchique** et **distribué** :
- **13 serveurs racines** (a.root-servers.net à m.root-servers.net) gèrent la racine
- **TLD servers** (.com, .fr, .org…) gèrent les extensions
- **Serveurs autoritaires** gèrent les domaines individuels

### Résolution complète : que se passe-t-il pour `google.com` ?

1. **Ton PC** demande à son **DNS resolver** (souvent la box ou 8.8.8.8) "c'est quoi l'IP de google.com ?"
2. Le resolver consulte son **cache** : si récent, répond direct (TTL)
3. Sinon, il demande à un **serveur racine** : "tu connais google.com ?"
4. Le racine répond : "non, mais demande aux serveurs `.com`" → IP des TLD .com
5. Le resolver demande aux TLD `.com` : "google.com ?"
6. TLD répond : "les NS autoritaires de google.com sont ns1.google.com et ns2.google.com"
7. Le resolver demande à ns1.google.com : "c'est quoi A google.com ?"
8. ns1.google.com répond : "142.250.190.78"
9. Le resolver retourne l'IP à ton PC + cache localement

C'est ce qu'on appelle la **résolution récursive**.

### Types de DNS servers

| Type | Rôle |
|------|------|
| **Authoritative** | Détient les enregistrements officiels d'un domaine (ex: ns1.google.com) |
| **Recursive resolver** | Fait les recherches pour les clients (ex: 8.8.8.8, ta box) |
| **Forwarder** | Transmet les requêtes à un resolver upstream |
| **Cache-only** | Sert juste de cache, sans zones autoritaires |

### Types d'enregistrements (records)

| Record | Description | Exemple |
|--------|-------------|---------|
| **A** | Nom → IPv4 | `www.example.com A 192.0.2.1` |
| **AAAA** | Nom → IPv6 | `www.example.com AAAA 2001:db8::1` |
| **CNAME** | Alias vers un autre nom | `blog.example.com CNAME www.example.com` |
| **MX** | Mail eXchange — serveur mail du domaine | `example.com MX 10 mail.example.com` |
| **NS** | Name Server du domaine | `example.com NS ns1.example.com` |
| **PTR** | Reverse DNS (IP → nom) | `1.2.0.192.in-addr.arpa PTR www.example.com` |
| **TXT** | Texte libre (SPF, DKIM, vérifications) | `example.com TXT "v=spf1 ..."` |
| **SRV** | Service (port + serveur) | `_sip._udp.example.com SRV 0 5 5060 sipserver.example.com` |
| **SOA** | Start of Authority (paramètres de la zone) | `example.com SOA ns1.example.com admin.example.com ...` |

### Le record SOA (Start of Authority)

Toute zone DNS commence par un SOA qui définit ses paramètres :

```
@   IN  SOA  ns1.example.com.  admin.example.com. (
              2026060801   ; Serial
              3600         ; Refresh (secondes)
              1800         ; Retry
              604800       ; Expire
              86400 )      ; Minimum TTL
```

- **Serial** : numéro de version (format YYYYMMDDNN). À incrémenter à chaque modif !
- **Refresh** : intervalle d'interrogation par les secondaires
- **Retry** : intervalle si l'interrogation échoue
- **Expire** : durée après laquelle les secondaires considèrent la zone obsolète
- **Minimum TTL** : durée par défaut des records

### TTL (Time To Live)

Chaque record DNS a un TTL en secondes. Le resolver le cache pour cette durée avant de redemander.

- TTL court (60-300s) : modifications rapides mais charge serveur DNS plus haute
- TTL long (3600s+) : moins de charge mais propagation lente des changements

Best practice : 1h (3600) pour les records normaux, raccourcir à 60-300s **AVANT** une migration prévue.

### Forward zone vs Reverse zone

- **Forward** : nom → IP (le cas normal, `www.example.com → 192.0.2.1`)
- **Reverse** : IP → nom (`192.0.2.1 → www.example.com`)

Les reverse zones utilisent le domaine spécial `in-addr.arpa` (IPv4) ou `ip6.arpa` (IPv6).

### Outils de diagnostic

```bash
# Lookup A
dig google.com
dig google.com A

# Lookup spécifique
dig MX google.com
dig NS google.com
dig TXT google.com

# Avec un serveur précis
dig @8.8.8.8 google.com

# Reverse DNS
dig -x 8.8.8.8

# Trace complète
dig +trace google.com

# Court
dig +short google.com

# Alternative : nslookup (plus ancien)
nslookup google.com

# host (concis)
host google.com
```

---

## 🧪 Lab — Installer et configurer BIND9

### Étape 1 — Installer BIND9 sur ta Debian (5 min)

Sur ta VM Debian (depuis J10) :

```bash
sudo apt update
sudo apt install -y bind9 bind9utils bind9-doc dnsutils

# Vérifier le statut
sudo systemctl status bind9
```

- [ ] BIND9 doit être `active (running)`

### Étape 2 — Comprendre la structure (5 min)

```bash
ls /etc/bind/
```

- `named.conf` : config principale (inclut les autres)
- `named.conf.local` : tes zones perso
- `named.conf.options` : options globales
- `named.conf.default-zones` : zones par défaut (localhost, root hints…)
- `db.local`, `db.127`, `db.0`, `db.255` : fichiers de zone par défaut

### Étape 3 — Créer une zone "lab.local" (15 min)

Édite `/etc/bind/named.conf.local` :

```bash
sudo nano /etc/bind/named.conf.local
```

Ajoute :

```
zone "lab.local" {
    type master;
    file "/etc/bind/db.lab.local";
};
```

Crée le fichier de zone :

```bash
sudo cp /etc/bind/db.local /etc/bind/db.lab.local
sudo nano /etc/bind/db.lab.local
```

Remplace tout par :

```
$TTL    604800
@       IN      SOA     ns1.lab.local. admin.lab.local. (
                              2026060801         ; Serial
                              3600               ; Refresh
                              1800               ; Retry
                              604800             ; Expire
                              86400 )            ; Negative Cache TTL

; Name servers
@       IN      NS      ns1.lab.local.

; A records
ns1     IN      A       192.168.1.10
srv     IN      A       192.168.1.20
www     IN      A       192.168.1.30
mail    IN      A       192.168.1.40

; CNAME
blog    IN      CNAME   www.lab.local.

; MX record
@       IN      MX      10  mail.lab.local.
```

(Adapte les IPs à ton réseau réel, par exemple celles de ta VM Debian.)

### Étape 4 — Vérifier la syntaxe (5 min)

```bash
# Vérifier la config globale
sudo named-checkconf

# Vérifier la zone
sudo named-checkzone lab.local /etc/bind/db.lab.local
```

Tu dois voir `OK` et la zone correctement chargée.

### Étape 5 — Recharger BIND (5 min)

```bash
sudo systemctl reload bind9
sudo systemctl status bind9
```

- [ ] Statut OK, pas d'erreur

Si erreur, consulter les logs :
```bash
sudo journalctl -u bind9 -n 50
```

### Étape 6 — Tester les résolutions (10 min)

```bash
# Lookup A : srv.lab.local
dig @localhost srv.lab.local

# Tu dois voir dans la section ANSWER :
# srv.lab.local. 604800 IN A 192.168.1.20

dig @localhost www.lab.local
dig @localhost mail.lab.local

# CNAME blog → www
dig @localhost blog.lab.local

# MX record
dig @localhost lab.local MX

# Tous les records de la zone
dig @localhost lab.local ANY
```

- [ ] Toutes les résolutions fonctionnent ✅

### Étape 7 — Tester depuis un autre poste (10 min)

D'abord, ouvrir BIND aux clients externes. Édite `/etc/bind/named.conf.options` :

```bash
sudo nano /etc/bind/named.conf.options
```

Modifie :

```
options {
    directory "/var/cache/bind";

    recursion yes;
    allow-recursion { 192.168.1.0/24; };
    allow-query { any; };

    forwarders {
        8.8.8.8;
        1.1.1.1;
    };

    dnssec-validation auto;
    listen-on { any; };
    listen-on-v6 { any; };
};
```

Recharge :
```bash
sudo systemctl reload bind9
```

Depuis ton Mac (ou une autre VM) :
```bash
dig @<IP-debian> srv.lab.local
```

- [ ] Réponse OK depuis un autre poste

### Étape 8 — Configurer BIND comme resolver récursif (10 min)

Le forwarder configuré envoie les requêtes externes (non-lab.local) à 8.8.8.8 / 1.1.1.1.

```bash
# Test : peut-il résoudre google.com ?
dig @<IP-debian> google.com
```

- [ ] Réponse OK pour google.com (passé via 8.8.8.8)
- [ ] Réponse OK pour srv.lab.local (zone locale)

Ton serveur BIND est maintenant :
- **Autoritaire** pour `lab.local`
- **Resolver récursif** pour le reste (via forwarder)

### Étape 9 — Tester depuis un client Mac avec ton DNS (5 min)

Sur Mac : Système → Réseau → Avancé → DNS → ajouter l'IP de ta VM Debian au début

```bash
dig srv.lab.local
# Doit fonctionner sans préciser @IP
```

⚠️ Retire-le ensuite si tu n'en as plus besoin (sinon ta connexion casse quand la VM est down).

### Étape 10 — Logs BIND (5 min)

```bash
sudo journalctl -u bind9 -f
```

Dans un autre terminal : `dig @<IP-debian> srv.lab.local`

- [ ] Tu vois la requête dans les logs

---

## 🏋️ Exercices de validation

1. **Combien de serveurs racines existent ?**
2. **Quel record fait correspondre une IP à un nom (reverse) ?**
3. **À quoi sert un CNAME ?**
4. **Qu'est-ce que le TTL d'un record DNS ?**
5. **Différence entre serveur autoritaire et resolver récursif ?**
6. **Quelle commande pour vérifier la syntaxe d'une zone BIND ?**
7. **Quand faut-il incrémenter le serial du SOA ?**

<details>
<summary>📋 Solutions</summary>

1. 13 (a.root-servers.net à m.root-servers.net) — en réalité chaque "serveur" est répliqué en anycast sur des centaines de sites
2. PTR (Pointer Record), dans la zone `in-addr.arpa`
3. CNAME = alias d'un nom vers un autre nom (jamais vers une IP directement). Ex: `blog.exemple.com CNAME www.exemple.com.`
4. Durée en secondes pendant laquelle le record est mis en cache. Après expiration, le resolver redemande.
5. **Autoritaire** = détient officiellement les records d'un domaine (ex: ns1.google.com pour google.com). **Resolver récursif** = fait les recherches pour les clients en interrogeant les serveurs autoritaires (ex: 8.8.8.8).
6. `named-checkzone <zone> <fichier>`
7. À CHAQUE modification de la zone, sinon les serveurs secondaires ne se mettent pas à jour

</details>

---

## ⚠️ Pièges courants

- **Oublier le `.` final** dans les FQDN du fichier de zone (`ns1.lab.local.`) : sans le `.`, BIND ajoute la zone (`ns1.lab.local.lab.local.`). Erreur classique !
- **Serial non incrémenté** après modif : les secondaires ne se mettent pas à jour
- **`allow-query`/`allow-recursion`** trop ouverts : "open resolver", abusé pour amplification DDoS. Restreins au LAN.
- **Forward records inversés** : `ns1 A 192.168.1.10` (nom A IP), pas `192.168.1.10 A ns1`
- **CNAME pointant vers une IP** : interdit. CNAME → nom, A → IP.
- **CNAME sur le zone apex** (@) : interdit aussi. Utiliser un A record ou ALIAS si dispo.
- **DNSSEC mal configuré** : signature expirée = panne silencieuse. Pour ce cours, on laisse `dnssec-validation auto`.

---

## 📚 Ressources

- **Vidéo FR** : YouTube → "Cocadmin DNS"
- **Lecture FR** : it-connect.fr → "DNS BIND9"
- **Doc officielle** : https://bind9.readthedocs.io/
- **Outil** : https://dnsviz.net (visualiser une zone DNS)

---

## ✅ Checklist finale

- [ ] BIND9 installé sur Debian
- [ ] Zone `lab.local` créée avec SOA, NS, A, CNAME, MX
- [ ] `named-checkconf` + `named-checkzone` OK
- [ ] `dig @localhost srv.lab.local` répond correctement
- [ ] BIND configuré comme forwarder vers 8.8.8.8/1.1.1.1
- [ ] Résolution externe (google.com) fonctionne via ton BIND
- [ ] Test depuis un autre poste avec `@<IP-debian>`
- [ ] 7 exercices de validation réussis
- [ ] Score auto-éval /10
