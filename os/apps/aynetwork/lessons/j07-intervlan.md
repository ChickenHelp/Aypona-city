# 🔁 J07 — Inter-VLAN Routing + Projet S1

> **Semaine 1 · Jour 7 (dimanche) · 4h** · Track : Réseau · OFF total dès 18h

## 🎯 Objectifs

- Comprendre les 3 méthodes de routage inter-VLAN
- Configurer Router-on-a-Stick (sous-interfaces)
- Configurer un switch L3 avec SVI (Switch Virtual Interface)
- Construire le projet récap de la Semaine 1 : "petite entreprise multi-VLAN"

---

## 📖 Théorie

### Le problème

À la fin du J05, on a vu : 2 PCs dans 2 VLANs différents **ne peuvent pas communiquer**. Pourquoi ?

Parce qu'un switch L2 ne sait pas router. Les VLANs sont des broadcast domains séparés = des **réseaux IP différents**. Pour faire passer un paquet d'un réseau IP à un autre, il faut un **routeur** (ou un équipement qui sait router = switch L3).

### Méthode 1 — Routeur classique (1 port par VLAN)

Le plus simple : 1 port physique du routeur par VLAN. Mais ça coûte cher en ports et c'est rigide.

```
VLAN 10 ──→ port 1 routeur
VLAN 20 ──→ port 2 routeur
VLAN 30 ──→ port 3 routeur
```

**Inutilisé en pratique** (gâchis de ports).

### Méthode 2 — Router-on-a-Stick (RoaS)

**Idée** : un seul port physique du routeur, avec **plusieurs sous-interfaces logiques** (une par VLAN). Le routeur reçoit les trames taggées 802.1Q et déstaggue selon la sous-interface.

```
Routeur Gi0/0 (1 port)
  ├─ Gi0/0.10 (VLAN 10, gateway 192.168.10.1)
  ├─ Gi0/0.20 (VLAN 20, gateway 192.168.20.1)
  └─ Gi0/0.30 (VLAN 30, gateway 192.168.30.1)
            │
        Trunk 802.1Q
            │
        Switch L2
        ┌───┴───┐
       PC1     PC2
     VLAN 10  VLAN 20
```

**Avantages** :
- Économie de ports
- Configuration simple

**Inconvénients** :
- Tout passe par le même lien physique → goulot d'étranglement
- Pas adapté aux gros réseaux

### Méthode 3 — Switch L3 avec SVI (la plus utilisée aujourd'hui)

Un **switch L3** sait router. Il crée des interfaces virtuelles appelées **SVI** (Switch Virtual Interface), une par VLAN.

```
Switch L3
  ├─ VLAN 10 : SVI = 192.168.10.1 (gateway pour PROD)
  ├─ VLAN 20 : SVI = 192.168.20.1 (gateway pour DEV)
  └─ VLAN 30 : SVI = 192.168.30.1 (gateway pour GUEST)
```

**Avantages** :
- Performance : routage hardware (ASIC) ultra rapide
- Scalabilité : pas de lien à goulot
- Standard en datacenter et entreprise moderne

**Inconvénients** :
- Switch L3 plus cher qu'un L2

### Configuration RoaS — Cisco

Sur le routeur :
```
interface Gi0/0
 no shutdown
 no ip address       ! Pas d'IP sur l'interface physique

interface Gi0/0.10
 encapsulation dot1Q 10
 ip address 192.168.10.1 255.255.255.0

interface Gi0/0.20
 encapsulation dot1Q 20
 ip address 192.168.20.1 255.255.255.0

interface Gi0/0.30
 encapsulation dot1Q 30
 ip address 192.168.30.1 255.255.255.0
```

Sur le switch L2 connecté :
```
interface Gi0/24
 switchport trunk encapsulation dot1q
 switchport mode trunk
 switchport trunk allowed vlan 10,20,30
```

Sur les PCs : configurer la passerelle vers l'IP de la sous-interface correspondante.

### Configuration SVI — Cisco

Sur le switch L3 :
```
ip routing                          ! ACTIVE LE ROUTAGE — sans ça, le switch reste L2 !

vlan 10
 name PROD
vlan 20
 name DEV
vlan 30
 name GUEST

interface Vlan10
 ip address 192.168.10.1 255.255.255.0
 no shutdown

interface Vlan20
 ip address 192.168.20.1 255.255.255.0
 no shutdown

interface Vlan30
 ip address 192.168.30.1 255.255.255.0
 no shutdown
```

⚠️ **`ip routing` est OBLIGATOIRE** sur un switch L3 pour activer le routage. Sans ça, c'est juste un switch L2 normal. Erreur classique des débutants.

---

## 🧪 Projet récap Semaine 1 — "Petite entreprise multi-VLAN"

C'est le projet de **synthèse** de toute la S1 : OSI, IPv4, VLSM, switching, VLAN, STP, inter-VLAN. À garder dans ton portfolio.

### Cahier des charges

Une PME a besoin d'un réseau pour son siège :

- **Service Commercial** : 50 utilisateurs (VLAN 10, PROD)
- **Service Technique** : 25 utilisateurs (VLAN 20, TECH)
- **Direction** : 6 utilisateurs (VLAN 30, DIR)
- **Wi-Fi invité** : 30 utilisateurs (VLAN 99, GUEST)
- **Management réseau** : 4 IPs (VLAN 100, MGMT)
- **Liaisons inter-switch** : trunks

Plage d'adressage attribuée : **10.20.0.0/22** (1024 IPs).

### Étape 1 — Plan d'adressage VLSM (20 min)

- [ ] Trie les besoins par taille
- [ ] Calcule le CIDR minimum pour chaque VLAN
- [ ] Alloue depuis 10.20.0.0/22 sans chevauchement
- [ ] Remplis le tableau dans Obsidian :

| VLAN | Nom | Hôtes | CIDR | Plage | Broadcast | Gateway (SVI) |
|------|-----|-------|------|-------|-----------|---------------|
| 10 | PROD | 50 | ? | ? | ? | ? |
| 20 | TECH | 25 | ? | ? | ? | ? |
| 30 | DIR | 6 | ? | ? | ? | ? |
| 99 | GUEST | 30 | ? | ? | ? | ? |
| 100 | MGMT | 4 | ? | ? | ? | ? |

<details>
<summary>📋 Solution plan d'adressage</summary>

| VLAN | Nom | Hôtes | CIDR | Plage | Broadcast | Gateway |
|------|-----|-------|------|-------|-----------|---------|
| 10 | PROD | 50 | 10.20.0.0/26 | .1 → .62 | .63 | 10.20.0.1 |
| 99 | GUEST | 30 | 10.20.0.64/27 | .65 → .94 | .95 | 10.20.0.65 |
| 20 | TECH | 25 | 10.20.0.96/27 | .97 → .126 | .127 | 10.20.0.97 |
| 30 | DIR | 6 | 10.20.0.128/29 | .129 → .134 | .135 | 10.20.0.129 |
| 100 | MGMT | 4 | 10.20.0.136/29 | .137 → .142 | .143 | 10.20.0.137 |

Note : j'ai alloué dans l'ordre décroissant des besoins (50, 30, 25, 6, 4). VLAN 99 placé avant VLAN 20 pour optimiser.

</details>

### Étape 2 — Topologie (10 min)

Dessine dans Excalidraw / draw.io :

```
                  ┌──────────────┐
                  │  Core Switch │ ← Switch L3, ROOT STP, SVIs
                  │     SW-L3    │
                  └──┬────────┬──┘
                     │        │
                  Trunk     Trunk
                     │        │
               ┌─────┴───┐  ┌─┴──────┐
               │ SW-ACC1 │  │SW-ACC2 │ ← Switches L2 d'accès
               └─┬─┬─┬─┬─┘  └─┬─┬─┬─┘
                 │ │ │ │      │ │ │
               PC1 PC2 PC3 PC4 …
              (VLAN 10) (VLAN 30) (VLAN 99)
```

### Étape 3 — Construction EVE-NG (40 min)

- [ ] Nouveau lab : `S1-Projet-PME`
- [ ] 1 switch L3 (Cisco IOSv L3 ou IOSvL2 si tu n'as pas de L3 — fallback Router-on-a-Stick)
- [ ] 2 switches L2
- [ ] 4-6 PCs VPCS répartis dans les différents VLANs
- [ ] Trunks entre Core et SW-ACC

### Étape 4 — Configuration SW-L3 (30 min)

```
enable
configure terminal

hostname SW-L3

! Routage activé
ip routing

! STP : forcer root
spanning-tree mode rapid-pvst
spanning-tree vlan 1-4094 priority 4096

! VLANs
vlan 10
 name PROD
vlan 20
 name TECH
vlan 30
 name DIR
vlan 99
 name GUEST
vlan 100
 name MGMT

! SVI (gateways)
interface Vlan10
 ip address 10.20.0.1 255.255.255.192
 no shutdown

interface Vlan20
 ip address 10.20.0.97 255.255.255.224
 no shutdown

interface Vlan30
 ip address 10.20.0.129 255.255.255.248
 no shutdown

interface Vlan99
 ip address 10.20.0.65 255.255.255.224
 no shutdown

interface Vlan100
 ip address 10.20.0.137 255.255.255.248
 no shutdown

! Trunks vers SW-ACC1 et SW-ACC2
interface Gi0/1
 switchport trunk encapsulation dot1q
 switchport mode trunk
 switchport trunk allowed vlan 10,20,30,99,100

interface Gi0/2
 switchport trunk encapsulation dot1q
 switchport mode trunk
 switchport trunk allowed vlan 10,20,30,99,100

end
write
```

### Étape 5 — Configuration SW-ACC1 (15 min)

```
enable
configure terminal
hostname SW-ACC1

spanning-tree mode rapid-pvst

! VLANs
vlan 10
 name PROD
vlan 20
 name TECH
vlan 30
 name DIR
vlan 99
 name GUEST
vlan 100
 name MGMT

! Trunk vers Core
interface Gi0/1
 switchport trunk encapsulation dot1q
 switchport mode trunk
 switchport trunk allowed vlan 10,20,30,99,100

! Port access exemple
interface Gi0/2
 switchport mode access
 switchport access vlan 10
 spanning-tree portfast
 spanning-tree bpduguard enable

interface Gi0/3
 switchport mode access
 switchport access vlan 30
 spanning-tree portfast
 spanning-tree bpduguard enable

end
write
```

Pareil pour SW-ACC2 (adapte les VLANs des ports access selon ton plan).

### Étape 6 — Tests à valider (20 min)

Configure les PCs VPCS :

```
PC1> ip 10.20.0.10 255.255.255.192 10.20.0.1
PC2> ip 10.20.0.140 255.255.255.248 10.20.0.137
PC3> ip 10.20.0.70 255.255.255.224 10.20.0.65
```

Tests :
- [ ] PC1 (VLAN 10) ping PC2 (VLAN 100) → **doit fonctionner** (routage inter-VLAN)
- [ ] PC1 ping son gateway 10.20.0.1 → OK
- [ ] PC1 ping PC3 (VLAN 99 GUEST) → OK (sauf si tu mets des ACL)
- [ ] PC dans le même VLAN sur 2 switches : ping OK (trunk)

### Étape 7 — Bonus sécurité : ACL pour isoler GUEST (15 min)

Le VLAN GUEST ne doit **pas** pouvoir joindre les VLANs internes.

Sur SW-L3 :
```
ip access-list extended ACL-GUEST-DENY
 deny ip 10.20.0.64 0.0.0.31 10.20.0.0 0.0.0.63       ! GUEST → PROD : deny
 deny ip 10.20.0.64 0.0.0.31 10.20.0.96 0.0.0.31      ! GUEST → TECH : deny
 deny ip 10.20.0.64 0.0.0.31 10.20.0.128 0.0.0.7      ! GUEST → DIR : deny
 deny ip 10.20.0.64 0.0.0.31 10.20.0.136 0.0.0.7      ! GUEST → MGMT : deny
 permit ip any any

interface Vlan99
 ip access-group ACL-GUEST-DENY in
```

- [ ] Teste : GUEST ne peut plus ping PROD, mais Internet (any) reste OK

### Étape 8 — Documentation (40 min)

Dans Obsidian `Dim-07-Projet-PME.md` :

- [ ] Schéma topologie (Excalidraw)
- [ ] Tableau plan d'adressage VLSM
- [ ] Tableau des VLANs et leur usage
- [ ] Configs exportées de chaque équipement (`show running-config`)
- [ ] Tests effectués et résultats
- [ ] Captures d'écran des `show vlan brief`, `show spanning-tree`, `show ip route`

### Étape 9 — Pitch oral (15 min)

- [ ] Enregistre-toi (Photo Booth Mac suffit) en expliquant ton projet en **10 minutes max** :
  - Le besoin client
  - Le plan d'adressage et pourquoi
  - L'architecture choisie (SVI vs RoaS)
  - La sécurité (PortFast, BPDU Guard, ACL GUEST)
  - Comment tu valides que ça marche

C'est l'exercice qui te prépare aux **entretiens techniques**.

---

## 🏋️ Exercices de validation

1. **Sans `ip routing`, un switch L3 fait-il du routage ?**
2. **Différence Router-on-a-Stick vs SVI ?**
3. **Pourquoi a-t-on besoin d'un trunk entre Core et SW-ACC ?**
4. **Une SVI a-t-elle une MAC ?**
5. **Combien d'adresses IPs dans le réseau 10.20.0.0/22 ?**

<details>
<summary>📋 Solutions</summary>

1. **Non**. `ip routing` est obligatoire. Sans, c'est un L2 normal.
2. RoaS = routage par un routeur externe via sous-interfaces. SVI = routage interne au switch L3, hardware-accelerated, plus performant.
3. Pour transporter **plusieurs VLANs** sur un seul lien physique.
4. Oui, chaque SVI a une MAC (générée par le switch).
5. 1024 IPs (2^(32-22) = 1024), 1022 utilisables après - réseau et broadcast

</details>

---

## ⚠️ Pièges courants

- **Oublier `ip routing`** sur le switch L3 : aucun routage, tu galères pendant 1h à chercher pourquoi.
- **Mismatch trunk allowed vlan** : si le trunk côté Core autorise VLANs 10/20/30 mais que côté SW-ACC tu n'as autorisé que 10/20, le VLAN 30 ne passe pas.
- **Gateway PC mal configurée** : sur VPCS, syntaxe `ip <IP>/<mask> <gateway>`. Sans gateway = pas de routage hors VLAN.
- **ACL appliquée dans le mauvais sens** : `ip access-group ACL in` ou `out` selon la direction du flux. Réfléchis bien.
- **STP non configuré** : avec 3+ switches, sans STP correctement configuré, tu risques des boucles si tu doubles des liens pour redondance.

---

## 📚 Ressources

- **Vidéo FR** : YouTube → "Inter-VLAN routing Cisco"
- **Lecture FR** : it-connect.fr → "Routage inter-VLAN"
- **Cisco doc** : https://www.cisco.com/c/en/us/support/docs/lan-switching/inter-vlan-routing/

---

## ✅ Checklist finale Projet S1

- [ ] Plan d'adressage VLSM complet
- [ ] Schéma topologie Excalidraw
- [ ] SW-L3 configuré : routing, SVI x5, trunks, STP
- [ ] SW-ACC1 et SW-ACC2 configurés
- [ ] PortFast + BPDU Guard sur tous les ports access
- [ ] Tests inter-VLAN validés
- [ ] ACL GUEST-DENY appliquée et testée
- [ ] Documentation Obsidian complète avec captures
- [ ] Pitch vidéo 10 min enregistré
- [ ] Lab sauvegardé sur EVE-NG (template pour réutilisation)
- [ ] Score auto-éval Semaine 1 /10

🎉 **Semaine 1 terminée. Tu sais maintenant concevoir et configurer un réseau d'entreprise basique multi-VLAN sécurisé.**

🛑 **18h dimanche → OFF total. Reviens lundi 21h pour la Semaine 2 (Routage + DNS + DHCP).**
