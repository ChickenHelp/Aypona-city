# 🧮 J03 — VLSM & IPv6

> **Semaine 1 · Jour 3 · 2h** · Track : Réseau

## 🎯 Objectifs

- Maîtriser le VLSM (Variable Length Subnet Mask) pour découper un réseau efficacement
- Concevoir un plan d'adressage VLSM pour un cas réel
- Comprendre la structure et les types d'adresses IPv6
- Savoir compresser une adresse IPv6

---

## 📖 Théorie — VLSM

### Pourquoi le VLSM ?

Sans VLSM, tous tes sous-réseaux ont la même taille. Conséquence : gâchis énorme.

**Exemple sans VLSM** : tu as 192.168.1.0/24 et 4 services :
- Marketing : 60 utilisateurs
- IT : 25 utilisateurs
- Direction : 10 utilisateurs
- Liaison routeur-routeur : 2 IPs

Si tu fais "à l'arrache" avec des /26 partout (64 IPs chacun), tu utilises tout le /24 pour ça. Et pour la liaison P2P qui n'a besoin que de 2 IPs, tu en gâches 62.

**Avec VLSM** : chaque service a la taille **exacte** qu'il lui faut. Tu adresses tous les services et il te reste de la place pour évoluer.

### Méthode VLSM en 3 étapes

1. **Liste les besoins par ordre décroissant** (du plus grand au plus petit)
2. **Pour chaque besoin** : choisis le **plus petit CIDR qui contient** le nombre d'hôtes nécessaires
3. **Alloue depuis le début** de la plage, puis avance

### Exemple guidé complet

**Donnée** : tu disposes de **192.168.50.0/24** (256 IPs). Tu dois adresser :
- Service A : 60 hôtes
- Service B : 25 hôtes
- Service C : 10 hôtes
- Liaison P2P routeur-routeur : 2 hôtes

**Étape 1** — Tri (déjà fait : 60, 25, 10, 2).

**Étape 2** — Choix du CIDR pour chaque :
- 60 hôtes → /26 (62 utilisables, parfait)
- 25 hôtes → /27 (30 utilisables, OK)
- 10 hôtes → /28 (14 utilisables, OK)
- 2 hôtes → /30 (2 utilisables, parfait)

**Étape 3** — Allocation depuis 192.168.50.0 :

| Service | CIDR | Plage | Broadcast |
|---------|------|-------|-----------|
| A (60 hôtes) | 192.168.50.0/26 | .1 → .62 | .63 |
| B (25 hôtes) | 192.168.50.64/27 | .65 → .94 | .95 |
| C (10 hôtes) | 192.168.50.96/28 | .97 → .110 | .111 |
| P2P (2 hôtes) | 192.168.50.112/30 | .113 → .114 | .115 |

**Reste disponible** pour évolutions : 192.168.50.116 → .255 (140 IPs).

### Pourquoi commencer par les plus gros ?

Si tu commences par le /30 puis tu veux placer le /26, tu risques de te coincer (chaque sous-réseau doit commencer sur un multiple de sa taille). En commençant par le plus gros, l'alignement marche tout seul.

---

## 📖 Théorie — IPv6 (bases)

### Pourquoi IPv6 ?

- IPv4 a **4,29 milliards** d'adresses → épuisé depuis 2011
- IPv6 a **3,4 × 10^38** adresses → effectivement infini
- IPv6 simplifie le routage, supprime le NAT (en théorie), améliore la sécurité (IPsec natif)

**Réalité 2026** : adoption ~45% mondialement. Cohabitation IPv4/IPv6 (dual-stack) reste la norme. Tu **dois** connaître IPv6 sans être expert.

### Structure d'une IPv6

128 bits = **8 groupes de 4 chiffres hexadécimaux** séparés par `:`.

```
2001:0db8:85a3:0000:0000:8a2e:0370:7334
```

Chaque groupe représente 16 bits (4 hex × 4 bits = 16 bits).

### Règles de compression

**Règle 1** — Les zéros en tête de chaque groupe peuvent être omis :
```
2001:0db8:85a3:0000:0000:8a2e:0370:7334
→ 2001:db8:85a3:0:0:8a2e:370:7334
```

**Règle 2** — Une seule série consécutive de groupes "0" peut être remplacée par `::` :
```
2001:db8:85a3:0:0:8a2e:370:7334
→ 2001:db8:85a3::8a2e:370:7334
```

⚠️ Le `::` ne peut apparaître **qu'une seule fois** par adresse (sinon ambigu).

### Types d'adresses IPv6 à connaître

| Type | Préfixe | Équivalent IPv4 | Usage |
|------|---------|----------------|-------|
| **Loopback** | `::1/128` | 127.0.0.1 | Machine locale |
| **Link-local** | `fe80::/10` | 169.254.x.x (APIPA) | Communications sur le segment local |
| **Unique Local (ULA)** | `fc00::/7` | 192.168.x.x, 10.x.x.x | Réseaux privés |
| **Global Unicast** | `2000::/3` | IP publique | Communication Internet |
| **Multicast** | `ff00::/8` | 224.0.0.0/4 | Diffusion à un groupe |

### Différences clés IPv4 → IPv6

🔹 **Pas de broadcast** → remplacé par **multicast**
🔹 **Pas de NAT** (en théorie, chaque device a une IP publique)
🔹 **SLAAC** (StateLess Address AutoConfiguration) : un host peut s'auto-configurer une IP sans DHCP, en combinant le préfixe annoncé par le routeur (Router Advertisement) et son ID d'interface
🔹 **DHCPv6** existe mais souvent optionnel (SLAAC suffit pour beaucoup de cas)
🔹 **ICMPv6** remplace ARP avec **Neighbor Discovery Protocol (NDP)**
🔹 Notation CIDR conservée : `2001:db8::/32`

### Adresse link-local

Chaque interface IPv6 active a **automatiquement** une adresse `fe80::xxxx`. Sans aucune config. C'est utile pour les communications de proximité (routage entre routeurs, par exemple).

Sur Mac : `ifconfig en0 | grep inet6` te montre la link-local.

---

## 🧪 Lab — VLSM pratique + IPv6 découverte

### Lab 1 — VLSM (45 min)

**Donnée** : tu disposes de **172.16.40.0/24**. Tu dois adresser :

- LAN principal : 100 hôtes
- LAN secondaire : 50 hôtes
- DMZ : 6 serveurs
- Lien WAN P2P : 2 hôtes

À faire :

- [ ] Trie les besoins du plus grand au plus petit
- [ ] Choisis le CIDR pour chaque
- [ ] Alloue les plages dans le tableau ci-dessous (à recopier dans Obsidian)
- [ ] Vérifie qu'il n'y a pas de chevauchement
- [ ] Calcule combien d'IPs restent disponibles pour évolutions

| Service | Besoin | CIDR | Plage utilisable | Broadcast |
|---------|--------|------|------------------|-----------|
| LAN principal | 100 | ? | ? | ? |
| LAN secondaire | 50 | ? | ? | ? |
| DMZ | 6 | ? | ? | ? |
| WAN P2P | 2 | ? | ? | ? |

<details>
<summary>📋 Solution</summary>

| Service | Besoin | CIDR | Plage utilisable | Broadcast |
|---------|--------|------|------------------|-----------|
| LAN principal | 100 | 172.16.40.0/25 | .1 → .126 | .127 |
| LAN secondaire | 50 | 172.16.40.128/26 | .129 → .190 | .191 |
| DMZ | 6 | 172.16.40.192/29 | .193 → .198 | .199 |
| WAN P2P | 2 | 172.16.40.200/30 | .201 → .202 | .203 |

Reste : 172.16.40.204 → .255 (52 IPs disponibles).
</details>

### Lab 2 — VLSM "ton cas réel" (15 min)

Imagine que tu adresses **ton homelab**. Tu disposes de **10.50.0.0/24**.

Besoins :
- VLAN PROD : 50 hôtes
- VLAN DEV : 20 hôtes
- VLAN MGMT (admin) : 10 hôtes
- VLAN DMZ : 4 serveurs
- Lien routeur-firewall : 2 IPs

- [ ] Construis le plan d'adressage VLSM dans Obsidian
- [ ] Garde-le précieusement, on l'utilisera dans les labs EVE-NG cette semaine

### Lab 3 — IPv6 sur ton Mac (15 min)

- [ ] Terminal : `ifconfig en0 | grep inet6`
- [ ] Identifie ta link-local (`fe80::...`)
- [ ] Identifie ton IPv6 globale si tu en as une (commence par `2`)
- [ ] Note dans Obsidian la différence

### Lab 4 — Compression IPv6 à la main (15 min)

Compresse au maximum chaque adresse :

1. [ ] `2001:0db8:0000:0000:0000:ff00:0042:8329`
2. [ ] `fe80:0000:0000:0000:0202:b3ff:fe1e:8329`
3. [ ] `2001:0db8:0000:0000:abcd:0000:0000:1234`

<details>
<summary>📋 Solutions</summary>

1. `2001:db8::ff00:42:8329`
2. `fe80::202:b3ff:fe1e:8329`
3. `2001:db8::abcd:0:0:1234` (attention : un seul `::` autorisé, je choisis la série la plus longue à compresser)

</details>

---

## 🏋️ Exercices de validation

1. **Le plus grand sous-réseau qu'on peut allouer dans un /25 sans rogner sur le reste ?**
2. **Pour 200 hôtes, quel CIDR minimum ?**
3. **À quoi sert l'adresse `fe80::1` ?**
4. **Combien de bits dans une adresse IPv6 ?**
5. **Compressez : `2001:0db8:0000:0000:0000:0000:0000:0001`**
6. **Différence entre SLAAC et DHCPv6 ?**

<details>
<summary>📋 Solutions</summary>

1. /26 (62 hôtes utilisables) — un /25 contient deux /26
2. /24 (254 hôtes) — un /25 ne suffit pas (126)
3. Adresse link-local IPv6 (équivalent APIPA en IPv4), utilisée sur le segment local
4. 128 bits
5. `2001:db8::1`
6. SLAAC = auto-config sans serveur (l'hôte génère son IP à partir du préfixe annoncé par le routeur). DHCPv6 = serveur central qui distribue les IPs (comme DHCPv4)

</details>

---

## ⚠️ Pièges courants

- **VLSM : commencer par le plus petit** → tu te coinces. **Toujours du plus gros au plus petit.**
- **Oublier qu'un sous-réseau commence sur un multiple de sa taille** : un /28 doit commencer à .0, .16, .32... pas à .10.
- **`::` deux fois dans une IPv6** : interdit, ambigu.
- **Penser qu'IPv6 supprime ARP** : faux. ARP est remplacé par **NDP** (Neighbor Discovery Protocol) via ICMPv6.
- **Adresse loopback IPv6** : c'est `::1`, pas `::0`. `::0` (ou `::`) c'est l'adresse "non spécifiée".
- **Confondre Unique Local (`fc00::/7`) et Link-local (`fe80::/10`)** : ULA = équivalent 192.168 (routable dans ton entreprise), link-local = équivalent APIPA (segment local uniquement).

---

## 📚 Ressources

- **Lecture FR** : it-connect.fr → "VLSM"
- **Lecture FR** : it-connect.fr → "IPv6 introduction"
- **Drill** : AyNetwork modules Subnetting et OSI/TCP-IP
- **Outil** : http://www.subnet-calculator.com pour vérifier tes calculs

---

## ✅ Checklist finale

- [ ] Méthode VLSM (3 étapes) maîtrisée
- [ ] Lab 1 (172.16.40.0/24) résolu sans aide
- [ ] Lab 2 (homelab 10.50.0.0/24) documenté dans Obsidian
- [ ] Lab 3 (link-local sur Mac) trouvée
- [ ] Lab 4 (compression IPv6) : 3 adresses correctement compressées
- [ ] 5 types d'adresses IPv6 connus (loopback, link-local, ULA, global, multicast)
- [ ] 6 exercices de validation réussis
- [ ] Score auto-éval /10
