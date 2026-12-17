# 🛡️ J15 — pfSense — WAN / LAN / DMZ

> **Semaine 3 · Jour 15 · 2h** · Track : Réseau

## 🎯 Objectifs

- Installer pfSense dans EVE-NG
- Comprendre l'architecture WAN/LAN/DMZ
- Créer des règles de filtrage essentielles
- Mettre en place une DMZ pour un serveur exposé

---

## 📖 Théorie

### Qu'est-ce qu'un firewall ?

Un **firewall** filtre le trafic réseau selon des règles. Il décide ce qui passe et ce qui est bloqué entre différentes zones de confiance.

Types :
- **Stateless** (sans état) : examine chaque paquet isolément. Rapide mais limité.
- **Stateful** (à état) : suit les connexions (TCP flags, sessions). Standard moderne.
- **NGFW** (Next-Gen Firewall) : ajoute inspection L7, IDS/IPS, anti-malware. Ex: Fortinet, Palo Alto, Check Point.

### pfSense, c'est quoi ?

- Distribution **FreeBSD** dédiée au firewall/routeur
- **Open source** (community edition) + version commerciale
- Web GUI complète
- Utilisé en PME, homelab, et même en grand compte
- Concurrents : OPNsense (fork), VyOS, Sophos, Fortigate (commercial)

### Architecture classique 3-zones

```
                     Internet
                        │
                       WAN     ← interface "extérieure"
                        │
                     pfSense
                     /     \
                   LAN     DMZ
                    │       │
                 (users) (serveurs exposés : web, mail)
```

- **WAN** (Wide Area Network) : connexion vers Internet (votre box, fibre, leased line)
- **LAN** (Local Area Network) : les utilisateurs internes (confiance)
- **DMZ** (DeMilitarized Zone) : zone tampon pour les serveurs accessibles depuis Internet (faible confiance — ils risquent d'être compromis)

### Règles de base

Par défaut sur pfSense :
- **WAN → LAN** : tout bloqué (Internet ne peut pas attaquer ton LAN)
- **WAN → DMZ** : tout bloqué (sauf les ports spécifiquement ouverts)
- **LAN → WAN** : tout permis (les utilisateurs sortent sur Internet)
- **LAN → DMZ** : permis (les users peuvent aller sur les serveurs DMZ)
- **DMZ → LAN** : tout bloqué (si la DMZ est compromise, elle ne peut pas attaquer le LAN)
- **DMZ → WAN** : limité (la DMZ a parfois besoin de sortir pour les mises à jour)

### Concepts essentiels pfSense

🔹 **Aliases** : groupes d'IPs, ports ou réseaux nommés pour faciliter la maintenance des règles
🔹 **NAT rules** : 
  - **Outbound NAT** : LAN → WAN (PAT par défaut)
  - **Port forward** : Internet → serveur interne (DNAT)
  - **1:1 NAT** : mapping permanent IP publique ↔ IP privée
🔹 **Firewall rules** : ordre **du haut vers le bas**, première match = appliquée
🔹 **States** : table des connexions actives (stateful)
🔹 **Floating rules** : règles qui s'appliquent à toutes les interfaces (avancé)

---

## 🧪 Lab — Installation pfSense + 3 zones

### Préparation EVE-NG

pfSense n'est pas inclus par défaut dans EVE-NG. Il faut :
1. Télécharger l'ISO pfSense CE (déjà fait dans tes ISOs)
2. Créer le template pfSense dans EVE-NG
3. Importer l'ISO

#### Étape 1 — Préparer l'image pfSense pour EVE-NG (30 min)

Sur ton iMac :
```bash
# Localise l'ISO pfSense
ls ~/Documents/Lab-ISOs/pfSense*
```

Upload vers EVE-NG :
```bash
ssh root@<IP-EVE-NG>
mkdir -p /opt/unetlab/addons/qemu/pfsense-2.7
exit

scp ~/Documents/Lab-ISOs/pfSense-CE-2.7.0-RELEASE-amd64.iso \
    root@<IP-EVE-NG>:/opt/unetlab/addons/qemu/pfsense-2.7/cdrom.iso
```

Sur EVE-NG :
```bash
ssh root@<IP-EVE-NG>

# Créer le disque virtuel
cd /opt/unetlab/addons/qemu/pfsense-2.7/
qemu-img create -f qcow2 hda.qcow2 8G

# Fixer les permissions
/opt/unetlab/wrappers/unl_wrapper -a fixpermissions
```

#### Étape 2 — Créer le lab et installer pfSense (30 min)

- [ ] Sur EVE-NG, nouveau lab : `S3-J15-pfSense`
- [ ] Ajoute un node pfSense (clic-droit → Add new node → pfSense)
- [ ] **Important** : 1 vCPU, 1 Go RAM, 3 interfaces (WAN, LAN, DMZ)
- [ ] Démarre le node — install en mode "Install" sur le disque
- [ ] Auto detect → Standard kernel → Install
- [ ] Reboot après install
- [ ] Au reboot : pfSense te demande l'assignation des interfaces :
  - WAN = em0
  - LAN = em1
  - OPT1 (sera ta DMZ) = em2
- [ ] Choisis 'n' pour les VLANs

#### Étape 3 — Topologie du lab

```
"Internet" (R-Internet ou cloud)
       │
      WAN (em0) → IP DHCP ou statique
   ┌─────────┐
   │ pfSense │
   └──┬───┬──┘
   LAN│   │OPT1 (DMZ)
      │   │
      │   └── PC-DMZ (futur serveur web)
      │
      └── PC-LAN (utilisateur interne)
```

Connecte les nodes :
- WAN (em0) → vers un cloud "Internet" EVE-NG ou un routeur simulant l'extérieur
- LAN (em1) → vers PC-LAN (VPCS)
- OPT1 (em2) → vers PC-DMZ (VPCS)

#### Étape 4 — Configuration initiale pfSense via console (10 min)

Sur la console pfSense :
- Option **2 (Set interfaces IP address)** :
  - LAN : configure manuellement → 192.168.1.1/24
  - DHCP server sur LAN : Yes (range par ex 192.168.1.100-200)
- WAN : DHCP par défaut OK (ou config manuelle selon ton setup EVE-NG)
- OPT1 : 192.168.99.1/24 (DMZ), sans DHCP pour l'instant (on configurera après en GUI)

#### Étape 5 — Accès à la GUI (5 min)

Le PC-LAN doit avoir une IP dans 192.168.1.x (par DHCP de pfSense).

Sur PC-LAN (VPCS) :
```
PC-LAN> dhcp
```

Tu reçois une IP genre 192.168.1.100.

**Problème EVE-NG** : VPCS ne peut pas ouvrir un navigateur. Solution : ajoute un **node Linux ou Windows** sur le LAN avec un navigateur, ou expose la GUI à ton Mac via le management de pfSense.

Alternative simple : configure pfSense pour autoriser la GUI sur WAN aussi (temporaire pour le lab) :
- Console pfSense → 14 (Disable Secure Shell) → activer SSH si besoin
- Ou modifier `webGUI` settings via la console

Le plus propre : ajoute une 4ème interface "MGMT" à pfSense, branche sur un network "bridge" EVE-NG qui sort vers ton Mac.

Pour ce lab, on utilise la solution rapide : VM Linux (Debian) sur le LAN avec navigateur graphique, ou tunnel SSH depuis ton Mac.

Une fois connecté à `https://192.168.1.1` :
- Login : `admin` / `pfsense`
- Wizard de premier setup → Suivant → définir le mot de passe admin
- Hostname : `pfsense-lab`, Domain : `lab.local`
- DNS : 8.8.8.8, 1.1.1.1
- Fuseau : Europe/Paris
- Vérifier WAN IP

### Étape 6 — Configurer l'interface DMZ (15 min)

Dans pfSense GUI :
- **Interfaces → Assignments** → OPT1 est déjà là
- **Interfaces → OPT1** :
  - Enable
  - Description : `DMZ`
  - IPv4 Config Type : Static IPv4
  - IPv4 Address : 192.168.99.1/24
  - Save → Apply Changes

Maintenant tu vois une interface "DMZ" dans le menu.

### Étape 7 — Règles firewall DMZ (20 min)

Par défaut, l'interface DMZ n'a aucune règle = tout est bloqué.

#### Règle 1 : autoriser DMZ → Internet (DNS, HTTP/HTTPS pour les mises à jour)

**Firewall → Rules → DMZ → Add (+ haut)** :
- Action : Pass
- Interface : DMZ
- Protocol : TCP
- Source : DMZ net
- Destination : any
- Destination port : 80, 443
- Description : "DMZ HTTP/HTTPS out"

Une autre règle :
- Protocol : UDP
- Destination port : 53
- Description : "DMZ DNS out"

#### Règle 2 : bloquer DMZ → LAN explicitement

- Action : Block
- Source : DMZ net
- Destination : LAN net
- Description : "Block DMZ to LAN"

(C'est implicite par défaut, mais explicite = plus clair)

#### Apply Changes

### Étape 8 — Port forwarding : exposer un serveur DMZ (15 min)

Imagine que PC-DMZ est un serveur web sur 192.168.99.10.

**Firewall → NAT → Port Forward → Add** :
- Interface : WAN
- Protocol : TCP
- Destination : WAN address
- Destination port : HTTP (80)
- Redirect target IP : 192.168.99.10
- Redirect target port : HTTP (80)
- Description : "Web server DMZ"

pfSense crée automatiquement une règle WAN allow associée.

### Étape 9 — Test (10 min)

- [ ] Configure PC-DMZ avec 192.168.99.10, GW 192.168.99.1
- [ ] Lance un serveur HTTP simple (si VM Linux : `python3 -m http.server 80`)
- [ ] Depuis "Internet" (un PC simulant le côté WAN), curl vers l'IP WAN de pfSense → tu obtiens la page du serveur DMZ ✅
- [ ] PC-LAN : ping PC-DMZ → OK (LAN → DMZ permis par défaut)
- [ ] PC-DMZ : ping PC-LAN → KO (DMZ → LAN bloqué) ✅

### Étape 10 — Logs et états (10 min)

**Status → System Logs → Firewall** : tu vois en temps réel les paquets bloqués / passés.

**Diagnostics → States** : table des connexions actives.

- [ ] Lance des pings/curl et observe les logs
- [ ] Trouve un paquet bloqué et la règle qui l'a bloqué (default deny rule)

---

## 🏋️ Exercices de validation

1. **À quoi sert la DMZ ?**
2. **Quelle est la règle implicite par défaut sur une interface pfSense (sans règle Pass) ?**
3. **Que fait un port forward ?**
4. **Ordre d'évaluation des règles pfSense ?**
5. **Quel système d'exploitation pfSense est-il basé ?**
6. **Différence stateful vs stateless firewall ?**

<details>
<summary>📋 Solutions</summary>

1. Zone tampon entre Internet et LAN pour héberger les serveurs exposés (web, mail). Si compromis, l'attaquant n'atteint pas le LAN interne.
2. Implicit deny (tout bloqué)
3. Translate la destination d'une connexion entrante (DNAT) : Internet → serveur interne sur un port spécifique
4. Du haut vers le bas, première règle qui match = appliquée. C'est le principe du "first match"
5. FreeBSD
6. **Stateful** : suit les connexions (TCP states, retours autorisés automatiquement). **Stateless** : examine chaque paquet isolément, doit configurer manuellement les retours

</details>

---

## ⚠️ Pièges courants

- **Oublier "Apply Changes"** après modif : la règle est enregistrée mais pas active
- **Règle bien écrite mais placée après une "block"** : la block prend le dessus
- **Port forward sans règle WAN allow** : pfSense en crée une normalement automatiquement, mais vérifie
- **Interface OPT1 disabled** : config OK mais interface inactive = inutilisable
- **DNS resolver pas configuré** : les clients ne peuvent pas résoudre les noms (option vs forwarder à connaître)
- **Pas de NAT outbound auto** : si tu passes en mode manual, les clients ne sortent plus

---

## 📚 Ressources

- **Doc officielle** : https://docs.netgate.com/pfsense/
- **Vidéo FR** : YouTube → "pfSense Netgate"
- **Lecture FR** : it-connect.fr → "pfSense"
- **OPNsense alternative** : https://opnsense.org/

---

## ✅ Checklist finale

- [ ] pfSense installé dans EVE-NG (WAN/LAN/DMZ)
- [ ] GUI accessible et configurée
- [ ] Interface DMZ configurée (OPT1 → 192.168.99.1/24)
- [ ] Règles firewall DMZ : permit out, block to LAN
- [ ] Port forward vers serveur DMZ testé
- [ ] LAN → DMZ : OK
- [ ] DMZ → LAN : bloqué
- [ ] Logs firewall examinés
- [ ] 6 exercices de validation réussis
- [ ] Score auto-éval /10
