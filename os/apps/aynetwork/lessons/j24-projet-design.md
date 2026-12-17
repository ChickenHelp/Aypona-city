# 📐 J24 — Projet final : design & plan d'adressage

> **Semaine 4 · Jour 24 · 2h** · Track : Projet final

## 🎯 Objectifs

- Designer l'architecture complète d'un réseau d'entreprise multi-sites
- Concevoir le plan d'adressage VLSM cohérent
- Choisir les technos (routage, VPN, services) selon le cahier des charges
- Produire le schéma de référence du projet

---

## 📋 Cahier des charges

### Contexte fictif

**AyConsulting** : société de conseil avec **2 sites** géographiques en France.

- **Site A — Paris (HQ)** : 50 employés, services internes (web, mail, fichiers)
- **Site B — Lyon** : 20 employés, antenne commerciale

### Besoins fonctionnels

1. **Connectivité inter-sites** : les employés Lyon doivent accéder aux ressources Paris (intranet, fichiers)
2. **Internet** : sortie Internet pour les 2 sites
3. **DMZ** : serveurs publics (site web public, mail entrant) hébergés à Paris
4. **Télétravail** : 10 commerciaux nomades doivent accéder au LAN Paris depuis chez eux
5. **Wi-Fi invité** : isolé du LAN interne sur les 2 sites
6. **Voix sur IP** (future) : prévoir VLAN dédié, prioritisation

### Besoins non-fonctionnels

- **Sécurité** : segmentation par VLANs, ACL inter-zones, firewall à chaque site, IDS/IPS
- **Résilience** : routes redondantes si possible, monitoring
- **Évolutivité** : prévoir 50% de capacité libre dans l'adressage
- **Coût** : open source de préférence (pfSense, Linux), pas de matériel premium

---

## 🏗️ Design global

### Topologie cible

```
                  Internet
                     │
                     │
                    WAN
       ┌─────────────────────────┐
       │                         │
       ▼                         ▼
   Site A (Paris)         Site B (Lyon)
   ┌──────────────┐       ┌──────────────┐
   │ pfSense-A    │═══════│ pfSense-B    │  ← Tunnel WireGuard site-to-site
   │ DMZ + VLANs  │       │ VLANs        │
   │ Serveurs     │       │              │
   └──────────────┘       └──────────────┘
        ▲
        │ Tunnel WG (road-warrior)
        │
   10 commerciaux télétravail
```

### Site A — Paris (HQ)

VLANs :
- **VLAN 10 — SERVERS** : serveurs internes (BIND, DHCP, fichiers)
- **VLAN 20 — USERS** : postes utilisateurs (50 employés)
- **VLAN 30 — MGMT** : management réseau (switches, AP, IPMI)
- **VLAN 40 — VOIP** : téléphonie IP (future)
- **VLAN 99 — GUEST** : Wi-Fi invité (isolé)
- **VLAN 100 — DMZ** : serveurs exposés (web public, mail entrant)
- **VLAN 200 — VPN** : subnet WireGuard road-warrior

### Site B — Lyon

VLANs :
- **VLAN 20 — USERS-B** : postes utilisateurs (20 employés)
- **VLAN 30 — MGMT** : management réseau
- **VLAN 99 — GUEST** : Wi-Fi invité
- *(pas de DMZ, pas de VPN road-warrior — tout passe par Paris)*

---

## 🔢 Plan d'adressage VLSM

### Préfixe global

On choisit **10.0.0.0/16** (65 536 IPs) comme préfixe d'AyConsulting, découpé en :
- `10.0.0.0/20` : Site A Paris (4096 IPs)
- `10.0.16.0/20` : Site B Lyon (4096 IPs)
- `10.0.32.0/20` : réservé futurs sites

### Détail Site A — 10.0.0.0/20

| VLAN | Usage | Besoin | CIDR | Plage utilisable | Gateway |
|------|-------|--------|------|------------------|---------|
| 10 | SERVERS | 20 | 10.0.0.0/27 | 10.0.0.1-30 | 10.0.0.1 |
| 20 | USERS | 50 | 10.0.0.64/26 | 10.0.0.65-126 | 10.0.0.65 |
| 30 | MGMT | 10 | 10.0.0.128/28 | 10.0.0.129-142 | 10.0.0.129 |
| 40 | VOIP | 50 (future) | 10.0.0.192/26 | 10.0.0.193-254 | 10.0.0.193 |
| 99 | GUEST | 30 | 10.0.1.0/27 | 10.0.1.1-30 | 10.0.1.1 |
| 100 | DMZ | 6 | 10.0.1.64/29 | 10.0.1.65-70 | 10.0.1.65 |
| 200 | VPN (WG) | 20 | 10.0.1.96/27 | 10.0.1.97-126 | 10.0.1.97 |

Reste libre : 10.0.1.128 → 10.0.15.255 (≈ 3700 IPs pour évolutions)

### Détail Site B — 10.0.16.0/20

| VLAN | Usage | Besoin | CIDR | Plage utilisable | Gateway |
|------|-------|--------|------|------------------|---------|
| 20 | USERS-B | 20 | 10.0.16.0/27 | 10.0.16.1-30 | 10.0.16.1 |
| 30 | MGMT | 5 | 10.0.16.32/28 | 10.0.16.33-46 | 10.0.16.33 |
| 99 | GUEST | 20 | 10.0.16.64/27 | 10.0.16.65-94 | 10.0.16.65 |

Reste libre : 10.0.16.96 → 10.0.31.255 (≈ 3900 IPs)

### Subnet tunnel WireGuard inter-site

- **10.99.0.0/30** : 2 IPs pour le P2P
  - 10.99.0.1 = pfSense-A (Paris)
  - 10.99.0.2 = pfSense-B (Lyon)

### Subnet WireGuard road-warrior (Paris)

- **10.0.1.96/27** (VLAN 200) : 30 IPs
  - 10.0.1.97 = serveur WG (pfSense-A endpoint)
  - 10.0.1.98 à 10.0.1.126 = clients nomades

---

## 🔌 Choix techniques

### Firewall / Routing

- **pfSense** sur chaque site (open source, suffisant pour 50 users)
- **OPNsense** comme alternative envisageable
- En cas d'évolution gros volume (DC, MPLS), passer à du matériel : Fortigate, Palo Alto

### Routage entre sites

**Décision** : **WireGuard** site-to-site (au lieu d'IPsec)
- ✅ Simple à configurer
- ✅ Performance maximale
- ✅ Pas de problème de NAT
- ⚠️ Standard "de facto" mais non-IETF — choix assumé

Sur le tunnel, on annonce les routes statiques :
- pfSense-A sait que pour atteindre 10.0.16.0/20, c'est via 10.99.0.2
- pfSense-B sait que pour atteindre 10.0.0.0/20, c'est via 10.99.0.1

(Alternative plus avancée : OSPF par-dessus le tunnel, vu en J27 pour le bonus.)

### Routage interne par site

**Décision** : **Switch L3** ou **pfSense en routeur inter-VLAN** ?
- Site A : Switch L3 (perf hardware, supporte les 50+ users + VoIP future)
- Site B : pfSense suffit (< 20 users)

### VPN nomade

**WireGuard road-warrior** sur pfSense-A (Paris uniquement)
- 10 clés clients pré-générées
- Chaque commercial reçoit son fichier `.conf` ou QR code

### Services internes (à Paris)

- **DNS** : BIND9 master sur srv-dns-01 (10.0.0.10) + slave srv-dns-02 (10.0.0.11)
- **DHCP** : isc-dhcp-server sur srv-dhcp-01 (10.0.0.20), relay configuré sur tous les VLANs
- **Fichiers** : Samba ou NFS sur srv-files-01 (10.0.0.30)
- **Mail interne** : Postfix sur srv-mail-01 (10.0.0.40) — pour J27

### Services en DMZ

- **Web public** : nginx sur srv-web-pub (10.0.1.66) — port 80/443 redirigés
- **Mail entrant** : Postfix MX sur srv-mx (10.0.1.67) — port 25 redirigé

### Wi-Fi invité

- VLAN 99 isolé : pas d'accès aux VLANs internes
- Captive portal sur pfSense (limite à 100 Mbps, max 4h par session)

### Sécurité

- Suricata IDS sur pfSense-A WAN
- pfBlockerNG DNSBL pour bloquer pubs/malware
- fail2ban sur tous les serveurs Linux
- SSH par clé uniquement, port 22 limité au VLAN MGMT
- Backup quotidien (cron + script) vers un disque LVM dédié

---

## 🧪 Lab J24 — Produire les artefacts du design

### Étape 1 — Schéma topologique (45 min)

Outil recommandé : **draw.io** (gratuit, https://app.diagrams.net/) ou **Excalidraw** (https://excalidraw.com/).

Crée un schéma qui montre :
- [ ] Les 2 sites avec leurs limites
- [ ] Internet entre les 2
- [ ] Le tunnel WireGuard site-to-site
- [ ] Le tunnel road-warrior depuis les commerciaux
- [ ] Les VLANs à chaque site (encadrés)
- [ ] Les principaux serveurs (DNS, DHCP, web public…)
- [ ] La DMZ clairement identifiée

Exporte en PNG ou SVG. Stocke dans :
```
~/Documents/Roadmap-Sysadmin-2026-2027/Mois-01-Juin/projet-final/schema.png
```

### Étape 2 — Tableau Excel/markdown du plan d'adressage (20 min)

Recopie les tableaux ci-dessus dans un fichier propre :
```
~/Documents/Roadmap-Sysadmin-2026-2027/Mois-01-Juin/projet-final/plan-adressage.md
```

Ajoute des annotations :
- Pourquoi tel CIDR pour tel VLAN
- Marge laissée pour évolutions
- IPs réservées aux serveurs (allocation statique)

### Étape 3 — Liste des équipements (15 min)

`equipements.md` :

```markdown
# Équipements du projet

## Site A — Paris
| Rôle                | Hardware                  | OS              | IP                |
|---------------------|---------------------------|-----------------|-------------------|
| Firewall/routeur    | pfSense (VM EVE-NG)       | FreeBSD         | WAN ext + GW VLAN |
| Switch L3 (core)    | Cisco IOSvL2 EVE-NG       | IOS             | SVIs              |
| Switches L2 (acces) | 2x Cisco IOSvL2 EVE-NG    | IOS             | VLAN MGMT         |
| DNS Master          | VM Debian                 | Debian 12       | 10.0.0.10         |
| DNS Slave           | VM Debian                 | Debian 12       | 10.0.0.11         |
| DHCP                | VM Debian                 | Debian 12       | 10.0.0.20         |
| Fichiers            | VM Debian                 | Debian 12       | 10.0.0.30         |
| Web public (DMZ)    | VM Debian                 | Debian 12       | 10.0.1.66         |

## Site B — Lyon
| Rôle                | Hardware                  | OS              | IP                |
|---------------------|---------------------------|-----------------|-------------------|
| Firewall/routeur    | pfSense (VM EVE-NG)       | FreeBSD         | WAN ext + GW VLAN |
| Switch L2           | Cisco IOSvL2 EVE-NG       | IOS             | VLAN MGMT         |
```

### Étape 4 — Risques et limitations (15 min)

`risques.md` :

```markdown
# Risques identifiés et mitigations

## R1 — Panne du lien WireGuard inter-site
- Impact : Site B isolé du réseau Paris
- Mitigation : monitoring (Uptime Kuma), 4G de secours sur Site B en option payante

## R2 — Compromis d'un serveur DMZ
- Impact : pivot potentiel vers le LAN si segmentation mal faite
- Mitigation : règles firewall strictes DMZ→LAN deny, Suricata sur le flux, mises à jour auto

## R3 — Perte de l'auth WireGuard road-warrior
- Impact : nomades sans accès
- Mitigation : 2ème serveur WireGuard sur Site B en hot-standby (futur), backup des configs

## R4 — Disque de backup plein
- Impact : pas de backup → perte de données en cas d'incident
- Mitigation : monitoring espace disque (healthcheck.sh) + alerte email
```

### Étape 5 — Planning des prochains jours (5 min)

```
J25 → Build Site A complet dans EVE-NG (1 grosse soirée)
J26 → Build Site B + tunnel WireGuard inter-sites
J27 → Services internes : DNS master/slave + DMZ
J28 → Documentation finale + pitch vidéo
```

---

## 🏋️ Exercices de validation

1. **Pourquoi un /20 par site et pas /24 ?**
2. **Quel est le total de VLANs sur Site A ?**
3. **Quel est le subnet utilisé pour le tunnel WG inter-site ?**
4. **Pourquoi le switch L3 sur Site A et pas Site B ?**
5. **Pourquoi DNS slave nécessaire ?**
6. **Que fait pfBlockerNG ?**

<details>
<summary>📋 Solutions</summary>

1. /20 (4096 IPs) laisse de la marge confortable pour évolutions (futurs VLANs, VoIP, IoT, etc.). /24 (254 IPs) serait trop juste avec 50 users + serveurs + DMZ + VPN.
2. 7 VLANs (10, 20, 30, 40, 99, 100, 200)
3. 10.99.0.0/30 (2 IPs utilisables, parfait pour P2P)
4. Site A a 50+ users + VoIP future = besoin de perf hardware pour le routage inter-VLAN. Site B 20 users = pfSense suffit pour faire les SVI en software.
5. Résilience : si master tombe, slave répond. Aussi répartition de charge pour les requêtes des clients.
6. Filtre DNS et IP (blacklists) : bloque les pubs, malwares, phishing au niveau du résolveur. Réduit drastiquement le trafic indésirable et améliore la sécurité.

</details>

---

## ⚠️ Pièges courants

- **VLSM mal aligné** : choisir un CIDR qui ne tombe pas sur une frontière de bloc (ex: /27 commençant à .50). Mauvais. Toujours respecter les multiples de la taille.
- **Subnet du tunnel qui chevauche un LAN** : crash garanti. Le subnet WG doit être différent de tout autre.
- **Penser RFC 1918 = sécurité** : non, les plages privées ne sont pas magiques. Tu peux toujours te faire compromettre depuis l'intérieur. Segmentation et ACL restent obligatoires.
- **Oublier la VoIP future** : si tu redimensionnes le LAN USERS au plus juste, tu galéreras à ajouter les téléphones IP plus tard. Mieux prévoir trop large que pas assez.
- **Single point of failure** : si pfSense-A tombe, Site A est dans le noir. En prod sérieuse : HA pfSense (CARP).

---

## 📚 Ressources

- **draw.io** : https://app.diagrams.net/ (schémas réseau)
- **Excalidraw** : https://excalidraw.com/ (style "tableau blanc")
- **Subnet calculator** : http://www.subnet-calculator.com/cidr.php
- **Modèles de design Cisco** : https://www.cisco.com/c/en/us/td/docs/solutions/Enterprise/Campus/

---

## ✅ Checklist finale

- [ ] Cahier des charges relu et compris
- [ ] Schéma topologique réalisé (draw.io / Excalidraw)
- [ ] Plan d'adressage VLSM finalisé et documenté
- [ ] Liste des équipements / VMs
- [ ] Risques identifiés et mitigations notées
- [ ] Planning J25 → J28 clair
- [ ] Tout est centralisé dans `~/Documents/Roadmap-Sysadmin-2026-2027/Mois-01-Juin/projet-final/`
- [ ] 6 exercices de validation réussis
- [ ] Score auto-éval /10
