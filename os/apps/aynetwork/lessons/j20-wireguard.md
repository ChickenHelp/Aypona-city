# ⚡ J20 — WireGuard : site-to-site + road-warrior

> **Semaine 3 · Jour 20 (samedi) · 4h** · Track : Réseau

## 🎯 Objectifs

- Comprendre la simplicité de WireGuard vs IPsec/OpenVPN
- Configurer un tunnel site-to-site WireGuard
- Configurer un mode road-warrior pour utilisateurs mobiles
- Maîtriser les peers, les clés publiques, le keepalive

---

## 📖 Théorie

### WireGuard, c'est quoi ?

**WireGuard** = VPN moderne (2016, dans le kernel Linux depuis 5.6). Conçu pour être **simple, rapide, sécurisé**.

Comparé à IPsec/OpenVPN :

| | WireGuard | IPsec | OpenVPN |
|---|-----------|-------|---------|
| Lignes de code | **~4000** | ~400 000 | ~70 000 |
| Algos crypto | 1 set fixe (moderne) | Configurables | Configurables |
| Vitesse | **🚀** | Rapide | Plus lent |
| Mobile-friendly | ✅ Excellent (roaming auto) | Moyen | Bon |
| In kernel | ✅ (Linux 5.6+) | ✅ | ❌ Userland |
| Standard IETF | Non (mais largement adopté) | RFC | Non |

### Cryptographie WireGuard

WireGuard utilise **un seul** ensemble d'algorithmes :
- **Curve25519** pour l'échange de clés (DH)
- **ChaCha20** pour le chiffrement
- **Poly1305** pour l'authentification
- **BLAKE2s** pour le hashing
- **SipHash24** pour les tables de hash
- **HKDF** pour la dérivation de clés

Pas de négociation = pas de "downgrade attack", pas de mauvaise config crypto possible.

### Concept "peer-to-peer"

WireGuard ne distingue pas client/serveur. Chaque endpoint = un **peer** identifié par sa **clé publique**.

Chaque peer :
- Génère un couple (clé privée, clé publique)
- Connaît la clé publique des autres peers
- Définit pour chaque peer : son IP, son endpoint, ses subnets autorisés

C'est **mutuellement authentifié** par construction.

### Notion clé : AllowedIPs

C'est la liste de **subnets** que ce peer est autorisé à atteindre via WireGuard. Sert à 2 choses :
1. **Routing** : "pour atteindre X, envoie au peer Y"
2. **Authorization** : "le peer Y n'a le droit d'envoyer que des paquets dont la source est dans X"

Plus restrictif que IPsec → c'est sain.

### Mode site-to-site vs road-warrior

- **Site-to-site** : 2 peers, chacun étant une box / un firewall qui route un LAN
- **Road-warrior** : 1 peer "hub" + N peers mobiles (laptop, smartphone) qui se connectent depuis n'importe où

WireGuard fait les deux **avec la même syntaxe** — pas comme OpenVPN qui a une config serveur très différente d'un client.

### Persistent KeepAlive

WireGuard est silencieux par défaut (pas de paquets si pas de trafic). Mais derrière un NAT, le mapping NAT expire après quelques minutes d'inactivité → tunnel cassé silencieusement.

Solution : `PersistentKeepalive = 25` (envoyer un paquet toutes les 25s).

### Format de config

`/etc/wireguard/wg0.conf` :

```
[Interface]
PrivateKey = <ta clé privée>
Address = 10.10.10.1/24
ListenPort = 51820

[Peer]
PublicKey = <clé publique du peer>
AllowedIPs = 10.10.10.2/32, 192.168.20.0/24
Endpoint = 203.0.113.50:51820
PersistentKeepalive = 25
```

---

## 🧪 Lab — Partie 1 : Site-to-site WireGuard entre 2 Debian

### Topologie

```
       Site A                                    Site B
   ┌─────────────┐                          ┌─────────────┐
   │ LAN-A       │                          │ LAN-B       │
   │ 192.168.10.0/24                        │ 192.168.20.0/24
   └──────┬──────┘                          └──────┬──────┘
          │                                        │
   ┌──────┴──────┐    Internet simulé       ┌──────┴──────┐
   │  Debian-A   │═════════════════════════│  Debian-B   │
   │ eth0 WAN:   │   WG tunnel 10.99.99.0/30│ eth0 WAN:   │
   │ 203.0.113.1 │   .1                  .2 │ 203.0.113.2 │
   │ eth1 LAN:   │                          │ eth1 LAN:   │
   │ 192.168.10.1│                          │ 192.168.20.1│
   └─────────────┘                          └─────────────┘
```

### Étape 1 — Installer WireGuard sur les 2 Debian (5 min)

Sur **les deux** :
```bash
sudo apt update
sudo apt install -y wireguard wireguard-tools
```

### Étape 2 — Générer les clés (10 min)

Sur Debian-A :
```bash
cd /etc/wireguard
sudo umask 077
wg genkey | sudo tee privatekey-A | wg pubkey | sudo tee publickey-A
sudo cat privatekey-A
sudo cat publickey-A
```

Note les 2 clés (private = secret, public = à partager).

Pareil sur Debian-B :
```bash
cd /etc/wireguard
sudo umask 077
wg genkey | sudo tee privatekey-B | wg pubkey | sudo tee publickey-B
```

### Étape 3 — Config Debian-A (10 min)

`/etc/wireguard/wg0.conf` :

```
[Interface]
PrivateKey = <contenu de privatekey-A>
Address = 10.99.99.1/30
ListenPort = 51820

# Active le routage IP au démarrage
PostUp = sysctl -w net.ipv4.ip_forward=1; iptables -A FORWARD -i wg0 -j ACCEPT
PostDown = iptables -D FORWARD -i wg0 -j ACCEPT

[Peer]
PublicKey = <contenu de publickey-B>
AllowedIPs = 10.99.99.2/32, 192.168.20.0/24
Endpoint = 203.0.113.2:51820
PersistentKeepalive = 25
```

### Étape 4 — Config Debian-B (5 min)

`/etc/wireguard/wg0.conf` :

```
[Interface]
PrivateKey = <privatekey-B>
Address = 10.99.99.2/30
ListenPort = 51820

PostUp = sysctl -w net.ipv4.ip_forward=1; iptables -A FORWARD -i wg0 -j ACCEPT
PostDown = iptables -D FORWARD -i wg0 -j ACCEPT

[Peer]
PublicKey = <publickey-A>
AllowedIPs = 10.99.99.1/32, 192.168.10.0/24
Endpoint = 203.0.113.1:51820
PersistentKeepalive = 25
```

### Étape 5 — Démarrer (5 min)

Sur les 2 :
```bash
# Démarrer le tunnel
sudo wg-quick up wg0

# Vérifier
sudo wg show

# Activer au boot
sudo systemctl enable wg-quick@wg0
```

### Étape 6 — Tests (15 min)

Depuis Debian-A :
```bash
# Pinger l'IP WG du peer
ping 10.99.99.2

# Pinger le LAN du peer
ping 192.168.20.1
```

- [ ] Les 2 fonctionnent ✅

Depuis un PC sur LAN-A : ping un PC sur LAN-B → doit marcher.

⚠️ Si ça ne marche pas : vérifie qu'IP forwarding est actif :
```bash
sudo sysctl net.ipv4.ip_forward
# Doit afficher 1
```

Permanent :
```bash
sudo nano /etc/sysctl.conf
# Décommenter : net.ipv4.ip_forward=1
sudo sysctl -p
```

### Étape 7 — Stats WireGuard (5 min)

```bash
sudo wg show

# Tu vois :
# - peer (clé publique)
# - endpoint
# - allowed ips
# - latest handshake (doit être < 2min)
# - transfer (octets in/out)
```

### Étape 8 — Capture Wireshark (10 min)

Sur le lien WAN, filtre `udp.port == 51820`.

Tu vois des paquets UDP chiffrés. Aucun contenu lisible = succès.

---

## 🧪 Lab — Partie 2 : Road-warrior (laptop → site)

### Architecture

```
   Toi sur le road
   (Mac)
        │
        │ WG tunnel (via Internet)
        │
   ┌────┴────┐
   │ Debian-A│ ← serveur "hub"
   │  + LAN  │
   └─────────┘
        │
   Tu accèdes au LAN distant comme si tu étais physiquement dessus
```

### Étape 1 — Côté serveur (Debian-A) : ajouter un peer (15 min)

Sur Debian-A, génère une clé pour le client mobile :
```bash
cd /etc/wireguard
wg genkey | tee privatekey-client-mac | wg pubkey | tee publickey-client-mac
```

Édite `/etc/wireguard/wg0.conf`, ajoute en bas :

```
[Peer]
# Mac de Jed
PublicKey = <publickey-client-mac>
AllowedIPs = 10.99.99.10/32
```

Recharge :
```bash
sudo wg-quick down wg0 && sudo wg-quick up wg0
```

Ou plus propre :
```bash
sudo wg syncconf wg0 <(wg-quick strip wg0)
```

### Étape 2 — Côté client (ton Mac) (15 min)

Installe WireGuard :
- App Store → "WireGuard"
- Ou : `brew install --cask wireguard-tools`

Crée une config `mac-perso.conf` :
```
[Interface]
PrivateKey = <privatekey-client-mac>
Address = 10.99.99.10/32
DNS = 192.168.10.10                # Si tu as un DNS sur le LAN

[Peer]
PublicKey = <publickey-A>           # Clé publique du serveur
AllowedIPs = 10.99.99.0/24, 192.168.10.0/24
Endpoint = 203.0.113.1:51820
PersistentKeepalive = 25
```

⚠️ Si tu veux que **tout** ton trafic Internet passe par le VPN :
```
AllowedIPs = 0.0.0.0/0, ::/0
```

Si tu veux **split-tunnel** (juste le LAN distant via VPN) :
```
AllowedIPs = 192.168.10.0/24
```

### Étape 3 — Importer dans WireGuard app Mac (5 min)

- Ouvre l'app WireGuard
- Add Tunnel → Import from file
- Importe `mac-perso.conf`
- Active (toggle)

### Étape 4 — Tester (10 min)

```bash
# Depuis ton Mac
ping 10.99.99.1            # IP WG du serveur
ping 192.168.10.1          # Gateway LAN distant
ping 192.168.10.20         # Un serveur du LAN distant
```

- [ ] Connexion vers le LAN distant comme si tu y étais ✅

### Étape 5 — QR code pour smartphone (5 min)

Si tu veux mettre WireGuard sur ton iPhone :

```bash
sudo apt install qrencode
qrencode -t ansiutf8 < /etc/wireguard/mac-perso.conf
```

QR code dans le terminal → scan avec l'app WireGuard iOS → tunnel direct.

⚠️ **Attention** : la config contient ta clé privée. Ne partage pas le QR code.

### Étape 6 — Multi-clients (15 min)

Pour ajouter plus de clients (ton iPhone, un collègue…), répète l'étape 1 et ajoute un nouveau `[Peer]` à la config serveur, avec une IP WG différente (10.99.99.11, 10.99.99.12…).

```
[Peer]
# iPhone Jed
PublicKey = <pub-iphone>
AllowedIPs = 10.99.99.11/32

[Peer]
# Laptop collègue
PublicKey = <pub-collegue>
AllowedIPs = 10.99.99.12/32
```

### Étape 7 — Logs et diagnostic (10 min)

```bash
# État détaillé
sudo wg show wg0

# Logs kernel
sudo dmesg | grep -i wireguard

# journalctl
sudo journalctl -u wg-quick@wg0
```

---

## 🏋️ Exercices de validation

1. **Quelle courbe elliptique utilise WireGuard ?**
2. **Que signifie AllowedIPs ?**
3. **Pourquoi le PersistentKeepalive ?**
4. **Différence configuration site-to-site vs road-warrior ?**
5. **Comment ajouter un nouveau client ?**
6. **WireGuard nécessite-t-il IP forwarding pour le site-to-site ?**
7. **Quel port UDP utilise WireGuard par défaut ?**

<details>
<summary>📋 Solutions</summary>

1. Curve25519
2. (1) Subnets que ce peer est autorisé à envoyer comme source. (2) Subnets pour lesquels le trafic est routé vers ce peer.
3. Maintient le mapping NAT actif quand le tunnel est silencieux. Sans ça, en mobile, le tunnel meurt après quelques minutes d'inactivité.
4. **Aucune** côté config. Même syntaxe. La seule différence est la nature des Endpoints (fixes vs nomades) et les AllowedIPs (réseaux fixes vs IP unique).
5. Générer une clé, ajouter un bloc `[Peer]` au serveur avec sa clé pub + AllowedIPs unique, déployer la config au client. Pas besoin de redémarrer (`wg syncconf`).
6. Oui, pour router entre les LANs : `net.ipv4.ip_forward=1`. Pas nécessaire pour un host-to-host.
7. 51820 par défaut, mais configurable.

</details>

---

## ⚠️ Pièges courants

- **PrivateKey copiée avec espaces** : la clé doit être strictement la sortie de `wg genkey`. Éditeur qui ajoute des espaces = échec silencieux.
- **AllowedIPs trop large côté client** : si tu mets `0.0.0.0/0` chez tous tes clients, ils sortent tous sur Internet via le tunnel → ton serveur devient un proxy. Si c'est pas voulu, mets juste le subnet du LAN distant.
- **Subnet WG identique au LAN** : si LAN = 192.168.10.0/24 et WG = 192.168.10.0/24 → conflit. Choisis un subnet WG inutilisé (ex: 10.99.99.0/24).
- **IP forwarding désactivé** : tunnel monté mais ping LAN distant échoue. `sysctl net.ipv4.ip_forward=1` permanent dans `/etc/sysctl.conf`.
- **Firewall qui drop UDP/51820** : tunnel ne s'établit pas. Ouvre le port sur les firewalls intermédiaires.
- **NAT mismatch** : derrière un NAT trop strict (CGN, 4G), parfois le tunnel ne traverse pas. Solution : utiliser le côté avec l'IP publique comme "serveur" et l'autre comme client + keepalive.
- **`wg-quick` vs `systemctl`** : ne pas faire les deux en concurrence. Soit `wg-quick up wg0`, soit `systemctl start wg-quick@wg0`.

---

## 📚 Ressources

- **Site officiel** : https://www.wireguard.com/
- **Quick start** : https://www.wireguard.com/quickstart/
- **Lecture FR** : it-connect.fr → "WireGuard"
- **Apps mobiles** : iOS, Android, macOS, Windows, Linux — toutes officielles
- **pfSense WireGuard** : disponible depuis pfSense 2.7 (Plus) ou plugin (CE)

---

## ✅ Checklist finale

- [ ] WireGuard installé sur 2 Debian
- [ ] Clés générées et placées dans /etc/wireguard/
- [ ] Site-to-site fonctionnel (LAN-A ↔ LAN-B via tunnel)
- [ ] `sudo wg show` montre le handshake et le trafic
- [ ] Road-warrior : ton Mac se connecte au LAN distant
- [ ] Bonus : QR code pour smartphone testé
- [ ] IP forwarding activé et persistant
- [ ] Capture Wireshark : UDP/51820 chiffré confirmé
- [ ] 7 exercices de validation réussis
- [ ] Score auto-éval /10
