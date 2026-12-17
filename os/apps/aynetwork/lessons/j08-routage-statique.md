# 🛣️ J08 — Routage statique & AD

> **Semaine 2 · Jour 8 · 2h** · Track : Réseau

## 🎯 Objectifs

- Comprendre comment un routeur prend ses décisions de routage
- Configurer des routes statiques sur un routeur Cisco
- Maîtriser la notion de Distance Administrative (AD)
- Savoir lire et interpréter une table de routage

---

## 📖 Théorie

### Qu'est-ce qu'une route ?

Une **route** = une instruction qui dit au routeur : "pour atteindre tel réseau, envoie le paquet vers tel next-hop (prochain saut)".

Format simplifié :
```
Réseau destination + masque → Next-hop (ou interface de sortie)
```

Exemple :
```
192.168.20.0/24 → 10.0.0.2
```
Veut dire : *"pour tout paquet destiné à 192.168.20.x, envoie-le à 10.0.0.2"*.

### La table de routage

Chaque routeur a une **table de routage** qu'il consulte pour chaque paquet entrant. Il cherche **la route la plus spécifique** (longest prefix match).

Exemple :
```
S    0.0.0.0/0       via 192.0.2.1     ! Route par défaut
C    192.168.1.0/24  directly connected, Gi0/0
S    10.0.0.0/8      via 192.168.1.254
S    10.20.0.0/24    via 192.168.1.253
```

Pour un paquet vers `10.20.0.5` :
- Match `0.0.0.0/0` (catch-all)
- Match `10.0.0.0/8`
- Match `10.20.0.0/24` ← **gagnant** (préfixe le plus long)

### Types de routes (notation Cisco)

| Code | Type | Source |
|------|------|--------|
| **C** | Connected | Directement branché à une interface up |
| **L** | Local | IP de l'interface elle-même |
| **S** | Static | Configuré manuellement |
| **S*** | Default static | `ip route 0.0.0.0 0.0.0.0 X.X.X.X` |
| **R** | RIP | Routage dynamique RIP |
| **O** | OSPF | Routage dynamique OSPF |
| **D** | EIGRP | Routage dynamique EIGRP (Cisco) |
| **B** | BGP | Routage dynamique BGP |

### Distance Administrative (AD)

Si plusieurs sources te donnent la même route (ex : OSPF dit "X via Y" et une route statique dit "X via Z"), comment choisir ? Par la **Distance Administrative** : plus c'est petit, plus c'est fiable.

| Source | AD |
|--------|-----|
| Connected | 0 |
| Static | 1 |
| EIGRP (interne) | 90 |
| OSPF | 110 |
| RIP | 120 |
| EIGRP (externe) | 170 |
| BGP (externe) | 20 |
| BGP (interne) | 200 |
| Inconnu | 255 (inutilisable) |

🔹 Plus l'AD est petite, plus la route est **préférée**. La route statique gagne presque toujours.

### Route par défaut (default route)

C'est la route catch-all : "si rien d'autre ne matche, envoie là". Notation :
```
ip route 0.0.0.0 0.0.0.0 <next-hop>
```

Indispensable sur un routeur connecté à Internet : sans elle, tout trafic vers une destination inconnue (= Internet) est dropé.

### Floating Static Route (route flottante)

Astuce : configurer une route statique avec une AD plus haute, pour qu'elle soit **utilisée seulement si la route dynamique tombe**. Backup automatique.

```
ip route 0.0.0.0 0.0.0.0 192.0.2.1 200
```
AD = 200 → utilisée uniquement si OSPF/EIGRP perd sa route.

### Syntaxe Cisco

```
! Route statique simple
ip route <réseau> <masque> <next-hop>

! Route via interface de sortie
ip route <réseau> <masque> <interface>

! Route par défaut
ip route 0.0.0.0 0.0.0.0 <next-hop>

! Route avec AD personnalisée (route flottante)
ip route 10.20.0.0 255.255.255.0 192.168.1.254 200
```

---

## 🧪 Lab — 3 routeurs en série + routage statique

### Topologie

```
PC1 ──── R1 ──── R2 ──── R3 ──── PC2
192.168.1.10/24  10.0.0.0/30      192.168.3.10/24
                    10.0.1.0/30
```

- **PC1** : 192.168.1.10, GW = 192.168.1.1 (R1)
- **R1** : Gi0/0 = 192.168.1.1/24, Gi0/1 = 10.0.0.1/30
- **R2** : Gi0/0 = 10.0.0.2/30, Gi0/1 = 10.0.1.1/30
- **R3** : Gi0/0 = 10.0.1.2/30, Gi0/1 = 192.168.3.1/24
- **PC2** : 192.168.3.10, GW = 192.168.3.1 (R3)

### Setup EVE-NG

- [ ] Nouveau lab : `S2-J08-StaticRouting`
- [ ] 3 routeurs Cisco (IOSv ou vIOS)
- [ ] 2 PCs VPCS
- [ ] Câblage selon la topologie

### Configuration R1

```
enable
configure terminal
hostname R1

interface Gi0/0
 ip address 192.168.1.1 255.255.255.0
 no shutdown

interface Gi0/1
 ip address 10.0.0.1 255.255.255.252
 no shutdown

! Routes statiques pour atteindre les réseaux distants
ip route 10.0.1.0 255.255.255.252 10.0.0.2
ip route 192.168.3.0 255.255.255.0 10.0.0.2

end
write
```

### Configuration R2

```
enable
configure terminal
hostname R2

interface Gi0/0
 ip address 10.0.0.2 255.255.255.252
 no shutdown

interface Gi0/1
 ip address 10.0.1.1 255.255.255.252
 no shutdown

! Routes statiques
ip route 192.168.1.0 255.255.255.0 10.0.0.1
ip route 192.168.3.0 255.255.255.0 10.0.1.2

end
write
```

### Configuration R3

```
enable
configure terminal
hostname R3

interface Gi0/0
 ip address 10.0.1.2 255.255.255.252
 no shutdown

interface Gi0/1
 ip address 192.168.3.1 255.255.255.0
 no shutdown

! Routes statiques
ip route 10.0.0.0 255.255.255.252 10.0.1.1
ip route 192.168.1.0 255.255.255.0 10.0.1.1

end
write
```

### Configuration PCs

```
PC1> ip 192.168.1.10/24 192.168.1.1
PC1> save

PC2> ip 192.168.3.10/24 192.168.3.1
PC2> save
```

### Tests

- [ ] **Test 1** — PC1 ping PC2 (192.168.3.10) → doit fonctionner ✅
- [ ] **Test 2** — Sur R1 : `show ip route` → tu dois voir les routes S vers 10.0.1.0/30 et 192.168.3.0/24
- [ ] **Test 3** — Sur PC1 : `trace 192.168.3.10` → tu dois voir 3 hops (R1, R2, R3)
- [ ] **Test 4** — Sur R2 : `show ip route` → bien noter le code C pour les directly connected et S pour les statiques

### Étape bonus — Route par défaut

Ajoute une route par défaut sur R1 :
```
ip route 0.0.0.0 0.0.0.0 10.0.0.2
```

- [ ] `show ip route` sur R1 → tu vois maintenant `S*` (default static)
- [ ] Supprime les 2 routes statiques précédentes → ping PC2 marche encore (car la default route catch-all)

### Étape bonus 2 — Route flottante

Crée une route flottante sur R1 :
```
ip route 192.168.3.0 255.255.255.0 10.0.0.99 200
```
(via un faux next-hop, AD 200)

- [ ] Mets `shutdown` sur Gi0/1 de R1
- [ ] `show ip route` → tu vois la route flottante (S avec AD 200) qui n'est PAS active car le next-hop est unreachable
- [ ] C'est le principe du backup : la route flottante prend le relais seulement si l'autre tombe ET si son next-hop est joignable

---

## 🏋️ Exercices de validation

1. **AD d'une route connected ?**
2. **AD d'une route OSPF ?**
3. **Que fait `ip route 0.0.0.0 0.0.0.0 192.0.2.1` ?**
4. **Entre `S 10.0.0.0/8 via X` et `O 10.0.0.0/16 via Y`, laquelle gagne pour un paquet vers 10.0.5.5 ?**
5. **Que veux dire S* dans la table de routage ?**
6. **Pourquoi mettre une AD à 200 sur une route statique ?**

<details>
<summary>📋 Solutions</summary>

1. 0
2. 110
3. C'est la route par défaut (catch-all) qui envoie tout trafic non-matché vers 192.0.2.1
4. La OSPF /16 gagne car **longest prefix match** > AD. La règle d'AD ne s'applique que pour départager 2 routes du **même préfixe**.
5. S* = default static route (route statique par défaut)
6. Pour en faire une **route flottante** (backup) qui ne s'active que si la route principale tombe

</details>

---

## ⚠️ Pièges courants

- **Routes statiques oubliées** : tu configures aller mais pas retour. Sans la route retour, le ping ne marche pas (réponse ICMP ne sait pas où aller).
- **Mauvais next-hop** : si tu mets le next-hop d'une mauvaise interface, ARP échoue silencieusement.
- **AD = priorité, mais derrière le longest prefix** : un débutant croit que statique > OSPF toujours. Faux, le préfixe le plus long gagne d'abord.
- **Default route mal placée** : une default route sur un routeur en bordure d'Internet OK. Mais en plein milieu du réseau, peut créer des boucles.
- **Confusion `ip route` vs `ipv6 route`** : pas la même commande pour IPv6.

---

## 📚 Ressources

- **Vidéo FR** : YouTube → "Cisco routage statique"
- **Lecture FR** : it-connect.fr → "routage statique Cisco"
- **Doc Cisco** : https://www.cisco.com/c/en/us/support/docs/ip/

---

## ✅ Checklist finale

- [ ] Topologie 3 routeurs en série fonctionnelle
- [ ] Routes statiques configurées sur R1, R2, R3
- [ ] PC1 ping PC2 OK (E2E à travers 3 routeurs)
- [ ] `show ip route` lu et interprété (C, S, S*)
- [ ] `trace` sur PC1 montre les 3 hops
- [ ] Route par défaut testée
- [ ] Route flottante testée (AD 200)
- [ ] 6 exercices de validation réussis
- [ ] Score auto-éval /10
