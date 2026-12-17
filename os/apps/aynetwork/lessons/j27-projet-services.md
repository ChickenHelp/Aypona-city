# 🎯 J27 — Projet : OSPF + DNS maître/esclave + DMZ

> **Semaine 4 · Jour 27 (samedi) · 4h** · Track : Projet final

## 🎯 Objectifs

- Remplacer les routes statiques inter-sites par OSPF (sur le tunnel WireGuard)
- Déployer DNS master/slave avec zones forward + reverse pour `aypona.lab`
- Configurer le serveur web public en DMZ avec nginx + certificat self-signed
- Activer le monitoring basique (Uptime Kuma)

---

## 🌐 Partie 1 — OSPF sur tunnel WireGuard (45 min)

### Pourquoi OSPF par-dessus WireGuard ?

Avec des routes statiques :
- Tu ajoutes manuellement chaque subnet → fastidieux et source d'erreurs
- Pas de bascule auto si tunnel down (route reste dans la table mais paquets non délivrés)
- Pas de propagation des nouveaux subnets aux 2 sites

Avec OSPF :
- Les 2 pfSense se découvrent mutuellement les LANs
- Si un subnet est ajouté à un site, l'autre l'apprend automatiquement
- Préparation pour un futur 3ème site

### Setup OSPF sur pfSense

pfSense utilise **FRR** (Free Range Routing) en plugin :

**System → Package Manager** → FRR → Install (sur les 2 pfSense).

#### Sur pfSense-A

**Services → FRR Global/Zebra** :
- Enable FRR : Yes
- Master Password : choisis-en un
- Save

**Services → FRR OSPF** :
- Enable OSPF : Yes
- Router ID : `1.1.1.1`
- Save

**Services → FRR OSPF → Interfaces → Add** :
- Interface : `WG_INTERSITE`
- Network Type : Point-to-Point (parfait pour WG)
- Area : `0.0.0.0`
- Description : "OSPF over WG"
- Save

**Services → FRR OSPF → Networks** :
- Add Network : `10.0.0.0/20` Area `0.0.0.0` (annonce LAN Site A)
- Add Network : `10.99.0.0/30` Area `0.0.0.0` (annonce le subnet du tunnel)
- Save

#### Sur pfSense-B

Idem mais :
- Router ID : `2.2.2.2`
- Networks : `10.0.16.0/20` et `10.99.0.0/30`

### Vérifier OSPF

**Status → FRR → OSPF** :
- Tu vois pfSense-B en voisin avec état **Full**
- Routes apprises : `10.0.16.0/20 via 10.99.0.2` (sur pfSense-A)

### Test

- [ ] Supprime les routes statiques que tu avais ajoutées en J24
- [ ] Vérifie que le ping inter-sites fonctionne toujours (grâce à OSPF)
- [ ] Ajoute temporairement un nouveau VLAN sur Site B (genre VLAN 50, 10.0.16.96/27), annonce-le dans OSPF → vérifie qu'il apparait dans la table de routage de pfSense-A

---

## 🌍 Partie 2 — DNS master/slave (1h)

Ce que tu as appris en J12/J13, appliqué en projet.

### Installation

Sur VM **srv-dns-01** (10.0.0.10/27 à Site A) :
```bash
sudo apt update && sudo apt install -y bind9 bind9utils dnsutils
```

Pareil sur **srv-dns-02** (10.0.0.11) — futur slave.

### Zones à créer

#### Zone forward `aypona.lab`

Records :
- `ns1.aypona.lab A 10.0.0.10`
- `ns2.aypona.lab A 10.0.0.11`
- `pfsense-a.aypona.lab A 10.99.1.1`
- `pfsense-b.aypona.lab A 10.0.16.1`
- `gw-users.aypona.lab A 10.0.0.65`
- `web.aypona.lab A 10.0.1.66`
- `mail.aypona.lab A 10.0.1.67`
- `srv-dns-01.aypona.lab A 10.0.0.10`
- `srv-dns-02.aypona.lab A 10.0.0.11`

#### Zone reverse `0.0.10.in-addr.arpa` (pour 10.0.0.0/24)

PTR :
- `10 PTR srv-dns-01.aypona.lab.`
- `11 PTR srv-dns-02.aypona.lab.`
- `65 PTR gw-users.aypona.lab.`
- etc.

### Configurations

#### Master `/etc/bind/named.conf.local` (srv-dns-01)

```
zone "aypona.lab" {
    type master;
    file "/etc/bind/db.aypona.lab";
    allow-transfer { 10.0.0.11; };
    also-notify { 10.0.0.11; };
};

zone "0.0.10.in-addr.arpa" {
    type master;
    file "/etc/bind/db.10.0.0";
    allow-transfer { 10.0.0.11; };
    also-notify { 10.0.0.11; };
};
```

#### `/etc/bind/db.aypona.lab` (master)

```
$TTL    86400
@       IN      SOA     ns1.aypona.lab. admin.aypona.lab. (
                              2026062701  ; Serial
                              3600
                              1800
                              604800
                              86400 )

@       IN      NS      ns1.aypona.lab.
@       IN      NS      ns2.aypona.lab.

ns1                IN  A   10.0.0.10
ns2                IN  A   10.0.0.11
pfsense-a          IN  A   10.99.1.1
pfsense-b          IN  A   10.0.16.1
gw-users           IN  A   10.0.0.65
web                IN  A   10.0.1.66
mail               IN  A   10.0.1.67
srv-dns-01         IN  A   10.0.0.10
srv-dns-02         IN  A   10.0.0.11

@                  IN  MX  10  mail.aypona.lab.
```

#### `/etc/bind/db.10.0.0` (master, reverse)

```
$TTL    86400
@       IN      SOA     ns1.aypona.lab. admin.aypona.lab. (
                              2026062701
                              3600
                              1800
                              604800
                              86400 )

@       IN      NS      ns1.aypona.lab.
@       IN      NS      ns2.aypona.lab.

10      IN      PTR     srv-dns-01.aypona.lab.
11      IN      PTR     srv-dns-02.aypona.lab.
65      IN      PTR     gw-users.aypona.lab.
```

#### Slave `/etc/bind/named.conf.local` (srv-dns-02)

```
zone "aypona.lab" {
    type slave;
    masters { 10.0.0.10; };
    file "/var/cache/bind/db.aypona.lab";
};

zone "0.0.10.in-addr.arpa" {
    type slave;
    masters { 10.0.0.10; };
    file "/var/cache/bind/db.10.0.0";
};
```

### Options globales (sur les 2)

`/etc/bind/named.conf.options` :
```
options {
    directory "/var/cache/bind";
    recursion yes;
    allow-recursion { 10.0.0.0/8; };
    allow-query { any; };
    forwarders { 8.8.8.8; 1.1.1.1; };
    listen-on { any; };
    listen-on-v6 { any; };
};
```

### Vérification

Sur les 2 :
```bash
sudo named-checkconf
sudo named-checkzone aypona.lab /etc/bind/db.aypona.lab
sudo systemctl restart bind9
```

Tests :
```bash
# Forward
dig @10.0.0.10 web.aypona.lab
dig @10.0.0.11 web.aypona.lab   # Slave doit répondre pareil

# Reverse
dig @10.0.0.10 -x 10.0.0.10

# Cross-site (depuis PC Site B)
dig @10.0.0.10 web.aypona.lab
```

### Distribuer le DNS aux clients

Sur **pfSense-A** : **Services → DHCP Server → LAN (chaque VLAN)** :
- DNS servers : `10.0.0.10`, `10.0.0.11`

Sur **pfSense-B** :
- DNS servers : `10.0.0.10`, `10.0.0.11`

Les clients vont apprendre les DNS internes via DHCP au renouvellement.

---

## 🌐 Partie 3 — Serveur web DMZ (1h)

### Setup nginx sur srv-web-pub (10.0.1.66)

VM Debian dans VLAN 100 :

```bash
sudo apt update
sudo apt install -y nginx
sudo systemctl enable --now nginx

# Test local
curl http://localhost
# "Welcome to nginx!"
```

### Page d'accueil custom

```bash
sudo nano /var/www/html/index.html
```

```html
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <title>AyConsulting - Bienvenue</title>
    <style>
        body { font-family: sans-serif; max-width: 800px; margin: 50px auto; padding: 20px;
               background: #0a0a1f; color: #fff; }
        h1 { background: linear-gradient(135deg, #00d4ff, #b855ff);
             -webkit-background-clip: text; -webkit-text-fill-color: transparent;
             font-size: 48px; }
        .info { background: rgba(255,255,255,0.06); padding: 20px; border-radius: 12px;
                margin: 20px 0; }
    </style>
</head>
<body>
    <h1>AyConsulting</h1>
    <p>Lab réseau & sysadmin - Projet final juin 2026</p>
    <div class="info">
        <p>Ce site est hébergé en DMZ.</p>
        <p>Architecture multi-sites avec tunnel WireGuard.</p>
    </div>
</body>
</html>
```

### TLS avec certificat self-signed

```bash
sudo openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
    -keyout /etc/ssl/private/web-aypona.key \
    -out /etc/ssl/certs/web-aypona.crt \
    -subj "/CN=web.aypona.lab/O=Aypona Lab/C=FR"
sudo chmod 600 /etc/ssl/private/web-aypona.key
```

### Vhost nginx avec HTTPS

```bash
sudo nano /etc/nginx/sites-available/aypona
```

```nginx
server {
    listen 80;
    server_name web.aypona.lab _;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name web.aypona.lab _;

    ssl_certificate     /etc/ssl/certs/web-aypona.crt;
    ssl_certificate_key /etc/ssl/private/web-aypona.key;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;

    root /var/www/html;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }

    # Logs
    access_log /var/log/nginx/aypona-access.log;
    error_log /var/log/nginx/aypona-error.log;
}
```

```bash
sudo ln -sf /etc/nginx/sites-available/aypona /etc/nginx/sites-enabled/
sudo rm /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

### Test

Depuis un PC LAN :
```bash
curl -k https://10.0.1.66
curl -k https://web.aypona.lab     # Si DNS interne ok
```

Depuis Internet (côté WAN simulé), avec port forward déjà configuré au J25 :
```bash
curl -k https://<IP-publique-pfSense-A>
```

- [ ] Page custom affichée ✅
- [ ] Cert self-signed → avertissement navigateur normal (en prod : utiliser Let's Encrypt)

---

## 📊 Partie 4 — Monitoring : Uptime Kuma (30 min)

Outil simple pour monitorer la disponibilité de tes services.

### Installation (Docker)

Sur **srv-dns-01** (ou VM dédiée si tu préfères, mais on a 64 Go de RAM, ça passe partout) :

```bash
sudo apt install -y docker.io docker-compose

# Lance Uptime Kuma
sudo docker run -d --restart=always -p 3001:3001 \
    -v /opt/uptime-kuma:/app/data \
    --name uptime-kuma \
    louislam/uptime-kuma:1
```

Attends 30s, va sur `http://10.0.0.10:3001` depuis un PC LAN.

Création du compte admin → login.

### Ajouter des moniteurs

- **pfSense-A WAN** : Ping → IP publique pfSense-A
- **Tunnel WG** : Ping → 10.99.0.2 depuis pfSense-A (configure pfSense pour autoriser ICMP sur WG)
- **Site B accessible** : Ping → 10.0.16.1
- **DNS Master** : DNS Query → `10.0.0.10`, `aypona.lab` (A record)
- **DNS Slave** : DNS Query → `10.0.0.11`, `aypona.lab`
- **Web public DMZ** : HTTPS keyword → `https://10.0.1.66`, attend statut 200

Configure :
- Heartbeat : 60 sec
- Retries : 3
- Alertes email ou Telegram (selon ce que tu configures)

### Dashboard public

Tu peux créer une "Status Page" publique pour montrer la dispo des services internes.

---

## 🏋️ Exercices de validation

1. **OSPF par-dessus WireGuard : pourquoi Point-to-Point comme network type ?**
2. **Que fait l'option `also-notify` dans BIND ?**
3. **Pourquoi `recursion yes` mais `allow-recursion 10.0.0.0/8` ?**
4. **Cert self-signed vs Let's Encrypt ?**
5. **Pourquoi monitorer le tunnel WG, pas juste l'IP du peer ?**

<details>
<summary>📋 Solutions</summary>

1. WireGuard est un tunnel P2P (2 endpoints seulement, pas de broadcast/multicast natif). OSPF Point-to-Point évite l'élection DR/BDR inutile, convergence plus rapide.
2. Notification immédiate au slave après modif du master (push), au lieu d'attendre l'intervalle de refresh.
3. recursion yes = le serveur résout pour des clients. allow-recursion limite les clients autorisés à utiliser cette récursion (sinon n'importe qui sur Internet pourrait l'utiliser comme open resolver = vecteur d'amplification DDoS).
4. Self-signed : OK pour lab/interne, mais navigateur avertit. Let's Encrypt : automatique, gratuit, reconnu par les navigateurs, idéal pour DMZ public. Procédure différente (challenge HTTP-01 ou DNS-01).
5. Si tu pings juste l'IP du peer (publique), tu testes que pfSense-B est joignable sur Internet. Mais le tunnel peut être down même si pfSense-B est up. Monitorer l'IP interne du tunnel teste réellement le tunnel.

</details>

---

## ⚠️ Pièges courants

- **OSPF cost mal calibré** : si le tunnel WG a un cost identique à un lien direct, OSPF peut faire des choix bizarres. Ajuste les costs manuellement si besoin.
- **Serial DNS pas incrémenté** : modifications du master ne propagent pas au slave. Erreur n°1 en BIND.
- **AllowedIPs WireGuard trop restrictif** : si tu mets juste `10.99.0.2/32`, OSPF marchera mais les LANs derrière pas. Ajoute les subnets LANs.
- **Cert self-signed dans navigateur** : tu vois des avertissements continus. Pour le lab, tu cliques "Avancé → procéder". En prod, utilise Let's Encrypt.
- **Forwarders en boucle** : si tu mets `forwarders { 10.0.0.10; }` sur srv-dns-01 lui-même, il s'interroge lui-même → boucle. Utilise toujours des forwarders externes.

---

## 📚 Ressources

- **FRR documentation** : https://docs.frrouting.org/
- **BIND9 admin guide** : https://bind9.readthedocs.io/
- **Uptime Kuma** : https://github.com/louislam/uptime-kuma
- **nginx config** : https://nginx.org/en/docs/

---

## ✅ Checklist finale

- [ ] FRR + OSPF installé sur les 2 pfSense
- [ ] OSPF Full neighbor entre pfSense-A et pfSense-B
- [ ] Routes inter-sites apprises via OSPF (plus de routes statiques)
- [ ] DNS master srv-dns-01 + slave srv-dns-02 opérationnels
- [ ] Zone `aypona.lab` (forward) + reverse `0.0.10.in-addr.arpa`
- [ ] Transfert AXFR fonctionnel master → slave
- [ ] Clients DHCP reçoivent les 2 DNS
- [ ] nginx en DMZ avec TLS self-signed
- [ ] Port forward HTTP/HTTPS fonctionne depuis Internet
- [ ] Uptime Kuma déployé avec 6+ moniteurs
- [ ] 5 exercices de validation réussis
- [ ] Score auto-éval /10
