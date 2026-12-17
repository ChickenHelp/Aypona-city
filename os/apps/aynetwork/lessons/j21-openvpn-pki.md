# 🗝️ J21 — OpenVPN & PKI easy-rsa

> **Semaine 3 · Jour 21 (dimanche) · 4h** · Track : Réseau · OFF dès 18h

## 🎯 Objectifs

- Comprendre l'architecture PKI (CA, certificats, clés)
- Mettre en place une mini PKI avec easy-rsa
- Configurer un serveur OpenVPN avec auth par certificats
- Distribuer un fichier .ovpn unifié à un client

---

## 📖 Théorie

### OpenVPN, c'est quoi ?

**OpenVPN** = solution VPN open source historique, basée sur SSL/TLS. Depuis 2001, encore très utilisée.

Comparé aux alternatives :
- vs **IPsec** : plus simple à configurer côté client, traverse mieux les NAT (UDP/TCP)
- vs **WireGuard** : plus mature, plus de features (LDAP, 2FA, push routes…), mais plus lourd et plus lent

Cas d'usage typique :
- Remote access pour télétravailleurs (le plus courant)
- Site-to-site (possible mais IPsec/WireGuard plus utilisés)
- Solutions SaaS comme NordVPN/ProtonVPN reposent souvent dessus

### TCP ou UDP ?

OpenVPN supporte les deux :
- **UDP** (recommandé par défaut) : plus rapide, pas de "TCP over TCP" qui dégrade les perfs
- **TCP** : utile quand UDP est bloqué par un firewall (port 443/TCP = passe partout, déguisé en HTTPS)

### PKI (Public Key Infrastructure)

OpenVPN utilise des **certificats X.509** pour authentifier mutuellement client et serveur.

Composants d'une PKI :
- **CA (Certificate Authority)** : l'autorité de confiance qui signe les certificats. Elle a sa propre clé privée + un certif auto-signé (root)
- **Server certificate** : pour le serveur OpenVPN, signé par la CA
- **Client certificates** : un par client, signés par la CA
- **CRL (Certificate Revocation List)** : liste des certifs révoqués (employé qui part, clé compromise…)
- **DH parameters** : paramètres Diffie-Hellman pour PFS
- **TLS-Auth key** (ta.key) : clé HMAC additionnelle pour bloquer les scans/DoS

### Flow d'auth OpenVPN

1. Le client envoie son certificat
2. Le serveur vérifie qu'il est signé par sa CA + pas révoqué (CRL)
3. Le serveur envoie son propre certificat
4. Le client vérifie qu'il est signé par sa CA
5. Handshake TLS standard pour échanger les clés de session
6. Tunnel établi

### easy-rsa : la PKI simplifiée

**easy-rsa** = scripts shell pour gérer une PKI rapidement. Maintenu par OpenVPN project.

Commandes principales :
```bash
./easyrsa init-pki
./easyrsa build-ca
./easyrsa gen-dh
./easyrsa build-server-full server nopass
./easyrsa build-client-full client1 nopass
./easyrsa revoke client1
./easyrsa gen-crl
```

### Modes de routage

#### tun (routed) vs tap (bridged)

- **tun** : niveau L3 (IP). Le client reçoit une IP de la subnet VPN, le serveur route les paquets. **Standard.**
- **tap** : niveau L2 (Ethernet). Le client est dans le même broadcast domain que le LAN distant (bridge). Cas d'usage rare : besoin de protocoles non-IP (rare).

→ Toujours **tun** sauf cas spécifique.

### Push directives (server → client)

Le serveur peut "pousser" de la config au client à la connexion :
```
push "redirect-gateway def1 bypass-dhcp"   # Tout le trafic via VPN
push "dhcp-option DNS 192.168.10.10"       # DNS interne
push "route 192.168.10.0 255.255.255.0"    # Route vers le LAN
```

---

## 🧪 Lab — OpenVPN sur Debian avec easy-rsa

### Topologie cible

```
Internet                   LAN
   │                        │
   │                  192.168.10.0/24
   │                        │
   ▼                        │
 Toi (Mac)              Debian server
   ←── tunnel OVPN ───→  (joue le rôle hub)
                            │
                            │ IP routée pour VPN: 10.8.0.0/24
                            ▼
                       Client reçoit 10.8.0.6, par ex.
```

### Partie 1 — Setup PKI avec easy-rsa (45 min)

#### Étape 1 — Installer (5 min)

Sur ta VM Debian :
```bash
sudo apt update
sudo apt install -y openvpn easy-rsa
```

#### Étape 2 — Préparer easy-rsa (10 min)

```bash
mkdir -p ~/easy-rsa
cp -r /usr/share/easy-rsa/* ~/easy-rsa/
cd ~/easy-rsa

# Édite vars (renommé en vars.example dans certaines versions)
cp vars.example vars 2>/dev/null || nano vars
```

Modifie `vars` pour les valeurs par défaut :
```
set_var EASYRSA_REQ_COUNTRY    "FR"
set_var EASYRSA_REQ_PROVINCE   "IDF"
set_var EASYRSA_REQ_CITY       "Paris"
set_var EASYRSA_REQ_ORG        "Aypona Lab"
set_var EASYRSA_REQ_EMAIL      "jed@aypona.lab"
set_var EASYRSA_REQ_OU         "Lab"
set_var EASYRSA_ALGO           "ec"
set_var EASYRSA_DIGEST         "sha512"
set_var EASYRSA_KEY_SIZE       2048
set_var EASYRSA_CA_EXPIRE      3650
set_var EASYRSA_CERT_EXPIRE    825
```

#### Étape 3 — Initialiser la PKI (5 min)

```bash
cd ~/easy-rsa
./easyrsa init-pki
```

Cela crée le dossier `pki/`.

#### Étape 4 — Créer la CA (10 min)

```bash
./easyrsa build-ca nopass
```

`nopass` = sans passphrase sur la clé CA. **En lab uniquement** — en prod, mets une passphrase pour protéger la CA.

À la demande de Common Name, tape par ex. `Aypona-Lab-CA`.

Vérifie :
```bash
ls -la pki/ca.crt pki/private/ca.key
```

#### Étape 5 — Générer le certificat serveur (5 min)

```bash
./easyrsa --batch build-server-full server nopass
```

Cela génère :
- `pki/private/server.key` (clé privée serveur, ne JAMAIS partager)
- `pki/issued/server.crt` (certif serveur signé par la CA)

#### Étape 6 — Générer la CRL (2 min)

```bash
./easyrsa gen-crl
```

Crée `pki/crl.pem`. À régénérer après chaque révocation.

#### Étape 7 — Générer la TLS-Auth key (2 min)

```bash
openvpn --genkey secret pki/ta.key
```

Cette clé sera partagée par le serveur et tous les clients (HMAC).

#### Étape 8 — Générer 1 certificat client (5 min)

```bash
./easyrsa --batch build-client-full mac-jed nopass
```

Génère :
- `pki/private/mac-jed.key`
- `pki/issued/mac-jed.crt`

### Partie 2 — Configurer le serveur OpenVPN (45 min)

#### Étape 1 — Copier les fichiers nécessaires (5 min)

```bash
sudo cp ~/easy-rsa/pki/ca.crt /etc/openvpn/server/
sudo cp ~/easy-rsa/pki/issued/server.crt /etc/openvpn/server/
sudo cp ~/easy-rsa/pki/private/server.key /etc/openvpn/server/
sudo cp ~/easy-rsa/pki/crl.pem /etc/openvpn/server/
sudo cp ~/easy-rsa/pki/ta.key /etc/openvpn/server/
sudo chmod 600 /etc/openvpn/server/server.key
```

#### Étape 2 — Créer la config serveur (15 min)

`/etc/openvpn/server/server.conf` :

```
port 1194
proto udp
dev tun

# Certificats
ca ca.crt
cert server.crt
key server.key
crl-verify crl.pem
tls-auth ta.key 0
dh none                          # Si tu n'as pas généré de DH, OK avec EC
ecdh-curve secp384r1

# Subnet VPN
server 10.8.0.0 255.255.255.0

# Push au client
push "route 192.168.10.0 255.255.255.0"
push "dhcp-option DNS 192.168.10.10"

# Si tu veux router TOUT le trafic du client via VPN :
# push "redirect-gateway def1 bypass-dhcp"

# Sécurité moderne
auth SHA256
cipher AES-256-GCM
ncp-ciphers AES-256-GCM:AES-128-GCM
tls-version-min 1.2
remote-cert-tls client

# Performance
keepalive 10 120
persist-key
persist-tun
user nobody
group nogroup

# Logs
status /var/log/openvpn-status.log
log-append /var/log/openvpn.log
verb 3
```

#### Étape 3 — Activer IP forwarding (5 min)

```bash
sudo nano /etc/sysctl.conf
# Décommenter : net.ipv4.ip_forward=1

sudo sysctl -p
```

#### Étape 4 — Ouvrir le firewall (5 min)

Si nftables / iptables actifs, ajoute :
```bash
# Autoriser UDP 1194
sudo nft add rule inet filter input udp dport 1194 accept

# Autoriser le forwarding VPN
sudo nft add rule inet filter forward iifname tun0 accept
sudo nft add rule inet filter forward oifname tun0 accept

# NAT (masquerade) pour que les clients VPN sortent sur le LAN avec l'IP du serveur
sudo nft -f /etc/nftables.conf  # ou ajoute une table nat
```

Configuration nftables minimale pour NAT :
```nft
table inet nat {
    chain postrouting {
        type nat hook postrouting priority srcnat;
        oifname "eth0" ip saddr 10.8.0.0/24 masquerade
    }
}
```

#### Étape 5 — Démarrer (5 min)

```bash
sudo systemctl enable openvpn-server@server
sudo systemctl start openvpn-server@server
sudo systemctl status openvpn-server@server
```

Vérifier les logs :
```bash
sudo journalctl -u openvpn-server@server -f
```

Doit afficher : `Initialization Sequence Completed`

#### Étape 6 — Vérifier que tun0 est up (5 min)

```bash
ip a show tun0
```

Doit montrer `10.8.0.1/24`.

### Partie 3 — Créer un fichier client unifié (.ovpn) (30 min)

Le fichier `.ovpn` peut embarquer tous les certifs/clés en un seul fichier, super pratique à distribuer.

#### Étape 1 — Template

Crée `/etc/openvpn/server/client-template.ovpn` (ou n'importe où, c'est juste pour générer) :

```
client
dev tun
proto udp
remote <IP-publique-serveur> 1194

resolv-retry infinite
nobind
persist-key
persist-tun

remote-cert-tls server
auth SHA256
cipher AES-256-GCM

key-direction 1

verb 3

<ca>
# ICI ON COLLERA ca.crt
</ca>
<cert>
# ICI ON COLLERA mac-jed.crt
</cert>
<key>
# ICI ON COLLERA mac-jed.key
</key>
<tls-auth>
# ICI ON COLLERA ta.key
</tls-auth>
```

#### Étape 2 — Script qui génère le .ovpn

`~/gen-client-config.sh` :

```bash
#!/bin/bash
CLIENT=$1
EASY_RSA=~/easy-rsa
OUTPUT=~/${CLIENT}.ovpn

if [ -z "$CLIENT" ]; then
    echo "Usage: $0 <client-name>"
    exit 1
fi

cat > $OUTPUT << EOF
client
dev tun
proto udp
remote VOTRE.IP.PUBLIQUE 1194
resolv-retry infinite
nobind
persist-key
persist-tun
remote-cert-tls server
auth SHA256
cipher AES-256-GCM
key-direction 1
verb 3

<ca>
$(cat $EASY_RSA/pki/ca.crt)
</ca>
<cert>
$(cat $EASY_RSA/pki/issued/$CLIENT.crt | sed -n '/BEGIN CERTIFICATE/,/END CERTIFICATE/p')
</cert>
<key>
$(cat $EASY_RSA/pki/private/$CLIENT.key)
</key>
<tls-auth>
$(cat $EASY_RSA/pki/ta.key)
</tls-auth>
EOF

echo "Generated: $OUTPUT"
```

```bash
chmod +x ~/gen-client-config.sh
~/gen-client-config.sh mac-jed
```

⚠️ Remplace `VOTRE.IP.PUBLIQUE` par l'IP réelle du serveur dans le script.

#### Étape 3 — Récupérer le fichier sur ton Mac

```bash
# Sur ton Mac
scp jed@<IP-debian>:~/mac-jed.ovpn ~/Downloads/
```

### Partie 4 — Tester depuis ton Mac (20 min)

Installe Tunnelblick ou OpenVPN Connect sur Mac :
- https://tunnelblick.net/ (gratuit, communautaire)
- Ou OpenVPN Connect (officiel)

Importe `mac-jed.ovpn` → Connecte.

Tests :
```bash
# Vérifier ton IP VPN
ifconfig utun0    # Mac
# Tu dois avoir 10.8.0.X

# Ping le serveur
ping 10.8.0.1

# Ping le LAN distant
ping 192.168.10.10
```

- [ ] Connexion OK ✅

### Partie 5 — Révocation (15 min)

Simule la perte d'un laptop : il faut révoquer le certif.

```bash
cd ~/easy-rsa
./easyrsa revoke mac-jed
./easyrsa gen-crl
sudo cp pki/crl.pem /etc/openvpn/server/
sudo systemctl restart openvpn-server@server
```

À la prochaine tentative de connexion avec ce certif → refus.

---

## 🏋️ Exercices de validation

1. **Qu'est-ce qu'une PKI ?**
2. **À quoi sert la CRL ?**
3. **Différence tun vs tap ?**
4. **Pourquoi UDP préféré à TCP pour OpenVPN ?**
5. **À quoi sert tls-auth (ta.key) ?**
6. **Comment révoquer un certificat client ?**
7. **Comment forcer tout le trafic à passer par le VPN ?**

<details>
<summary>📋 Solutions</summary>

1. Public Key Infrastructure : ensemble de composants (CA, certificats, CRL) pour gérer la confiance par crypto asymétrique
2. Certificate Revocation List : liste des certificats révoqués que le serveur consulte avant d'accepter une connexion
3. tun = routage L3 (IP). tap = bridging L2 (Ethernet). Tun standard pour la plupart des cas.
4. UDP évite "TCP over TCP" : si un paquet TCP est perdu dans le tunnel, TCP retransmet, mais TCP externe retransmet aussi → effondrement des perfs. UDP "let it fail" est meilleur pour un tunnel.
5. HMAC additionnel sur chaque paquet TLS. Bloque les scans/connexion sans la clé → réduit la surface d'attaque (l'attaquant ne peut même pas démarrer la négociation TLS).
6. `./easyrsa revoke <client>` + `gen-crl` + copier la nouvelle crl.pem + restart OpenVPN
7. `push "redirect-gateway def1 bypass-dhcp"` côté serveur

</details>

---

## ⚠️ Pièges courants

- **Oublier de copier la nouvelle CRL** après une révocation : le serveur continue d'accepter le certif révoqué
- **dh.pem vs ecdh-curve** : si tu utilises `EASYRSA_ALGO="ec"`, tu n'as pas besoin de `gen-dh` mais d'`ecdh-curve` dans la config
- **MTU et tunnel** : si MTU pas adapté, le tunnel marche pour ping mais pas pour les transferts gros (HTTPS qui hang). Ajoute `tun-mtu 1500` puis `mssfix` si besoin.
- **`user nobody` / `group nogroup`** : sur certaines distros le groupe est `nobody` aussi. Ajuste sinon le service crashe au démarrage.
- **Firewall qui bloque UDP/1194** : pas seulement sur le serveur, aussi le firewall amont (box, NAT). Forward UDP/1194 vers le serveur.
- **Date/heure** : si l'horloge du serveur est désync, les certifs paraissent invalides. Active NTP.
- **CN du certif client identique** : 2 clients avec le même CN cassent le serveur. Toujours noms uniques.

---

## 📚 Ressources

- **Doc officielle** : https://openvpn.net/community-resources/
- **easy-rsa doc** : https://github.com/OpenVPN/easy-rsa
- **Lecture FR** : it-connect.fr → "OpenVPN PKI easy-rsa"
- **Comparaison VPN** : https://www.wireguard.com/papers/wireguard.pdf

---

## ✅ Checklist finale Semaine 3

- [ ] PKI initialisée avec easy-rsa
- [ ] CA créée et certifs serveur générés
- [ ] OpenVPN serveur démarré (`Initialization Sequence Completed`)
- [ ] tun0 monté avec IP 10.8.0.1
- [ ] Firewall / NAT configurés pour le VPN
- [ ] Fichier .ovpn généré et exporté
- [ ] Connexion réussie depuis ton Mac via Tunnelblick
- [ ] Ping vers LAN distant fonctionnel
- [ ] Révocation testée
- [ ] 7 exercices de validation réussis
- [ ] Score auto-éval Semaine 3 /10

🎉 **Semaine 3 terminée.** Tu sais maintenant déployer 3 types de VPN : IPsec, WireGuard, OpenVPN. Tu comprends les tradeoffs et choisis selon le cas d'usage.

🛑 **18h dimanche → OFF total. Reviens lundi 21h pour la Semaine 4 (Linux services + Projet final).**
