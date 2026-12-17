# 🏷️ J05 — VLAN & Trunk 802.1Q

> **Semaine 1 · Jour 5 · 2h** · Track : Réseau

## 🎯 Objectifs

- Comprendre l'utilité des VLAN (segmentation logique)
- Connaître les modes Access / Trunk
- Maîtriser le tagging 802.1Q et la notion de VLAN natif
- Configurer un lab à 3 VLANs avec trunk inter-switch

---

## 📖 Théorie

### Pourquoi les VLAN ?

Sans VLAN, **tous les ports d'un switch sont dans le même broadcast domain**. Conséquences :
- Aucune segmentation : un PC du service Compta peut joindre directement un PC du service IT
- Plus de machines = plus de broadcasts → réseau saturé
- Aucune sécurité interne

**VLAN = Virtual LAN** : on découpe **logiquement** un switch en plusieurs sous-switches indépendants. Chaque VLAN = 1 broadcast domain = 1 réseau IP.

**Avantages** :
- 🔒 Segmentation de sécurité (Compta isolée d'IT)
- 🚀 Réduction du broadcast (chaque VLAN reste petit)
- 💰 Économie : 1 seul switch physique = N réseaux logiques
- 🏗️ Flexibilité : déplacer une machine en VLAN sans changer de câble

### Numérotation des VLAN

- VLAN range : **1 à 4094** (12 bits → 2^12 - 2 valeurs réservées)
- VLAN 1 = VLAN par défaut (à ÉVITER pour les machines de prod, raison sécurité)
- VLAN 1002-1005 = réservés Cisco (Token Ring, FDDI, historique)
- VLANs "normaux" : 1-1005
- VLANs "extended" : 1006-4094 (besoin de VTPv3 ou mode transparent)

### Mode Access

Un port **access** = un PC final (poste utilisateur, imprimante, téléphone IP, etc).
- Appartient à **UN SEUL VLAN**
- Les trames ne sont **pas taggées** sur ce port (le PC n'en sait rien)
- Le switch ajoute le tag VLAN à l'arrivée et le retire à la sortie

Cisco IOS :
```
interface Gi0/1
 switchport mode access
 switchport access vlan 10
```

### Mode Trunk & 802.1Q

Un port **trunk** = liaison entre **2 switches** ou entre **switch et routeur/hyperviseur**.
- Transporte **plusieurs VLANs** simultanément
- Les trames sont **taggées** avec leur VLAN d'origine (sauf le VLAN natif)

**802.1Q** est le standard IEEE de tagging. À l'intérieur de chaque trame Ethernet, on ajoute un en-tête 4 octets qui contient le numéro de VLAN.

```
[Dst MAC][Src MAC][TPID=0x8100][VLAN tag][EtherType][Data][FCS]
                  └─────── 802.1Q tag ───────┘
```

### VLAN natif (Native VLAN)

Sur un port trunk, **un VLAN n'est pas taggé** : le VLAN natif.
- Par défaut, le VLAN natif = VLAN 1
- Toute trame arrivant sur un trunk **sans tag** est considérée comme appartenant au VLAN natif
- **Best practice sécurité** : ne pas utiliser VLAN 1 comme natif, choisir un VLAN dédié et inutilisé (ex: VLAN 999)

⚠️ Le VLAN natif **doit être identique** des deux côtés du trunk, sinon **VLAN hopping** possible.

Cisco IOS :
```
interface Gi0/24
 switchport trunk encapsulation dot1q
 switchport mode trunk
 switchport trunk native vlan 999
 switchport trunk allowed vlan 10,20,30
```

### VLAN voice (téléphonie IP)

Cas particulier : un téléphone IP avec PC branché derrière.
- Le téléphone reçoit ses trames sur le **VLAN voice** (taggé)
- Le PC derrière le téléphone reçoit ses trames sur le **VLAN data** (non taggé)
- Un seul port physique → 2 VLANs

```
interface Gi0/5
 switchport mode access
 switchport access vlan 10
 switchport voice vlan 110
```

### Routage inter-VLAN (préview J07)

Une fois 2 PCs dans 2 VLANs différents, ils **ne peuvent pas se parler directement**. Il faut un routeur (ou un switch L3) entre les VLANs. C'est le sujet de la leçon J07.

---

## 🧪 Lab — 3 VLANs + Trunk inter-switch

On va construire un lab où :
- **2 switches** (SW1 et SW2)
- **4 PCs** : 2 sur SW1, 2 sur SW2
- **3 VLANs** : PROD (10), DEV (20), GUEST (30)
- **Trunk 802.1Q** entre SW1 et SW2

### Topologie

```
   PC1 (VLAN 10)            PC3 (VLAN 10)
        │                        │
       Gi0/1                    Gi0/1
       ┌────┐    Gi0/24   Gi0/24    ┌────┐
       │SW1 │═════════════════════│SW2 │   (trunk dot1Q)
       └────┘                      └────┘
       Gi0/2                    Gi0/2
        │                        │
   PC2 (VLAN 20)            PC4 (VLAN 30)
```

### Setup EVE-NG

- [ ] Crée un nouveau lab : `S1-J05-VLAN`
- [ ] Ajoute 2 switches (si tu as réussi à installer IOSvL2 sur EVE-NG, sinon utilise Open vSwitch dispo dans EVE-NG)
- [ ] Ajoute 4 nodes VPCS : PC1, PC2, PC3, PC4
- [ ] Connecte selon la topologie ci-dessus
- [ ] Démarre tout

### Configuration SW1 (Cisco IOSvL2)

Console SW1 :
```
enable
configure terminal
hostname SW1

vlan 10
 name PROD
vlan 20
 name DEV
vlan 30
 name GUEST
exit

interface Gi0/1
 switchport mode access
 switchport access vlan 10
 no shutdown
exit

interface Gi0/2
 switchport mode access
 switchport access vlan 20
 no shutdown
exit

interface Gi0/24
 switchport trunk encapsulation dot1q
 switchport mode trunk
 switchport trunk allowed vlan 10,20,30
 no shutdown
exit

end
write memory
```

- [ ] Vérifie avec `show vlan brief` → tu dois voir VLAN 10, 20, 30 + Gi0/1 dans VLAN 10, Gi0/2 dans VLAN 20

### Configuration SW2 (identique adaptée)

```
enable
configure terminal
hostname SW2

vlan 10
 name PROD
vlan 20
 name DEV
vlan 30
 name GUEST
exit

interface Gi0/1
 switchport mode access
 switchport access vlan 10
exit

interface Gi0/2
 switchport mode access
 switchport access vlan 30
exit

interface Gi0/24
 switchport trunk encapsulation dot1q
 switchport mode trunk
 switchport trunk allowed vlan 10,20,30
exit

end
write
```

### Configuration des PCs (VPCS)

```
PC1> ip 192.168.10.1/24
PC1> save

PC2> ip 192.168.20.2/24
PC2> save

PC3> ip 192.168.10.3/24
PC3> save

PC4> ip 192.168.30.4/24
PC4> save
```

### Tests à effectuer

- [ ] **Test 1** — PC1 → PC3 (même VLAN 10, switches différents) :
  ```
  PC1> ping 192.168.10.3
  ```
  → Doit fonctionner ✅ (le trunk transporte le VLAN 10)

- [ ] **Test 2** — PC1 → PC2 (VLANs différents 10 vs 20) :
  ```
  PC1> ping 192.168.20.2
  ```
  → Doit **ÉCHOUER** ❌ (les VLANs sont isolés sans routeur — c'est attendu)

- [ ] **Test 3** — PC3 → PC4 (VLANs différents 10 vs 30) :
  → Doit **ÉCHOUER** ❌

- [ ] **Test 4** — PC2 → PC4 (VLANs 20 vs 30, switches différents) :
  → Doit **ÉCHOUER** ❌

### Vérifications sur les switches

Sur SW1 :
```
show vlan brief
show interfaces trunk
show interfaces Gi0/24 switchport
show mac address-table
```

- [ ] Note dans Obsidian : quels VLANs sont actifs sur le trunk Gi0/24 ?
- [ ] Note : combien de MAC dans la table MAC de SW1 ?

---

## 🏋️ Exercices de validation

1. **Quelle est la plage normale des VLANs ?**
2. **Pourquoi éviter d'utiliser VLAN 1 en production ?**
3. **Sur un port trunk, quelle trame n'est pas taggée ?**
4. **Combien d'octets ajoute le tag 802.1Q ?**
5. **Que se passe-t-il si le VLAN natif est différent des 2 côtés du trunk ?**
6. **Un PC en VLAN 10 et un PC en VLAN 20 peuvent-ils communiquer ? Comment ?**

<details>
<summary>📋 Solutions</summary>

1. 1 à 1005 (normaux), 1006 à 4094 (extended)
2. Sécurité : c'est le VLAN par défaut, présent sur tous les switches → cibles attaques type VLAN hopping
3. Celle du **VLAN natif** (par défaut VLAN 1, mais à changer en sécurité)
4. 4 octets (en réalité 32 bits dont 16 = TPID 0x8100, 3 = priorité, 1 = CFI, 12 = VLAN ID)
5. **VLAN hopping** possible : une attaque où on saute d'un VLAN à un autre. Bug de configuration classique.
6. Non, pas sans routeur. Il faut un **routeur** (ou switch L3) qui fait du routage entre les VLANs (J07)

</details>

---

## ⚠️ Pièges courants

- **Oublier de configurer le trunk** : sans trunk, les VLANs ne se propagent pas entre switches. Symptôme : ping fonctionne en local sur 1 switch, échoue entre les 2.
- **`switchport trunk allowed vlan add X` vs `vlan X`** : `allowed vlan X` **remplace** la liste, `add X` ajoute. Erreur classique qui coupe tous les autres VLANs.
- **VLAN natif différent** : alarme sécurité, peut casser le trafic et créer des trous de sécurité.
- **Garder VLAN 1 actif** : best practice = shut down VLAN 1 sur tous les ports, créer un VLAN dédié pour le management.
- **Confondre Access et Trunk** : un port Access transporte 1 VLAN sans tag ; un Trunk transporte plusieurs VLANs avec tags.
- **DTP (Dynamic Trunking Protocol)** : Cisco active par défaut DTP qui négocie le mode. Désactive-le en prod avec `switchport nonegotiate`.

---

## 📚 Ressources

- **Vidéo FR** : YouTube → "Cocadmin VLAN"
- **Lecture FR** : it-connect.fr → "VLAN 802.1Q"
- **Cisco doc** : https://www.cisco.com/c/en/us/support/docs/lan-switching/vlan/
- **Drill** : AyNetwork module Acronymes (questions VLAN)

---

## ✅ Checklist finale

- [ ] Lab S1-J05-VLAN créé dans EVE-NG
- [ ] 3 VLANs configurés sur SW1 et SW2 (PROD/DEV/GUEST)
- [ ] Trunk 802.1Q fonctionnel entre SW1 et SW2
- [ ] PC1 ↔ PC3 (même VLAN, switches différents) : ping OK
- [ ] PC1 → PC2 et autres VLANs croisés : ping KO (isolation validée)
- [ ] `show vlan brief` et `show interfaces trunk` documentés dans Obsidian
- [ ] 6 exercices de validation réussis
- [ ] Score auto-éval /10
