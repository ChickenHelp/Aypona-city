# 🌉 J26 — Projet : Site B + tunnel WireGuard

> **Semaine 4 · Jour 26 · 2h** · Track : Projet final

## 🎯 Objectifs

- Construire Site B (Lyon) dans EVE-NG
- Établir le tunnel WireGuard site-to-site entre les 2 pfSense
- Annoncer les routes inter-sites
- Valider la connectivité de bout en bout

---

## 🏗️ Topologie Site B (simplifiée)

```
                  Internet
                     │
                    WAN (em0)
                ┌─────────┐
                │pfSense-B│  ← Routage inter-VLAN aussi sur pfSense
                │+VLANs   │
                └────┬────┘
                  Trunk
                     │
                ┌────┴────┐
                │SW-ACC-B │
                └─┬──┬──┬─┘
                  │  │  │
                 PC1 PC2 AP (Guest)
                 V20 V30 V99
```

Pas de SW-L3 sur Site B : pfSense fait le routage inter-VLAN (LAN moins chargé qu'à Paris).

---

## 🧪 Construction Site B

### Étape 1 — Préparer le lab (10 min)

- [ ] Soit dans le même lab EVE-NG que Site A, soit dans un nouveau lab `S4-Projet-Site-B`
- [ ] Nodes : pfSense-B, SW-ACC-B, 2-3 VPCS
- [ ] Cloud-WAN partagé avec Site A (pour simuler Internet)

### Étape 2 — Config pfSense-B (30 min)

#### Console initiale
- WAN = em0
- LAN = em1 → 10.0.16.1/24 (provisoire, on va créer des VLANs derrière)
- Pas de DHCP serveur sur LAN brut (on aura un par VLAN ensuite)

#### Création des VLANs via GUI

**Interfaces → Assignments → VLANs → Add**

- VLAN 20 USERS-B : parent = em1, tag = 20
- VLAN 30 MGMT : parent = em1, tag = 30
- VLAN 99 GUEST : parent = em1, tag = 99

#### Assignations

**Interfaces → Assignments → Interface assignments → Add** :

Ajoute 3 nouvelles interfaces pour les 3 VLANs.

Renomme :
- OPT1 → "USERS_B" (VLAN 20)
- OPT2 → "MGMT" (VLAN 30)
- OPT3 → "GUEST" (VLAN 99)

#### Config IP par interface

| Interface | VLAN | IP | DHCP range |
|-----------|------|-----|-----------|
| USERS_B   | 20   | 10.0.16.1/27 | 10.0.16.10-30 |
| MGMT      | 30   | 10.0.16.33/28 | static only |
| GUEST     | 99   | 10.0.16.65/27 | 10.0.16.70-94 |

Active DHCP pour USERS_B et GUEST :

**Services → DHCP Server → USERS_B** :
- Enable
- Range : 10.0.16.10 - 10.0.16.30
- Gateway : 10.0.16.1
- DNS servers : (laisse vide pour utiliser pfSense résolveur)
- Save

Idem GUEST.

#### Règles firewall

Pour USERS_B :
- Default: pass any (LAN classic)

Pour GUEST (bloquer accès aux LAN internes) :
- Pass : GUEST net → ! RFC1918 (Aliases : `RFC1918_internal` = 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16)
- Block : GUEST net → RFC1918_internal

Ou plus simple :
- Block : GUEST net → LAN net + USERS_B net + MGMT net
- Pass : GUEST net → any

### Étape 3 — Config SW-ACC-B (15 min)

```
enable
configure terminal
hostname SW-ACC-B

spanning-tree mode rapid-pvst

vlan 20
 name USERS-B
vlan 30
 name MGMT
vlan 99
 name GUEST

interface Gi0/0
 description To-pfSense-B
 switchport trunk encapsulation dot1q
 switchport mode trunk
 switchport trunk allowed vlan 20,30,99

interface Gi0/1
 switchport mode access
 switchport access vlan 20
 spanning-tree portfast
 spanning-tree bpduguard enable

interface Gi0/2
 switchport mode access
 switchport access vlan 99
 spanning-tree portfast
 spanning-tree bpduguard enable

end
write
```

### Étape 4 — Tests internes Site B (10 min)

- [ ] PC sur VLAN 20 reçoit IP DHCP 10.0.16.X
- [ ] Ping gateway 10.0.16.1 → OK
- [ ] Ping Internet → OK (pfSense NAT)
- [ ] PC GUEST sur VLAN 99 → ne peut pas ping 10.0.16.X (USERS-B) → OK

---

## 🔗 Tunnel WireGuard Site-to-Site

### Étape 5 — Installer WireGuard sur pfSense (les 2 côtés) (20 min)

WireGuard est intégré nativement à pfSense CE depuis 2.7 (sinon plugin).

**System → Package Manager → Available** → WireGuard → Install (sur les 2 pfSense).

### Étape 6 — Générer les clés (10 min)

**VPN → WireGuard → Tunnels → Add Tunnel** (sur pfSense-A) :
- Description : `Tunnel-vers-Site-B`
- Listen Port : `51820`
- Interface Addresses : `10.99.0.1/30`
- (Bouton "Generate") : génère la clé. Note la **public key**.
- Save

Pareil sur pfSense-B :
- Description : `Tunnel-vers-Site-A`
- Listen Port : `51820`
- Interface Addresses : `10.99.0.2/30`
- Generate keys, note la **public key**.

### Étape 7 — Configurer les peers (10 min)

Sur pfSense-A, **VPN → WireGuard → Peers → Add Peer** :
- Tunnel : `Tunnel-vers-Site-B`
- Description : `pfSense-B`
- Endpoint : `<IP-publique-WAN-pfSense-B>:51820`
- Public Key : clé publique de pfSense-B
- Allowed IPs : `10.99.0.2/32, 10.0.16.0/20`
- Keepalive : `25`
- Save

Sur pfSense-B :
- Tunnel : `Tunnel-vers-Site-A`
- Endpoint : `<IP-publique-WAN-pfSense-A>:51820`
- Public Key : pfSense-A
- Allowed IPs : `10.99.0.1/32, 10.0.0.0/20`
- Keepalive : `25`
- Save

### Étape 8 — Assigner l'interface WireGuard (10 min)

**Interfaces → Assignments → Interface assignments → Add** (sur les 2) :
- Sélectionne l'interface tun_wgN (créée par WireGuard)
- Renomme en `WG_INTERSITE`
- Enable
- Description : `WireGuard inter-site`

### Étape 9 — Règles firewall sur l'interface WG (10 min)

Par défaut, l'interface WireGuard n'a aucune règle = tout bloqué.

**Firewall → Rules → WG_INTERSITE → Add** (sur les 2 côtés) :
- Action : Pass
- Source : `Network 10.0.16.0/20` (côté pfSense-A) ou `10.0.0.0/20` (côté pfSense-B)
- Destination : any
- Description : "Allow trafic depuis l'autre site"

**Firewall → Rules → WAN → Add** (sur les 2) :
- Action : Pass
- Protocol : UDP
- Source : the other pfSense's WAN IP
- Destination port : 51820
- Description : "Allow WireGuard"

### Étape 10 — Vérifier le tunnel monte (5 min)

**Status → WireGuard** :
- Tu vois le peer
- Latest handshake : < 2 min = OK ✅
- Transfer : RX et TX > 0 octets

### Étape 11 — Test ping inter-sites (10 min)

Depuis PC USERS Site A (10.0.0.100) :
```
ping 10.0.16.10        # PC USERS Site B
```

- [ ] Réponse OK ✅

Trace pour visualiser le chemin :
```
trace 10.0.16.10
```

- [ ] Tu dois voir 2-3 hops : gateway A → pfSense-A → (tunnel) → pfSense-B → cible B

### Étape 12 — Capture Wireshark sur le tunnel (10 min)

Sur EVE-NG, capture sur l'interface WAN de pfSense-A.

Filtre : `udp.port == 51820`

- [ ] Tu vois des paquets UDP encapsulés (chiffrés) entre les 2 WAN
- [ ] Aucun trafic en clair = bon, le tunnel chiffre

---

## 🏋️ Exercices de validation

1. **Quel subnet pour le tunnel WG inter-site et pourquoi /30 ?**
2. **Que contient l'attribut `Allowed IPs` côté pfSense-A pour le peer pfSense-B ?**
3. **Pourquoi keepalive 25 ?**
4. **Que fait pfSense quand un paquet pour 10.0.16.x arrive sur Site A ?**
5. **Comment savoir si le tunnel est up ?**

<details>
<summary>📋 Solutions</summary>

1. 10.99.0.0/30 (2 IPs utilisables = parfait pour P2P entre 2 firewalls)
2. `10.99.0.2/32` (l'IP du peer dans le tunnel) + `10.0.16.0/20` (le LAN derrière le peer, pour que le routage soit correct côté WG)
3. Maintient le mapping NAT côté pfSense-B s'il est derrière un NAT. Sans ça, après quelques minutes d'inactivité, le tunnel meurt en silence.
4. Selon les Allowed IPs du peer Site B, pfSense-A route ce paquet vers tun_wg0 → encapsulé et envoyé chiffré à l'IP publique de pfSense-B → décapsulé et délivré au LAN B.
5. Status → WireGuard → "Latest handshake" récent (< 2 min) + RX/TX > 0.

</details>

---

## ⚠️ Pièges courants

- **Clés publiques inversées** : tu mets la pub-key de A dans le peer A (au lieu de B). Erreur très courante. Vérifie 2 fois.
- **Allowed IPs trop large** : si tu mets `0.0.0.0/0` chez l'autre, tu redirige TOUT son trafic via le tunnel. Sauf si voulu (full tunnel client), c'est une erreur.
- **WAN firewall ne laisse pas passer UDP/51820** : tunnel ne monte pas. Pense à la règle WAN avant les règles sur l'interface WG.
- **Interface WG pas assignée** : le tunnel monte mais aucune règle ne peut s'appliquer dessus. Tu dois ASSIGNER l'interface dans Interfaces → Assignments.
- **Subnets qui se chevauchent** : si Site A = 10.0.0.0/20 et Site B = 10.0.0.0/20, le tunnel ne sait pas où router. Toujours subnets disjoints.

---

## 📚 Ressources

- **pfSense WireGuard** : https://docs.netgate.com/pfsense/en/latest/vpn/wireguard/
- **Diag** : Status → System Logs → WireGuard

---

## ✅ Checklist finale

- [ ] Site B complet déployé : pfSense-B, SW-ACC-B, PCs
- [ ] 3 VLANs sur pfSense-B (USERS-B, MGMT, GUEST)
- [ ] DHCP fonctionnel sur USERS-B et GUEST
- [ ] Isolation GUEST validée (pas d'accès aux internes)
- [ ] WireGuard installé sur les 2 pfSense
- [ ] Clés générées, peers configurés mutuellement
- [ ] Interface WG assignée et active des 2 côtés
- [ ] Règles firewall WAN (UDP/51820) et WG (allow LAN)
- [ ] Tunnel monté (handshake récent + traffic compteur)
- [ ] Ping cross-site OK (10.0.0.x ↔ 10.0.16.x)
- [ ] Capture Wireshark : UDP/51820 chiffré confirmé
- [ ] 5 exercices de validation réussis
- [ ] Score auto-éval /10
