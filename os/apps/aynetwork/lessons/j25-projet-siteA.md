# 🏢 J25 — Projet : Site A complet

> **Semaine 4 · Jour 25 · 2h** · Track : Projet final

## 🎯 Objectifs

- Construire Site A (Paris) complet dans EVE-NG
- Configurer pfSense-A avec tous les VLANs et règles
- Configurer le switch L3 avec SVIs et routage inter-VLAN
- Valider la connectivité interne avant l'inter-site

---

## 🏗️ Topologie Site A

```
                  Internet
                     │
                    WAN (em0)
                ┌─────────┐
                │pfSense-A│
                │WAN+VLANs│
                └────┬────┘
                  Trunk (em1)
                     │
                ┌────┴────┐
                │SW-L3-A  │  ← Core switch, SVIs, OSPF/static
                │(routage)│
                └─┬──┬──┬─┘
            Trunks│  │  │
                  │  │  │
        ┌─────────┘  │  └─────────┐
        │            │            │
    ┌───┴───┐    ┌───┴───┐    ┌───┴───┐
    │SW-ACC1│    │SW-ACC2│    │SW-DMZ │
    │       │    │       │    │       │
    └──┬──┬─┘    └──┬──┬─┘    └──┬──┬─┘
   PCs    Phones  PCs   AP    Web   Mail
   VLAN20         V40   V99   V100  V100
```

---

## 🧪 Construction du lab

### Étape 1 — Préparer le lab EVE-NG (10 min)

- [ ] Nouveau lab : `S4-Projet-Site-A`
- [ ] Ajoute les nodes :
  - **pfSense-A** (pfSense)
  - **SW-L3-A** (Cisco IOSv L3 si dispo, sinon IOSvL2 + simulation routing)
  - **SW-ACC1**, **SW-ACC2**, **SW-DMZ** (Cisco IOSvL2)
  - **Cloud-WAN** (network device → simulating Internet)
  - 4-6 VPCS pour PCs
  - 2 nodes Debian dans la DMZ (ou VPCS)

### Étape 2 — Câblage (10 min)

- WAN de pfSense → Cloud-WAN
- LAN de pfSense → SW-L3-A (port trunk Gi0/0)
- SW-L3-A → SW-ACC1 (Gi0/1 trunk)
- SW-L3-A → SW-ACC2 (Gi0/2 trunk)
- SW-L3-A → SW-DMZ (Gi0/3 trunk)
- PCs sur SW-ACC1/2 en ports access
- Serveurs DMZ sur SW-DMZ

### Étape 3 — Config pfSense-A (40 min)

Boot pfSense, assigne les interfaces :
- WAN = em0
- LAN = em1 (sera la connexion vers SW-L3-A)

#### Première config (console)

Option 2 → Set interfaces :
- LAN : `10.0.0.254/24` (IP de pfSense, sera la GW de pfSense vers SW-L3-A en 10.0.0.0/24 réservé pour le transit)

Hmm, il faut une zone de transit entre pfSense et le switch L3. Subnet dédié : **10.99.1.0/30**.
- pfSense LAN = 10.99.1.1/30
- SW-L3-A interface vers pfSense = 10.99.1.2/30

#### Via la GUI

- Login `https://10.99.1.1` (depuis un PC interne ou VM avec navigateur connecté au trunk côté Switch)
- Wizard initial : hostname `pfsense-a`, domaine `aypona.lab`, DNS internes

#### Créer les VLAN sur pfSense (si besoin de routage inter-VLAN par pfSense)

Pour ce design, **le routage inter-VLAN est sur SW-L3-A** (perf hardware), pas sur pfSense. Donc :
- pfSense reçoit du trafic depuis SW-L3-A (10.99.1.2)
- pfSense route vers Internet (NAT)
- pfSense gère le tunnel WireGuard vers Site B et road-warrior

#### Routes statiques sur pfSense

**System → Routing → Static Routes → Add** :
- 10.0.0.0/20 → gateway = 10.99.1.2 (SW-L3-A)
- 10.0.16.0/20 → via tunnel WireGuard (configuré en J26)
- 10.0.1.96/27 (VPN WG) → directement attaché (configuré en J26)

#### NAT outbound

Mode : **Hybrid** ou **Manual** pour contrôler.

Ajoute des règles outbound NAT pour tous les subnets internes :
- 10.0.0.0/20 → Interface WAN → translate to WAN address
- 10.0.16.0/20 → idem (le trafic Lyon passe par pfSense-A pour sortir Internet, optionnel — sinon Site B sort directement)
- 10.0.1.96/27 (clients VPN nomades) → idem

#### Règles firewall (LAN interface)

- Pass : LAN net → any (par défaut)

### Étape 4 — Config SW-L3-A (45 min)

```
enable
configure terminal
hostname SW-L3-A

! Activer routage
ip routing
ip cef

! Spanning Tree
spanning-tree mode rapid-pvst
spanning-tree vlan 1-4094 priority 4096    ! Force root

! VLANs
vlan 10
 name SERVERS
vlan 20
 name USERS
vlan 30
 name MGMT
vlan 40
 name VOIP
vlan 99
 name GUEST
vlan 100
 name DMZ
vlan 200
 name VPN_RW

! SVI = gateways des VLANs
interface Vlan10
 ip address 10.0.0.1 255.255.255.224
 no shutdown
exit

interface Vlan20
 ip address 10.0.0.65 255.255.255.192
 no shutdown
exit

interface Vlan30
 ip address 10.0.0.129 255.255.255.240
 no shutdown
exit

interface Vlan40
 ip address 10.0.0.193 255.255.255.192
 no shutdown
exit

interface Vlan99
 ip address 10.0.1.1 255.255.255.224
 no shutdown
exit

interface Vlan100
 ip address 10.0.1.65 255.255.255.248
 no shutdown
exit

interface Vlan200
 ip address 10.0.1.97 255.255.255.224
 no shutdown
exit

! Interface vers pfSense (point-à-point routé)
interface Gi0/0
 description To-pfSense-A
 no switchport
 ip address 10.99.1.2 255.255.255.252
 no shutdown
exit

! Trunks vers SW-ACC1, SW-ACC2, SW-DMZ
interface range Gi0/1 - 3
 switchport trunk encapsulation dot1q
 switchport mode trunk
 switchport trunk allowed vlan 10,20,30,40,99,100,200
 no shutdown
exit

! Route par défaut vers pfSense-A pour Internet
ip route 0.0.0.0 0.0.0.0 10.99.1.1

! Pas de route vers Site B encore (sera ajoutée au J26 quand WG sera up)
! ip route 10.0.16.0 255.255.240.0 10.99.1.1   ! via pfSense qui a la route WG

end
write
```

### Étape 5 — Config SW-ACC1 (USERS + VOIP + MGMT) (15 min)

```
enable
configure terminal
hostname SW-ACC1

spanning-tree mode rapid-pvst

! VLANs (les mêmes que sur le L3)
vlan 20
 name USERS
vlan 30
 name MGMT
vlan 40
 name VOIP
vlan 99
 name GUEST

! Trunk vers SW-L3-A
interface Gi0/1
 switchport trunk encapsulation dot1q
 switchport mode trunk
 switchport trunk allowed vlan 20,30,40,99
exit

! Port access USERS
interface Gi0/2
 switchport mode access
 switchport access vlan 20
 spanning-tree portfast
 spanning-tree bpduguard enable
exit

! Port access VOIP + USERS (téléphone + PC derrière)
interface Gi0/3
 switchport mode access
 switchport access vlan 20
 switchport voice vlan 40
 spanning-tree portfast
 spanning-tree bpduguard enable
exit

! Port GUEST (Wi-Fi AP par exemple)
interface Gi0/4
 switchport mode access
 switchport access vlan 99
exit

end
write
```

### Étape 6 — Config SW-ACC2 et SW-DMZ (10 min)

Similaire à SW-ACC1, mais SW-DMZ n'a qu'un VLAN 100 :

```
hostname SW-DMZ

vlan 100
 name DMZ

interface Gi0/1
 switchport trunk encapsulation dot1q
 switchport mode trunk
 switchport trunk allowed vlan 100

interface range Gi0/2 - 4
 switchport mode access
 switchport access vlan 100
 spanning-tree portfast
 spanning-tree bpduguard enable
```

### Étape 7 — Configurer les PCs et serveurs (15 min)

PC dans VLAN 20 (USERS) :
```
PC-USER1> ip 10.0.0.100/26 10.0.0.65
PC-USER1> save
```

PC dans VLAN 99 (GUEST) :
```
PC-GUEST> ip 10.0.1.10/27 10.0.1.1
PC-GUEST> save
```

Serveur dans VLAN 10 (SERVERS) — VM Debian :
- IP : 10.0.0.10/27
- GW : 10.0.0.1
- DNS : 8.8.8.8 (temporaire, puis sera notre DNS interne en J27)

Serveur dans VLAN 100 (DMZ) — VM Debian :
- IP : 10.0.1.66/29
- GW : 10.0.1.65

### Étape 8 — Tests connectivité (15 min)

- [ ] **Test 1** : PC-USER1 (10.0.0.100) → ping 10.0.0.65 (gateway SVI) → OK
- [ ] **Test 2** : PC-USER1 → ping 10.0.0.1 (SVI VLAN SERVERS) → OK (inter-VLAN routing)
- [ ] **Test 3** : PC-USER1 → ping 10.0.0.10 (serveur interne) → OK
- [ ] **Test 4** : PC-USER1 → ping 8.8.8.8 → OK (NAT pfSense)
- [ ] **Test 5** : PC-GUEST → ping 10.0.0.10 → KO (souhaité — à isoler par ACL en étape suivante)
- [ ] **Test 6** : PC-USER1 → ping 10.0.1.66 (DMZ) → OK (USERS peuvent atteindre DMZ)
- [ ] **Test 7** : Serveur DMZ → ping 10.0.0.10 → KO (souhaité — DMZ ne doit pas atteindre LAN)

### Étape 9 — ACL pour isolation GUEST et DMZ (20 min)

Sur SW-L3-A :

```
! ACL : VLAN GUEST n'a accès qu'à Internet
ip access-list extended GUEST-DENY
 deny ip 10.0.1.0 0.0.0.31 10.0.0.0 0.0.0.255
 deny ip 10.0.1.0 0.0.0.31 10.0.16.0 0.0.15.255
 permit ip any any

interface Vlan99
 ip access-group GUEST-DENY in

! ACL : VLAN DMZ n'a pas accès aux VLANs internes (sauf retours établis)
ip access-list extended DMZ-DENY
 ! Autoriser les retours déjà établis
 permit tcp any any established
 deny ip 10.0.1.64 0.0.0.7 10.0.0.0 0.0.0.255
 deny ip 10.0.1.64 0.0.0.7 10.0.16.0 0.0.15.255
 permit ip any any

interface Vlan100
 ip access-group DMZ-DENY in
```

Retests :
- [ ] PC-GUEST → ping 10.0.0.10 → KO ✅
- [ ] PC-GUEST → ping 8.8.8.8 → OK ✅
- [ ] Serveur DMZ → ping 10.0.0.10 → KO ✅
- [ ] Serveur DMZ → curl 8.8.8.8:443 → OK (sortie permise)
- [ ] PC-USER1 → ping DMZ → OK ✅

### Étape 10 — Port forward sur pfSense pour le web public (10 min)

**Firewall → NAT → Port Forward → Add** :
- Interface : WAN
- Protocol : TCP
- Destination : WAN address
- Destination port : HTTP, HTTPS
- Redirect target IP : 10.0.1.66 (serveur DMZ web)
- Redirect target port : HTTP, HTTPS

→ Internet peut joindre le serveur DMZ web sur l'IP publique de pfSense.

### Étape 11 — Snapshot et documentation (10 min)

- [ ] Sauvegarde le lab dans EVE-NG (icône "Save")
- [ ] Export des configs : sur chaque équipement, `show running-config`, copie dans Obsidian
- [ ] Pour la VM Debian, snapshot VMware "Debian-J25-Site-A-ready"

---

## 🏋️ Exercices de validation

1. **Pourquoi un sous-réseau de transit /30 entre pfSense et SW-L3 ?**
2. **Que se passe-t-il si on retire l'ACL GUEST-DENY ?**
3. **Pourquoi `permit tcp any any established` dans DMZ-DENY ?**
4. **Pourquoi SW-L3 force la priorité STP à 4096 ?**
5. **Que se passe-t-il si on oublie `ip routing` sur SW-L3 ?**

<details>
<summary>📋 Solutions</summary>

1. Subnet point-à-point minimal (2 IPs utilisables) pour le routage entre les 2 équipements. Économise l'espace d'adressage, design propre.
2. Le Wi-Fi invité peut joindre les LANs internes. **Faille majeure.**
3. Permet aux retours TCP des connexions initiées depuis le LAN (ex: web user qui consulte le serveur DMZ) de passer. Sans ça, le firewall L3 bloquerait les réponses.
4. Pour qu'il soit le **root bridge STP**, garantissant un design d'arbre prévisible et performant (chemins optimaux passent par lui).
5. SW-L3 reste un switch L2 — aucun routage inter-VLAN ne fonctionne. Symptôme : PC dans VLAN 20 ne peut pas joindre VLAN 10.

</details>

---

## ⚠️ Pièges courants

- **VLAN allowed sur trunk manquant** : un VLAN configuré mais pas dans `switchport trunk allowed vlan X` ne passe pas. Côté SVI tu vois la SVI up, mais les paquets ne traversent pas.
- **NAT outbound oublié sur pfSense** : LAN voit la gateway, mais pas Internet. Symptôme : ping interne OK, ping Internet KO.
- **ACL dans le mauvais sens** : `ip access-group X in` vs `out`. Tu peux bloquer les retours sans le vouloir. Réfléchis bien à la direction du flux.
- **PortFast/BPDU Guard sur un trunk** : panique STP. Toujours uniquement sur access vers PC final.
- **Routes manquantes sur pfSense** : pfSense connaît son LAN directly connected mais pas les autres VLANs derrière SW-L3. Sans la route statique 10.0.0.0/20 → 10.99.1.2, le retour ne marche pas.

---

## 📚 Ressources

- **Cisco IOS L3 SVI** : doc Cisco officielle
- **pfSense routing** : https://docs.netgate.com/pfsense/en/latest/routing/

---

## ✅ Checklist finale

- [ ] Site A complet déployé dans EVE-NG
- [ ] pfSense-A configuré : WAN, LAN (10.99.1.1/30), NAT outbound
- [ ] SW-L3-A : routage activé, 7 SVIs, trunks
- [ ] SW-ACC1, SW-ACC2, SW-DMZ : VLANs + ports access
- [ ] PCs et serveurs configurés avec bonnes IPs/GW
- [ ] Tests inter-VLAN validés (USERS ↔ SERVERS ↔ DMZ)
- [ ] ACL GUEST-DENY et DMZ-DENY appliquées
- [ ] NAT + port forward HTTP/HTTPS vers serveur DMZ
- [ ] Configs exportées dans Obsidian
- [ ] Snapshot des VMs
- [ ] Lab EVE-NG sauvegardé
- [ ] 5 exercices de validation réussis
- [ ] Score auto-éval /10
