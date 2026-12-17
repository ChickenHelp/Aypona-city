# 🔢 J02 — IPv4 & CIDR

> **Semaine 1 · Jour 2 · 2h** · Track : Réseau

## 🎯 Objectifs

- Comprendre la structure d'une IPv4 (32 bits, 4 octets)
- Maîtriser la notation CIDR et les masques de sous-réseau
- Calculer mentalement adresse réseau, broadcast, 1ère/dernière IP utilisable d'un sous-réseau en < 30 sec
- Distinguer plages publiques et privées

---

## 📖 Théorie

### Structure d'une IPv4

Une adresse IPv4 fait **32 bits**, découpés en **4 octets** (4 × 8 bits) séparés par des points.

```
192.168.1.10
 │   │   │  └─ 4ème octet (8 bits)
 │   │   └──── 3ème octet
 │   └──────── 2ème octet
 └──────────── 1er octet
```

Chaque octet va de **0 à 255** (2^8 = 256 valeurs).

**Total d'adresses IPv4** : 2^32 ≈ 4,29 milliards. C'est ce qui a causé l'épuisement IPv4 et la naissance d'IPv6.

### Masque de sous-réseau : à quoi ça sert

Une IP n'a pas de sens seule. Il faut savoir **quelle partie est le réseau** et **quelle partie est l'hôte**.

Le masque de sous-réseau fait ça en marquant avec des `1` la partie réseau et avec des `0` la partie hôte.

Exemple : **192.168.1.10 / 255.255.255.0**

```
IP    : 11000000.10101000.00000001.00001010 = 192.168.1.10
Masque: 11111111.11111111.11111111.00000000 = 255.255.255.0
        └────── réseau ──────┘└─ hôte ─┘
```

Donc :
- **Partie réseau** = 192.168.1.0
- **Partie hôte** = .10
- Toutes les machines qui ont le même 192.168.1.X sont sur le même réseau

### Notation CIDR (Classless Inter-Domain Routing)

Plus moderne et lisible que la notation décimale. On note **le nombre de bits à 1 dans le masque**.

- `/24` = 24 bits à 1 = `255.255.255.0`
- `/16` = 16 bits à 1 = `255.255.0.0`
- `/8` = 8 bits à 1 = `255.0.0.0`

C'est devenu **le standard**. Personne ne dit plus "255.255.255.0", on dit "/24".

### Tableau des masques courants (À MÉMORISER)

| CIDR | Masque décimal | Nb adresses | Hôtes utilisables |
|------|----------------|-------------|-------------------|
| /24 | 255.255.255.0 | 256 | 254 |
| /25 | 255.255.255.128 | 128 | 126 |
| /26 | 255.255.255.192 | 64 | 62 |
| /27 | 255.255.255.224 | 32 | 30 |
| /28 | 255.255.255.240 | 16 | 14 |
| /29 | 255.255.255.248 | 8 | 6 |
| /30 | 255.255.255.252 | 4 | 2 |

**Formule magique** : nb d'hôtes utilisables = **2^(32-CIDR) - 2**

Le `-2` correspond à :
- L'**adresse réseau** (tous bits hôte à 0) — non assignable à une machine
- L'**adresse de broadcast** (tous bits hôte à 1) — réservée à la diffusion

### Les 4 valeurs clés d'un sous-réseau

Pour chaque sous-réseau, sache calculer :

1. **Adresse réseau** : 1ère adresse, tous bits hôte à 0
2. **1ère IP utilisable** : adresse réseau + 1
3. **Dernière IP utilisable** : broadcast - 1
4. **Adresse de broadcast** : dernière adresse, tous bits hôte à 1

### Méthode rapide de calcul (la "magic number")

Pour un masque type /26 sur le 4ème octet :

1. **Bloc** = 256 - dernier octet du masque = 256 - 192 = **64**
2. Les sous-réseaux finissent par : .0, .64, .128, .192
3. Pour 192.168.10.100/26 → entre .64 et .128 → sous-réseau = 192.168.10.64/26
4. Broadcast = 192.168.10.127 (.128 - 1)
5. Plage utilisable = .65 à .126

### Plages privées (RFC 1918) à connaître par cœur

Adresses **non routables sur Internet**, réservées aux réseaux internes :

| Plage | CIDR | Usage typique |
|-------|------|---------------|
| 10.0.0.0 → 10.255.255.255 | 10.0.0.0/8 | Grandes entreprises |
| 172.16.0.0 → 172.31.255.255 | 172.16.0.0/12 | Moyennes entreprises |
| 192.168.0.0 → 192.168.255.255 | 192.168.0.0/16 | Domestique, PME |

🔹 **Autres plages spéciales à connaître** :
- **127.0.0.0/8** : loopback (`127.0.0.1` = localhost)
- **169.254.0.0/16** : APIPA (auto-config quand DHCP échoue sur Windows)
- **224.0.0.0/4** : multicast
- **255.255.255.255** : broadcast global

### Classes A/B/C (historique, mais à connaître pour les entretiens)

Avant CIDR, les IPs étaient regroupées en classes :

| Classe | Plage | Masque par défaut |
|--------|-------|------------------|
| A | 0.0.0.0 - 127.255.255.255 | /8 |
| B | 128.0.0.0 - 191.255.255.255 | /16 |
| C | 192.0.0.0 - 223.255.255.255 | /24 |
| D | 224.0.0.0 - 239.255.255.255 | Multicast |
| E | 240.0.0.0 - 255.255.255.255 | Réservée |

Aujourd'hui, on ne raisonne plus en classes — tout est en CIDR. Mais les recruteurs peuvent te poser la question.

---

## 🧪 Lab — Calcul mental & subnettingpractice.com

### Étape 1 — Drill table des masques (15 min)

- [ ] Memorise le tableau /24 → /30 (masque + hôtes utilisables)
- [ ] Récite à voix haute, sans regarder, 3 fois
- [ ] Repère le pattern : chaque cran de CIDR **divise par 2** le nombre d'hôtes

### Étape 2 — Exemple guidé (10 min)

Calcule à la main pour **192.168.10.0/26** :

- [ ] Combien d'adresses au total ? → **64** (2^(32-26) = 2^6)
- [ ] Hôtes utilisables ? → **62**
- [ ] Adresse réseau ? → **192.168.10.0**
- [ ] 1ère utilisable ? → **192.168.10.1**
- [ ] Dernière utilisable ? → **192.168.10.62**
- [ ] Broadcast ? → **192.168.10.63**
- [ ] Sous-réseau suivant si je découpe le /24 ? → **192.168.10.64/26**

Note tout dans Obsidian.

### Étape 3 — Exemple à toi (10 min)

Calcule pour **172.16.5.0/28** :

- [ ] Combien d'adresses au total ?
- [ ] Hôtes utilisables ?
- [ ] Adresse réseau ?
- [ ] 1ère utilisable ?
- [ ] Dernière utilisable ?
- [ ] Broadcast ?
- [ ] Sous-réseau suivant ?

Vérifie sur subnettingpractice.com.

<details>
<summary>📋 Solutions</summary>

- 16 adresses, 14 hôtes utilisables
- Réseau : 172.16.5.0
- 1ère : 172.16.5.1
- Dernière : 172.16.5.14
- Broadcast : 172.16.5.15
- Suivant : 172.16.5.16/28
</details>

### Étape 4 — Drill chronométré (45 min)

- [ ] Va sur https://subnettingpractice.com
- [ ] Niveau **"Medium"** d'abord
- [ ] Fais **20 questions**, chronomètre-toi
- [ ] Objectif : < 60 sec par question au début, < 30 sec à la fin
- [ ] Pour chaque question : calcule **mentalement** avant de cliquer

Si tu galères, recommence avec "Easy" 10 questions, puis remonte en "Medium".

### Étape 5 — Identification de plages privées (10 min)

Pour chaque IP, dis si elle est **publique** ou **privée** :

- [ ] 8.8.8.8
- [ ] 192.168.1.1
- [ ] 172.20.0.5
- [ ] 172.32.0.5 (piège !)
- [ ] 10.255.255.254
- [ ] 169.254.1.1
- [ ] 127.0.0.1

<details>
<summary>📋 Solutions</summary>

- 8.8.8.8 → publique (DNS Google)
- 192.168.1.1 → privée
- 172.20.0.5 → privée (dans 172.16.0.0/12)
- 172.32.0.5 → **publique** (172.32 n'est PAS dans 172.16-31)
- 10.255.255.254 → privée
- 169.254.1.1 → APIPA (privée spéciale)
- 127.0.0.1 → loopback (locale)
</details>

---

## 🏋️ Exercices de validation

1. Combien d'hôtes utilisables dans un **/22** ?
2. Quel est le masque décimal d'un **/29** ?
3. À quel sous-réseau /27 appartient l'IP **10.0.5.78** ?
4. Quelle est l'adresse de broadcast de **172.16.32.0/20** ?
5. Combien de sous-réseaux /28 dans un /24 ?
6. Quel CIDR minimum pour adresser 100 machines + extension future ?

<details>
<summary>📋 Solutions</summary>

1. 2^(32-22) - 2 = 1022 hôtes
2. /29 → 255.255.255.248
3. .78 est entre .64 et .96 → sous-réseau = **10.0.5.64/27**, broadcast = 10.0.5.95
4. /20 → bloc = 16 sur le 3ème octet → 172.16.32-47 → broadcast = **172.16.47.255**
5. 16 sous-réseaux (256/16 = 16)
6. /25 (126 hôtes utilisables, marge confortable) — un /26 (62 hôtes) ne suffit pas pour 100

</details>

---

## ⚠️ Pièges courants

- **Oublier le -2** : 2^n adresses, mais 2^n - 2 hôtes utilisables (sauf /31 et /32, cas spéciaux)
- **/31 pour les liens P2P** : depuis RFC 3021, on peut utiliser /31 pour les liaisons point-à-point (2 IPs sans broadcast). Cisco le supporte. Mais le grand classique reste /30.
- **172.x : seules 16.x à 31.x sont privées**. 172.32.x est publique.
- **Confondre adresse réseau et 1ère utilisable** : la première utilisable est réseau + 1, pas le réseau lui-même.
- **Calcul du bloc** : c'est `256 - octet_du_masque`, pas `2^CIDR`. Pour /26 (masque .192), bloc = 256-192 = 64.

---

## 📚 Ressources

- **Vidéo FR** : YouTube → "Cocadmin sous-réseaux"
- **Lecture FR** : it-connect.fr → "adressage IPv4 sous-réseaux"
- **Drill quotidien** : subnettingpractice.com + AyNetwork (module Subnetting, 27 questions)
- **Référence** : RFC 1918 (plages privées)

---

## ✅ Checklist finale

- [ ] Tableau /24 → /30 mémorisé sans triche
- [ ] Exemple guidé /26 calculé sans aide
- [ ] Exemple /28 résolu sur subnettingpractice.com
- [ ] 20 questions Medium subnettingpractice.com faites
- [ ] Temps moyen < 60 sec/question
- [ ] Plages privées (RFC 1918) connues par cœur
- [ ] 6 exercices de validation réussis
- [ ] Score auto-éval /10 noté
