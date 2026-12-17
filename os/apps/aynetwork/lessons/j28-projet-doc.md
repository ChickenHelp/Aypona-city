# 🎬 J28 — Projet : Doc finale & pitch vidéo

> **Semaine 4 · Jour 28 (dimanche) · 4h** · Track : Projet final · OFF dès 18h

## 🎯 Objectifs

- Produire la documentation complète du projet (README + schémas + configs)
- Exporter toutes les configurations dans un dossier portfolio
- Écrire le script du pitch vidéo (10 min)
- Enregistrer la vidéo de présentation

🎉 **C'est le livrable final qui ira dans ton portfolio sysadmin.** Quand un recruteur te demandera "tu as déjà conçu un réseau d'entreprise ?", tu pointeras ce projet.

---

## 📋 Plan de la journée

| Slot | Durée | Activité |
|------|-------|----------|
| 1 | 60 min | Exporter toutes les configs |
| 2 | 45 min | Finaliser les schémas et plans |
| 3 | 60 min | Rédiger le README principal |
| 4 | 45 min | Écrire le script du pitch |
| 5 | 45 min | Enregistrer la vidéo |
| 6 | 15 min | Upload portfolio + clôture |

---

## 📂 Partie 1 — Export configurations (60 min)

### Structure cible du dossier portfolio

```
~/Documents/Roadmap-Sysadmin-2026-2027/Mois-01-Juin/projet-final/
├── README.md                           # Le doc principal (point d'entrée)
├── schemas/
│   ├── topologie-globale.png
│   ├── topologie-site-A.png
│   ├── topologie-site-B.png
│   └── flux-wireguard.png
├── plan-adressage.md
├── configs/
│   ├── pfsense-A.xml                   # Backup pfSense
│   ├── pfsense-B.xml
│   ├── cisco-SW-L3-A.txt
│   ├── cisco-SW-ACC1.txt
│   ├── cisco-SW-ACC2.txt
│   ├── cisco-SW-DMZ.txt
│   ├── cisco-SW-ACC-B.txt
│   ├── bind-master-aypona.lab.zone
│   ├── bind-master-10.0.0.zone
│   ├── bind-named.conf.local
│   ├── nginx-aypona.conf
│   └── wireguard-pfsense-A-peer-B.txt
├── runbook.md                          # Procédures opérationnelles
├── tests-validation.md                 # Tests + résultats
├── pitch-script.md                     # Script de la vidéo
└── pitch.mp4                           # Vidéo finale
```

### Étape 1 — Export configs Cisco (15 min)

Sur chaque équipement Cisco du lab EVE-NG, fais `show running-config`, copie-colle dans un fichier propre :

Pour SW-L3-A :
```
SW-L3-A# show running-config
```

Copie tout, colle dans `configs/cisco-SW-L3-A.txt`. Pareil pour tous les autres switches.

💡 Astuce EVE-NG : tu peux aussi configurer un syslog vers un serveur Linux et exporter les configs via SCP/TFTP automatiquement.

### Étape 2 — Backup pfSense XML (10 min)

Sur chaque pfSense : **Diagnostics → Backup & Restore → Backup configuration → Download configuration as XML**.

Nomme :
- `pfsense-A-2026-06-28.xml`
- `pfsense-B-2026-06-28.xml`

⚠️ Ce fichier contient les **secrets** (PSK, clés, mots de passe en hash). Ne le publie pas sur GitHub public sans le purger d'abord !

### Étape 3 — Export BIND (5 min)

Sur srv-dns-01 :
```bash
sudo cp /etc/bind/named.conf.local ~/configs/bind-named.conf.local
sudo cp /etc/bind/db.aypona.lab ~/configs/bind-master-aypona.lab.zone
sudo cp /etc/bind/db.10.0.0 ~/configs/bind-master-10.0.0.zone

# SCP vers ton Mac
scp ~/configs/* jed@<mac-ip>:~/Documents/.../projet-final/configs/
```

### Étape 4 — Export nginx (3 min)

Sur srv-web-pub :
```bash
sudo cp /etc/nginx/sites-available/aypona ~/configs/nginx-aypona.conf
```

### Étape 5 — Export WireGuard (10 min)

WireGuard sur pfSense : **VPN → WireGuard → Tunnels** → édite ton tunnel → screenshot ou notes textuelles :

```
Tunnel name: Tunnel-vers-Site-B
Listen Port: 51820
Interface IP: 10.99.0.1/30
Public key (A): <publickey-A>

Peer:
- Description: pfSense-B
- Endpoint: <IP-publique-B>:51820
- Public key: <publickey-B>
- Allowed IPs: 10.99.0.2/32, 10.0.16.0/20
- Keepalive: 25
```

Stocke dans `configs/wireguard-pfsense-A-peer-B.txt`. **Ne mets PAS les clés privées dans le portfolio.** Tu peux mentionner "PrivateKey: redacted".

### Étape 6 — Snapshot complet (15 min)

- [ ] Sur EVE-NG : sauvegarde le lab (icône Save)
- [ ] Sur VMware Fusion : snapshot de chaque VM ("J28-final")
- [ ] Export du lab EVE-NG en .unl si tu veux le partager : Edit lab → Export

---

## 🖼️ Partie 2 — Schémas finalisés (45 min)

### Mise à jour des schémas

Reprends les schémas de J24 (draw.io), enrichis-les avec :

#### Schéma 1 : Topologie globale
- Les 2 sites avec leurs limites géographiques
- Internet entre les 2
- Tunnel WireGuard inter-site (10.99.0.0/30)
- Road-warrior (10.0.1.96/27)
- Annotations : OSPF, NAT, DNS

#### Schéma 2 : Détail Site A
- pfSense-A avec ses interfaces
- SW-L3-A et ses SVIs
- SW-ACC1, SW-ACC2, SW-DMZ
- Tous les VLANs (10, 20, 30, 40, 99, 100, 200) avec IPs
- Serveurs nommés

#### Schéma 3 : Détail Site B
- pfSense-B avec ses VLANs (20, 30, 99)
- SW-ACC-B
- PCs représentatifs

#### Schéma 4 : Flux WireGuard
- 2 endpoints publics
- Tunnel chiffré ESP / UDP/51820
- LANs derrière chaque endpoint
- OSPF circulant dans le tunnel

Exporte en PNG ou SVG haute résolution.

---

## 📝 Partie 3 — README principal (60 min)

Le `README.md` est le **point d'entrée** du projet. Il doit faire bonne impression en 30 secondes de scroll.

Modèle :

```markdown
# AyConsulting — Réseau d'entreprise multi-sites

> Projet final du parcours Sysadmin Juin 2026 — Conception et déploiement complet d'un réseau d'entreprise pour une société de conseil avec 2 sites (Paris HQ + Lyon antenne) et 10 télétravailleurs.

![Topologie globale](schemas/topologie-globale.png)

## 🎯 Objectifs du projet

Concevoir et déployer un réseau d'entreprise complet répondant à :
- 50 employés à Paris, 20 à Lyon
- Connectivité inter-sites sécurisée
- DMZ pour services publics (web, mail)
- Accès télétravail pour 10 commerciaux
- Wi-Fi invité isolé
- Préparation pour la VoIP

## 🏗️ Architecture

- **Routage** : OSPF Area 0 sur tunnel WireGuard inter-site
- **Firewall** : pfSense sur chaque site (open source)
- **Switch core** : Cisco L3 sur Site A (routage hardware)
- **Adressage** : VLSM dans 10.0.0.0/16 (/20 par site)
- **Services internes** : BIND9 master/slave, isc-dhcp-server, fichiers
- **DMZ** : nginx web + mail entrant (Postfix futur)
- **VPN** : WireGuard road-warrior + IPsec optionnel
- **Monitoring** : Uptime Kuma + Suricata IDS
- **Sécurité** : pfBlockerNG (DNSBL), fail2ban, nftables, ACL inter-VLAN

## 📊 Statistiques du projet

- **2 sites** géographiques
- **7 VLANs** sur Site A, **3** sur Site B
- **10 équipements** réseau (firewalls + switches)
- **6 serveurs** Linux
- **80 utilisateurs** finaux (50 fixes + 20 fixes + 10 nomades)

## 📁 Documentation

- [Plan d'adressage VLSM](plan-adressage.md)
- [Runbook opérationnel](runbook.md)
- [Tests de validation](tests-validation.md)
- [Configurations exportées](configs/)
- [Schémas](schemas/)

## 🎥 Présentation vidéo

Une démo de 10 minutes : [pitch.mp4](pitch.mp4)

## 🛠️ Stack technique

| Couche | Solution |
|--------|----------|
| OS firewalls | pfSense 2.7 (FreeBSD) |
| OS serveurs | Debian 12 |
| Routage | FRR / OSPF |
| VPN site-to-site | WireGuard |
| VPN remote access | WireGuard |
| DNS | BIND9 master/slave |
| DHCP | isc-dhcp-server |
| Web serveur | nginx 1.22 |
| IDS/IPS | Suricata 7 |
| Monitoring | Uptime Kuma |
| Virtualisation | VMware Fusion 13 + EVE-NG |

## 🧪 Lab et reproduction

L'intégralité du projet a été déployée dans **EVE-NG** (lab virtualisé) sur **VMware Fusion**. Le fichier `.unl` du lab est disponible dans `configs/lab.unl`.

## ✅ Tests de validation

Tous les flux suivants ont été testés et documentés :
- Connectivité inter-VLAN par site
- Tunnel WireGuard up (handshake régulier)
- OSPF Full neighbor entre les 2 pfSense
- DNS forward + reverse + transfert master/slave
- DHCP relay multi-VLAN
- Port forward DMZ
- Isolation GUEST
- Failover : panne pfSense-B simulée

Détails dans [tests-validation.md](tests-validation.md).

## 👨‍💻 Auteur

Jed — Technicien systèmes & réseaux  
Roadmap : Juin 2026 — Octobre 2027 (Helpdesk → Sysadmin → OSCP)

---

🎓 **Compétences mises en œuvre** : VLAN, STP, routage statique/OSPF, NAT, DHCP, DNS, VPN (WireGuard/IPsec/OpenVPN), Linux (Debian, BIND9, nginx, nftables, fail2ban, LVM, systemd), firewall (pfSense), IDS (Suricata), monitoring (Uptime Kuma), documentation technique.
```

### Runbook opérationnel

`runbook.md` — Procédures pour l'exploitation au quotidien :

```markdown
# Runbook AyConsulting

## Quotidien

### Vérifier l'état du tunnel WireGuard
- pfSense-A → Status → WireGuard → "Latest handshake" doit être < 2 min
- Si plus, restart le service

### Vérifier OSPF
- pfSense-A → Status → FRR → OSPF → Neighbor doit être Full

### Vérifier les alertes Uptime Kuma
- http://10.0.0.10:3001
- Tous les moniteurs doivent être verts

## Mensuel

### Backup pfSense
- Diagnostics → Backup & Restore → Download XML
- Stocker sur NAS / cloud

### Mise à jour pfSense
- System → Update
- Faire un backup AVANT
- Reboot après update

### Test de restauration
- 1 fois par mois, restore d'un backup dans une VM test

## Incidents

### Tunnel WireGuard down
1. pfSense-A → Status → WireGuard → vérifier handshake
2. Si WAN OK des 2 côtés mais pas de handshake :
   - Disable/Enable le tunnel
   - Vérifier les clés publiques (peer mis à jour ?)
   - Vérifier l'UDP/51820 sur les firewalls
3. Si toujours KO : capture Wireshark sur WAN

### DNS qui ne répond pas
1. Tester depuis srv-dns-01 : `dig @localhost aypona.lab`
2. Si KO : `systemctl status bind9`, `journalctl -u bind9`
3. Si OK localement mais KO depuis clients : vérifier `allow-recursion` et firewall

### Disque saturé sur srv-dns-01
1. `du -sh /*` pour identifier
2. Souvent /var/log : nettoyage logrotate
3. Si récurrent : étendre LVM (`lvextend -L +5G ...`)
```

### Tests de validation

`tests-validation.md` — Tableau des tests :

```markdown
# Tests de validation

| # | Test | Méthode | Résultat | Date |
|---|------|---------|----------|------|
| 1 | Inter-VLAN Site A | Ping VLAN10 ↔ VLAN20 | ✅ OK | 2026-06-25 |
| 2 | NAT sortie Internet | curl 8.8.8.8 depuis VLAN20 | ✅ OK | 2026-06-25 |
| 3 | ACL GUEST-DENY | Ping VLAN99 → VLAN10 | ✅ KO (attendu) | 2026-06-25 |
| 4 | Tunnel WG site-to-site | Ping 10.0.0.10 ↔ 10.0.16.10 | ✅ OK | 2026-06-26 |
| 5 | OSPF neighbor | Status FRR OSPF | ✅ Full | 2026-06-27 |
| 6 | DNS forward | dig @10.0.0.10 web.aypona.lab | ✅ 10.0.1.66 | 2026-06-27 |
| 7 | DNS reverse | dig @10.0.0.10 -x 10.0.0.10 | ✅ srv-dns-01.aypona.lab | 2026-06-27 |
| 8 | DNS slave AXFR | dig @10.0.0.11 aypona.lab | ✅ OK | 2026-06-27 |
| 9 | Port forward HTTPS | curl https://wan-ip → page DMZ | ✅ HTTP 200 | 2026-06-27 |
| 10 | WireGuard road-warrior | Mac → Tunnelblick → ping LAN | ✅ OK | 2026-06-21 |
| 11 | Suricata détecte scan | nmap depuis WAN | ✅ Alert | 2026-06-16 |
| 12 | fail2ban ban IP | 5 mauvais essais SSH | ✅ IP bannie | 2026-06-17 |
```

---

## 🎙️ Partie 4 — Script du pitch vidéo (45 min)

### Structure recommandée (10 min)

| Section | Durée | Contenu |
|---------|-------|---------|
| Intro | 30s | Qui je suis, qu'est-ce que ce projet |
| Cahier des charges | 1 min | Le besoin business |
| Architecture | 2 min | Schéma global expliqué |
| Choix techniques | 2 min | Pourquoi WireGuard, pfSense, OSPF |
| Démo live | 3 min | Show & tell : connectivité, services |
| Sécurité | 1 min | Suricata, fail2ban, segmentation |
| Conclusion | 30s | Apprentissages, suites possibles |

### Template du script

`pitch-script.md` :

```markdown
# Script pitch — AyConsulting Network Project (10 min)

## [00:00 - 00:30] INTRO

"Salut, je m'appelle Jed et je suis technicien systèmes & réseau en transition 
vers de l'admin sys. Aujourd'hui je vais te présenter le projet final que j'ai 
réalisé pour clôturer mon mois de juin 2026 sur le réseau : 
la conception et le déploiement d'un réseau d'entreprise pour une société 
fictive de conseil, sur 2 sites avec télétravail."

## [00:30 - 01:30] CAHIER DES CHARGES

[Affiche un slide ou note rapidement]
"AyConsulting, c'est :
- 50 employés à Paris, le siège
- 20 employés à Lyon, antenne commerciale
- 10 commerciaux nomades en télétravail
- Besoin d'accès mutualisé aux fichiers, intranet, mail
- Site web public à exposer, et mail entrant
- Wi-Fi invité pour les visiteurs sans accès au LAN
- Préparation pour la VoIP future"

## [01:30 - 03:30] ARCHITECTURE

[Affiche le schéma topologie-globale.png]

"L'architecture s'articule autour de 2 pfSense, un par site. 
- Site A à Paris : derrière pfSense, j'ai un switch L3 Cisco qui fait le 
  routage inter-VLAN à la vitesse hardware, avec 7 VLANs : serveurs, users, 
  management, VoIP préparé, invité Wi-Fi, DMZ pour les services publics, 
  et VPN pour les nomades.
- Site B à Lyon : plus simple, pfSense fait directement le routage 
  inter-VLAN sur 3 VLANs.
- Entre les deux : un tunnel WireGuard chiffré transitant par Internet, 
  par-dessus lequel je fais tourner OSPF pour que les routes se propagent 
  automatiquement.
- Pour les nomades : un autre tunnel WireGuard en mode road-warrior 
  vers pfSense-A."

## [03:30 - 05:30] CHOIX TECHNIQUES

"Pourquoi ces choix ?

**pfSense plutôt que Fortigate** : open source, suffisant pour 50-70 utilisateurs, 
GUI complète, plugins comme Suricata et pfBlockerNG. En PME, c'est imbattable.

**WireGuard plutôt que IPsec** : 
- 4000 lignes de code vs 400 000 pour IPsec
- Une seule suite crypto moderne, pas de négociation à débugger
- 10× plus rapide d'après les benchmarks
- Configuration en 10 lignes par côté
- Et pour le road-warrior : QR code pour le smartphone, ultra-simple

**OSPF par-dessus le tunnel** : 
- Si j'ouvre un 3ème site demain, les routes se propagent automatiquement
- Si le tunnel tombe et qu'on ajoute un MPLS de secours, OSPF bascule tout seul

**VLSM dans 10.0.0.0/16** : /20 par site, /16 total. Marge de 50% pour évolutions."

## [05:30 - 08:30] DÉMO LIVE

"Bon, du concret. Je vais sur pfSense-A : Status → WireGuard, 
tu vois le tunnel up, dernier handshake il y a 15 secondes.

Status → FRR → OSPF : neighbor pfSense-B en état Full, 
les routes du Site B apprises automatiquement.

Maintenant depuis un PC du Site A :
`ping 10.0.16.10` → ça pingue un PC du Site B via le tunnel. 3 hops.

`dig web.aypona.lab` → résolu localement par mon BIND interne.

Et la cerise : depuis Internet, je fais `curl https://<IP-publique-A>`, 
ça atterrit sur mon serveur web en DMZ.

Et un Uptime Kuma qui me monitore tout ça, avec une status page publique."

## [08:30 - 09:30] SÉCURITÉ

"Côté sécurité :
- Segmentation : 7 VLANs avec ACL inter-zones. Le VLAN invité ne peut 
  joindre que Internet, jamais les LAN internes.
- DMZ isolée : si le serveur web se fait compromettre, l'attaquant ne peut 
  pas pivoter vers le LAN (règle 'DMZ to LAN deny' avec exception pour les 
  retours TCP established).
- IDS Suricata sur le WAN avec règles ET Open. fail2ban sur tous les Linux. 
  pfBlockerNG qui bloque les pubs et malwares au niveau DNS.
- SSH par clé uniquement, port 22 limité au VLAN management."

## [09:30 - 10:00] CONCLUSION

"Ce que j'ai appris : le réseau n'est pas qu'un assemblage de cables et 
de VLANs, c'est avant tout un design. Avant de configurer, on dessine. 
Plan d'adressage VLSM, schémas, runbook, c'est ça qui fait la différence 
entre un junior et un confirmé.

Prochaine étape pour ce projet : HA pfSense en CARP pour la résilience, 
ajout de Postfix dans la DMZ, et migration progressive vers IPv6.

Merci pour ton attention !"
```

---

## 🎬 Partie 5 — Enregistrement vidéo (45 min)

### Outils

Sur ton iMac :
- **OBS Studio** (gratuit) : pour screencast + caméra
- **QuickTime Player** : intégré macOS, capture écran simple
- **iMovie** : pour le montage léger

### Setup

- Branche un micro casque ou utilise le micro intégré (test au préalable, qualité ok ?)
- Mode silencieux téléphone, mode Ne pas déranger Mac
- Ferme tous les onglets/notifications non liés au projet

### Conseils

- [ ] **Rép étiquette** : enregistre une 1ère prise complète sans interruption, même si tu bafouilles. Tu pourras corriger les pires moments au montage.
- [ ] **Affiche un seul écran** : oublie les écrans secondaires, ils déconcentrent.
- [ ] **Garde tes fenêtres prêtes** : pfSense, EVE-NG, terminal, schémas, prêts à être affichés instantanément. Pas de "attends je cherche".
- [ ] **Parle posément** : il vaut mieux 8 min claires que 10 min précipitées.
- [ ] **Ferme la vidéo proprement** : "Merci, n'hésite pas à me contacter si tu as des questions". Pas de "voilà, ben c'est fini quoi" 😅.

### Export

- Format : MP4 H.264, 1080p, 30 fps
- Bitrate audio : 192 kbps minimum
- Taille cible : < 200 Mo (sinon dur à partager)

### Stockage

- Sauvegarde dans `~/Documents/.../projet-final/pitch.mp4`
- Upload (optionnel mais conseillé) :
  - YouTube non listé (lien partageable, embed possible)
  - Vimeo
  - Ou héberger sur ton domaine perso si tu en as un

---

## 🎁 Partie 6 — Portfolio & clôture (15 min)

### Push sur GitHub

```bash
cd ~/Documents/Roadmap-Sysadmin-2026-2027/Mois-01-Juin/projet-final
git init
echo "configs/*.xml" >> .gitignore       # On ne commit pas les XML pfSense (secrets)
echo "*.key" >> .gitignore
echo "pitch.mp4" >> .gitignore           # Trop gros pour Git
git add .
git commit -m "Projet final : AyConsulting Network Project"

# Crée le repo sur GitHub (web ou CLI)
git remote add origin git@github.com:<ton-user>/ayconsulting-network.git
git branch -M main
git push -u origin main
```

### Lien CV

Ajoute dans ton CV / LinkedIn :
- **Projet personnel** : "AyConsulting Network Project — Conception et déploiement d'un réseau d'entreprise multi-sites avec pfSense, WireGuard, OSPF, BIND9. [Lien GitHub] [Lien démo vidéo]"

### Anki / Obsidian récap

Crée une note de synthèse dans Obsidian :
- Ce que tu as appris ce mois (gros points)
- Ce qui t'a posé problème et comment tu as débuggé
- Tes prochains apprentissages (juillet : AD + PowerShell)

### Auto-évaluation

```markdown
# Auto-éval Mois 1 — Juin 2026

## Score par compétence (sur 10)
- Adressage IP / VLSM : __/10
- Switching / VLAN / STP : __/10
- Routage statique : __/10
- Routage dynamique (OSPF) : __/10
- Linux base (Debian, systemd, perms) : __/10
- DNS (BIND9) : __/10
- DHCP : __/10
- Firewall (pfSense, nftables) : __/10
- VPN (WireGuard, IPsec, OpenVPN) : __/10
- Documentation / Design : __/10

## Total : __/100

## Ce que je referais autrement
- ...

## Mes prochains objectifs (juillet)
- ...
```

---

## 🏋️ Exercices de validation (méta)

1. **Pourquoi ne pas commit le XML pfSense sur GitHub public ?**
2. **À quoi sert un runbook ?**
3. **Une démo vidéo de 10 min est-elle longue ou courte selon les standards ?**
4. **Pourquoi un README "30s" est-il critique ?**
5. **Que mettre en lien dans ton CV ?**

<details>
<summary>📋 Solutions</summary>

1. Le XML contient des hash de mots de passe, PSK, clés privées chiffrées… Même hashés, on évite. Soit on purge avant export, soit on ne commit jamais.
2. Document opérationnel listant les procédures fréquentes (backup, vérifications) et les troubleshootings courants. Indispensable en équipe pour ne pas dépendre d'une seule personne.
3. **Courte mais bien**. Standard portfolio : 5-10 min. Plus long = perte d'attention. Garde l'essence.
4. Le recruteur/jury scrolle 30 secondes, lit la première phrase et un schéma. Si c'est confus, il passe. Le README doit "vendre" le projet en quelques secondes.
5. Lien GitHub + lien vidéo. Si la vidéo n'est pas publique, met juste GitHub. Si LinkedIn, tag "Featured" pour la mettre en avant.

</details>

---

## ⚠️ Pièges courants

- **Commit de secrets** : XML pfSense, clés privées WireGuard, mots de passe en clair. Toujours `.gitignore` AVANT le premier commit.
- **Vidéo trop longue** : au-delà de 12 min, tu perds 80% des viewers (stats YouTube). Coupe agressivement.
- **README sans schéma** : un mur de texte sans image = 0 click. Image en tête de README = engagement.
- **Pas de tests documentés** : "ça marche chez moi" ne vaut rien. La preuve = tests reproductibles avec résultat.
- **Documentation faite "à la fin"** : impossible de reconstituer 4 semaines après. **Documente au fur et à mesure**.
- **Aucune mise à jour** : un projet mis à jour récemment a 10× plus de valeur qu'un projet figé depuis 2 ans. Garde-le vivant.

---

## 📚 Ressources

- **Markdown guide** : https://www.markdownguide.org/
- **README templates** : https://github.com/othneildrew/Best-README-Template
- **OBS Studio** : https://obsproject.com/
- **GitHub portfolio examples** : https://github.com/topics/portfolio

---

## ✅ Checklist finale Semaine 4 + Mois 1

- [ ] Toutes les configs exportées dans `configs/`
- [ ] 4 schémas finaux dans `schemas/`
- [ ] `README.md` rédigé, attractif, image en tête
- [ ] `plan-adressage.md` à jour
- [ ] `runbook.md` créé avec procédures
- [ ] `tests-validation.md` tableau complet
- [ ] Script du pitch écrit dans `pitch-script.md`
- [ ] Vidéo enregistrée et exportée (`pitch.mp4`)
- [ ] Repo GitHub créé et pushé (sans secrets)
- [ ] Lien projet ajouté à ton CV / LinkedIn
- [ ] Auto-évaluation du mois remplie
- [ ] Note Obsidian de synthèse du mois
- [ ] 5 exercices de validation réussis
- [ ] Score auto-éval Mois 1 /100 noté

🎉🎉🎉 **MOIS 1 TERMINÉ !** 

Tu as construit :
- 28 leçons théoriques + pratiques
- Un lab EVE-NG complet avec 2 sites + WAN
- Maîtrise de 4 services (DNS, DHCP, nginx, monitoring)
- 3 VPN différents (IPsec, WireGuard, OpenVPN)
- Un projet complet documenté + vidéo

🛑 **18h dimanche → repos total bien mérité.**

📅 **Lundi 21h → Juillet 2026 commence** :
- Active Directory + Windows Server 2022
- PowerShell scripting
- GPO et profils itinérants
- Migration de N1 vers admin sys

Bravo Jed, c'est un mois qui aurait pris à beaucoup 3-6 mois sans cette discipline. 🚀
