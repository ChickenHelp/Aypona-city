# 🔀 J04 — Switching L2 + Setup EVE-NG

> **Semaine 1 · Jour 4 · 3h** · Track : Réseau

## 🎯 Objectifs

- Comprendre comment un switch L2 fonctionne (table MAC, broadcast domain)
- Installer EVE-NG dans VMware Fusion sur ton iMac
- Construire ton premier lab : 2 switches + 4 PCs
- Observer la table MAC en action

---

## 📖 Théorie — Switching L2

### Hub vs Switch vs Routeur

| Équipement | Couche | Comportement |
|------------|--------|--------------|
| **Hub** | 1 | Recopie le signal sur **tous** les ports (sauf émetteur). Tous reçoivent tout. **Obsolète.** |
| **Switch L2** | 2 | Lit la MAC destination, envoie **uniquement** au bon port. Apprend en mémorisant les MAC vues. |
| **Routeur** | 3 | Lit l'IP destination, choisit la route. Sépare les broadcast domains. |

### Comment apprend un switch ?

Au démarrage, la **table MAC** (aussi appelée table CAM — Content Addressable Memory) est vide.

**Mécanisme** :
1. Une trame arrive sur le port 1, MAC source = `AA:AA`
2. Le switch note : "MAC AA:AA → port 1" dans sa table
3. Si la MAC destination est inconnue → **flood** sur tous les ports (sauf celui d'arrivée)
4. La machine destinataire répond → le switch apprend sa MAC à son tour
5. Au bout de quelques échanges, la table est complète → plus de flood inutile

C'est ce qu'on appelle "**learning, flooding, forwarding**".

### Broadcast domain vs collision domain

🔹 **Collision domain** : zone où 2 trames peuvent entrer en collision.
- Avec un **hub** : 1 seul collision domain (toutes les machines branchées)
- Avec un **switch** : 1 collision domain **par port** → plus de collisions, plein duplex possible

🔹 **Broadcast domain** : zone où une trame broadcast (`FF:FF:FF:FF:FF:FF`) se propage.
- Un switch **propage** les broadcasts → tout son réseau = 1 broadcast domain
- Un routeur **bloque** les broadcasts → c'est ce qui sépare les réseaux

→ Pour segmenter en plusieurs broadcast domains sans plusieurs switches physiques : **VLAN** (leçon J05).

### Full duplex vs Half duplex

- **Half duplex** : émission OU réception, pas les deux en même temps. Comme un talkie-walkie. Hub = half duplex.
- **Full duplex** : émission ET réception simultanées. Switch moderne = full duplex sur chaque port.

### Modes des ports de switch

| Mode | Comportement |
|------|--------------|
| **Access** | Port pour un PC, dans **un seul VLAN** |
| **Trunk** | Port entre 2 switches, transporte **plusieurs VLANs** (tag 802.1Q) |
| **Dynamic auto / desirable** | Négociation DTP (Cisco) — souvent désactivé en prod pour sécurité |

(On approfondit les VLAN demain en J05.)

### Power over Ethernet (PoE)

Certains switches alimentent les équipements (téléphones IP, caméras, bornes Wi-Fi) directement par le câble RJ45.
- **PoE (802.3af)** : 15W max
- **PoE+ (802.3at)** : 30W max
- **PoE++ (802.3bt)** : 60-100W (bornes Wi-Fi 6/7)

---

## 🧪 Setup EVE-NG dans VMware Fusion

Cette étape est longue (1-2h) mais elle te servira pour **tous les labs réseau** jusqu'en mars 2027. Investis le temps.

### Prérequis (vérification)

- [ ] iMac avec VMware Fusion Pro installé
- [ ] OVA EVE-NG Community téléchargé (~2 Go dans `~/Documents/Lab-ISOs/`)
- [ ] 50 Go d'espace libre minimum
- [ ] 8 Go RAM alloués (sur tes 64 Go, large)

### Étape 1 — Importer l'OVA EVE-NG (15 min)

1. [ ] Ouvre VMware Fusion → File → Import
2. [ ] Sélectionne le fichier `.ova` EVE-NG
3. [ ] Nom : `EVE-NG`
4. [ ] Emplacement : par défaut
5. [ ] Avant de démarrer : **Settings** de la VM :
   - [ ] Processors & Memory : **4 vCPUs, 8 Go RAM**
   - [ ] **IMPORTANT** : Processors → Cocher "Enable hypervisor applications in this virtual machine" (nested virtualization)
   - [ ] Network : "Share with my Mac" (NAT) ou "Bridged" si tu veux que la VM ait une IP de ton LAN

### Étape 2 — Premier boot (10 min)

1. [ ] Démarre la VM
2. [ ] Au login (sur la console VMware), tape :
   - Login : `root`
   - Password : `eve`
3. [ ] Un wizard de config démarre. Suis-le :
   - Mot de passe root : choisis-en un solide (note-le dans Obsidian)
   - Hostname : `eve-ng`
   - DNS domain : `lab.local`
   - Use DHCP : **Yes** (ta box te donnera une IP)
   - NTP server : laisse par défaut ou mets `pool.ntp.org`
   - Proxy : aucun
4. [ ] La VM reboot
5. [ ] Note l'IP affichée au login screen (ex : `http://192.168.1.42/`)

### Étape 3 — Accès interface web (5 min)

1. [ ] Sur ton Mac, ouvre Safari/Chrome
2. [ ] Va sur `http://<IP-EVE-NG>/`
3. [ ] Login : `admin` / Password : `eve` (à changer dans les settings ensuite)
4. [ ] Interface web charge → bravo, EVE-NG est opérationnel

### Étape 4 — Vérification (5 min)

- [ ] Dans le menu de gauche → "System" → "System Status" → tout doit être vert
- [ ] "Management" → "Node Templates" → liste des templates de nodes
- [ ] La plupart sont **grisés** (rouge) = pas d'image installée. Normal pour l'instant.

### Étape 5 — Ajouter une image Linux (15 min)

On va commencer simple avec un node Linux qu'on peut télécharger librement.

EVE-NG a un système de "templates" qui pointe vers des images dans `/opt/unetlab/addons/qemu/`. On va y ajouter une image Linux.

**Méthode** : on télécharge une image Linux QCOW2 et on l'upload via SCP.

1. [ ] Sur ton Mac, télécharge **TinyCore Linux** (image légère, ~50 Mo) ou utilise une image Debian Cloud :
   ```bash
   cd ~/Downloads
   curl -O https://cloud.debian.org/images/cloud/bookworm/latest/debian-12-genericcloud-amd64.qcow2
   ```

2. [ ] SCP l'image vers EVE-NG :
   ```bash
   ssh root@<IP-EVE-NG>
   mkdir -p /opt/unetlab/addons/qemu/linux-debian-12
   exit
   scp ~/Downloads/debian-12-genericcloud-amd64.qcow2 \
       root@<IP-EVE-NG>:/opt/unetlab/addons/qemu/linux-debian-12/virtioa.qcow2
   ```

3. [ ] Sur EVE-NG, fixe les permissions :
   ```bash
   ssh root@<IP-EVE-NG>
   /opt/unetlab/wrappers/unl_wrapper -a fixpermissions
   ```

### Étape 6 — Pour les switches Cisco (étape complexe — fais-le ce week-end si pas le temps ce soir)

Les images IOSv-L2 (switch Cisco virtuel) ne sont pas téléchargeables légalement sans licence Cisco. Tu as **3 options** :

**Option A — GNS3 Marketplace** : cherche "Cisco IOSvL2" — parfois disponible via la communauté GNS3 (à utiliser à tes risques).

**Option B — Cisco DevNet Sandbox** : crée un compte gratuit Cisco DevNet, accès à des labs distants pré-configurés. https://developer.cisco.com/site/sandbox/

**Option C — Recourir à Open vSwitch** : pour ce premier lab, on peut simuler le comportement L2 avec des VMs Linux configurées en bridge. Plus chiant mais 100% légal.

**Pour ce soir, fais l'option B** : crée ton compte DevNet, c'est gratuit. Tu y reviendras pour les vrais labs Cisco. En parallèle, continue avec ce que tu peux faire avec Linux + VPCS dans EVE-NG (les nodes VPCS sont des "PC virtuels" hyper légers, parfaits pour tester du networking).

### Étape 7 — Premier lab avec VPCS (15 min)

VPCS (Virtual PC Simulator) est **inclus dans EVE-NG**, pas besoin de l'installer.

1. [ ] Sur l'interface web EVE-NG, clique sur "Add new lab"
2. [ ] Nom : `S1-J04-First-Lab`
3. [ ] Ouvre le lab
4. [ ] Ajoute 2 nodes VPCS (clic-droit dans la fenêtre → Node → VPCS) → nomme-les PC1 et PC2
5. [ ] Relie-les par un câble (clic-droit sur PC1 → Connection → vers PC2)
6. [ ] Démarre les 2 PCs (clic-droit → Start)
7. [ ] Double-clique sur PC1 (console s'ouvre) :
   ```
   PC1> ip 192.168.1.1/24
   PC1> save
   ```
8. [ ] Pareil sur PC2 :
   ```
   PC2> ip 192.168.1.2/24
   PC2> save
   ```
9. [ ] Sur PC1 :
   ```
   PC1> ping 192.168.1.2
   ```
10. [ ] Tu dois voir 5 réponses ✅

### Étape 8 — Documentation dans Obsidian (10 min)

- [ ] Note dans `Jeu-04-Switching-EVE-NG.md` :
  - Adresse IP de ton EVE-NG (en favori sur Safari aussi)
  - Mot de passe root SSH
  - Mot de passe admin web
  - Premier lab fait : screenshot du ping qui marche
- [ ] Astuce : ajoute ces infos aussi dans Aypona Keychain pour ne jamais les perdre

---

## 🏋️ Exercices de validation

1. **Pourquoi un switch est meilleur qu'un hub ?**
2. **Que se passe-t-il quand un switch reçoit une trame pour une MAC inconnue ?**
3. **Combien de broadcast domains avec 1 switch ?**
4. **Combien de collision domains avec un switch 24 ports tous occupés ?**
5. **Différence entre port access et port trunk ?**

<details>
<summary>📋 Solutions</summary>

1. Switch = 1 collision domain par port (full duplex possible), aiguillage par MAC (pas de flood inutile)
2. **Flood** sur tous les ports sauf celui d'arrivée → apprend la MAC quand la réponse revient
3. 1 seul (le switch propage les broadcasts)
4. 24 (1 par port)
5. Access = 1 seul VLAN sur le port (pour un PC). Trunk = plusieurs VLANs taggés (entre 2 switches)

</details>

---

## ⚠️ Pièges courants

- **Penser qu'un switch sépare les réseaux** : non, c'est le **routeur** qui sépare. Un switch propage les broadcasts.
- **Oublier qu'EVE-NG est une VM** : il faut qu'elle soit **démarrée** pour accéder à l'interface web.
- **Mots de passe** : différent pour SSH (root/<ton mdp>) et web (admin/eve par défaut). Confusion classique.
- **Performance EVE-NG** : si tes labs rament, augmente la RAM de la VM dans VMware Fusion settings (16 Go OK sur ton iMac).
- **Nested virtualization OUBLIÉE** : sans la case "Enable hypervisor applications", QEMU dans EVE-NG ne lance pas les images Cisco. Symptôme : nodes qui ne démarrent pas. Vérifie ce setting dans VMware Fusion.

---

## 📚 Ressources

- **EVE-NG official** : https://www.eve-ng.net/index.php/documentation/howtos/
- **EVE-NG cookbook** : https://www.eve-ng.net/index.php/documentation/ → Cookbook PDF
- **Cisco DevNet Sandbox** : https://developer.cisco.com/site/sandbox/
- **GNS3 Marketplace** (alternative) : https://www.gns3.com/marketplace
- **VPCS commands** : `help` dans la console VPCS pour voir toutes les commandes

---

## ✅ Checklist finale

- [ ] EVE-NG importé dans VMware Fusion
- [ ] Nested virtualization activée
- [ ] EVE-NG accessible via interface web (note l'IP)
- [ ] SSH fonctionnel sur EVE-NG
- [ ] Compte Cisco DevNet créé (pour labs Cisco plus tard)
- [ ] Premier lab VPCS : 2 PCs qui se pingent
- [ ] Doc dans Obsidian + mots de passe sauvés
- [ ] Score auto-éval /10
