# 🌐 J09 — OSPF (Open Shortest Path First)

> **Semaine 2 · Jour 9 · 2h** · Track : Réseau

## 🎯 Objectifs

- Comprendre pourquoi le routage dynamique remplace le statique en prod
- Maîtriser les concepts OSPF : areas, LSA, états de voisinage
- Configurer OSPF single-area sur 3 routeurs
- Lire et interpréter les `show ip ospf` commands

---

## 📖 Théorie

### Pourquoi le routage dynamique ?

Le routage statique marche, mais **ne scale pas** :
- 10 routeurs = 100 routes à maintenir
- Une panne = intervention manuelle pour rebascule
- Pas de convergence automatique

**Routage dynamique** = les routeurs s'échangent leurs tables et s'adaptent automatiquement. Convergence rapide en cas de panne.

### Famille des protocoles de routage

| Catégorie | Protocoles | Caractéristique |
|-----------|------------|----------------|
| **IGP** (interne) | RIP, OSPF, EIGRP, IS-IS | Dans un AS (réseau d'une organisation) |
| **EGP** (externe) | BGP | Entre AS (Internet entre opérateurs) |

| Type | Algorithme | Exemples |
|------|------------|----------|
| **Distance-vector** | Bellman-Ford (envoie sa table aux voisins) | RIP, EIGRP |
| **Link-state** | Dijkstra (chacun connaît la topo complète) | OSPF, IS-IS |
| **Path-vector** | Liste de chemins | BGP |

OSPF est **link-state**, **IGP**, **standard ouvert** (IETF). C'est le routage dynamique le plus utilisé en entreprise.

### Concepts OSPF clés

🔹 **Router ID** : identifiant unique de chaque routeur dans le domaine OSPF. Format IP. Si pas configuré explicitement, prend la plus haute IP des interfaces loopback, sinon des interfaces physiques.

🔹 **Area** : OSPF divise le réseau en **zones** (areas) pour scaler. Area 0 = **backbone**, obligatoire. Toutes les autres areas doivent être connectées à l'Area 0.

🔹 **LSA (Link-State Advertisement)** : message qui décrit l'état d'un lien. Les routeurs s'échangent des LSA pour construire la base de données topologique (LSDB).

🔹 **LSDB (Link-State Database)** : la base de données qui contient toutes les LSA reçues. Identique sur tous les routeurs d'une même area.

🔹 **Algorithme SPF (Dijkstra)** : à partir de la LSDB, calcule le plus court chemin vers chaque destination.

🔹 **Hello packets** : envoyés toutes les 10s pour découvrir et maintenir le voisinage. Si pas de hello pendant 40s (dead interval), le voisin est déclaré down.

🔹 **Cost (métrique OSPF)** = `10^8 / bande passante` (par défaut). Plus le lien est rapide, plus le cost est faible.

### États du voisinage OSPF

Quand 2 routeurs OSPF se découvrent, ils passent par plusieurs états avant de devenir voisins :

| État | Description |
|------|-------------|
| **Down** | Pas de hello reçu |
| **Init** | Hello reçu mais pas de réponse |
| **2-Way** | Hellos bidirectionnels OK |
| **ExStart** | Négociation maître/esclave |
| **Exchange** | Échange des Database Description (DBD) |
| **Loading** | Demande des LSA manquantes |
| **Full** | Voisins synchronisés ✅ |

Sur Cisco : `show ip ospf neighbor` → état doit être **FULL** ou **2-WAY**.

### Areas et hiérarchie

```
        Area 0 (backbone)
       /    |    \
    Area1 Area2 Area3
```

- **Area 0** : obligatoire
- **Routeurs internes** (interne à une area)
- **ABR (Area Border Router)** : à cheval entre 2 areas
- **ASBR (Autonomous System Boundary Router)** : à cheval avec un autre protocole de routage (BGP, RIP...)

Pour la leçon, on reste en **single-area** (Area 0 seulement).

### Configuration OSPF Cisco

```
router ospf 1                  ! "1" = process ID local (pas le router ID)
 router-id 1.1.1.1
 network 10.0.0.0 0.0.0.3 area 0
 network 192.168.1.0 0.0.0.255 area 0
```

⚠️ **Wildcard mask** (inverse du masque) : `255.255.255.0` devient `0.0.0.255`. C'est le format OSPF/EIGRP/ACL.

---

## 🧪 Lab — OSPF single-area sur 3 routeurs

### Topologie (réutilise celle de J08)

```
PC1 ──── R1 ──── R2 ──── R3 ──── PC2
192.168.1.10/24  10.0.0.0/30      192.168.3.10/24
                    10.0.1.0/30
```

Mêmes adresses que J08. On va supprimer les routes statiques et activer OSPF.

### Étape 1 — Nettoyer les routes statiques (5 min)

Sur R1 :
```
configure terminal
no ip route 10.0.1.0 255.255.255.252 10.0.0.2
no ip route 192.168.3.0 255.255.255.0 10.0.0.2
end
```

Pareil sur R2 et R3 (supprime toutes les routes statiques).

- [ ] Vérifie : `show ip route` ne doit plus contenir de routes S (juste des C et L)
- [ ] PC1 → PC2 : ping doit ÉCHOUER maintenant ✅ (attendu, plus aucune route vers le distant)

### Étape 2 — Activer OSPF sur R1

```
configure terminal
router ospf 1
 router-id 1.1.1.1
 network 192.168.1.0 0.0.0.255 area 0
 network 10.0.0.0 0.0.0.3 area 0
end
write
```

### Étape 3 — Activer OSPF sur R2

```
configure terminal
router ospf 1
 router-id 2.2.2.2
 network 10.0.0.0 0.0.0.3 area 0
 network 10.0.1.0 0.0.0.3 area 0
end
write
```

### Étape 4 — Activer OSPF sur R3

```
configure terminal
router ospf 1
 router-id 3.3.3.3
 network 10.0.1.0 0.0.0.3 area 0
 network 192.168.3.0 0.0.0.255 area 0
end
write
```

### Étape 5 — Vérifier le voisinage (10 min)

Sur R1 :
```
show ip ospf neighbor
```

- [ ] Tu dois voir R2 (2.2.2.2) en état **FULL**

Sur R2 :
```
show ip ospf neighbor
```

- [ ] Tu dois voir R1 (1.1.1.1) ET R3 (3.3.3.3) en FULL

Sur R3 :
```
show ip ospf neighbor
```

- [ ] Tu dois voir R2 en FULL

### Étape 6 — Lire la table de routage OSPF

Sur R1 :
```
show ip route ospf
```

- [ ] Tu dois voir les routes O (OSPF) vers 10.0.1.0/30 et 192.168.3.0/24
- [ ] Vérifie la métrique (cost) — c'est la somme des coûts des liens

### Étape 7 — Tests connectivité (5 min)

- [ ] PC1 ping PC2 → doit fonctionner maintenant ✅ (grâce à OSPF)
- [ ] Sur R1 : `trace 192.168.3.10` → 3 hops

### Étape 8 — Convergence (10 min)

Test de convergence rapide :
- [ ] Sur PC1, lance un ping continu vers PC2 :
  ```
  PC1> ping 192.168.3.10 -c 100
  ```
- [ ] Sur R2 : `shutdown` de Gi0/1 (lien vers R3)
- [ ] Compte combien de pings sont perdus → OSPF reconverge en quelques secondes
- [ ] Sur R1 : `show ip route ospf` → la route vers 192.168.3.0 est partie
- [ ] Restaure Gi0/1 → la route revient

### Étape 9 — Loopback et Router ID (10 min)

**Best practice** : utiliser une interface loopback comme Router ID. Stable même si une interface physique tombe.

Sur R1 :
```
interface Loopback0
 ip address 1.1.1.1 255.255.255.255
end
```

(Le router ID 1.1.1.1 reste car déjà configuré explicitement, mais maintenant l'IP est aussi disponible pour ping de management).

### Étape 10 — Captures Wireshark des hellos (10 min)

- [ ] Sur EVE-NG, capture sur le lien R1-R2
- [ ] Filtre Wireshark : `ospf`
- [ ] Observe les **OSPF Hello** toutes les 10s
- [ ] Examine le contenu : Router ID, Area ID, hello/dead interval, voisins connus

---

## 🏋️ Exercices de validation

1. **Quel algorithme OSPF utilise-t-il ?**
2. **Quel est l'AD d'OSPF ?**
3. **Quelle est l'area obligatoire ?**
4. **Que se passe-t-il si Area 1 et Area 2 ne sont pas connectées via Area 0 ?**
5. **Quel format de masque utilise OSPF dans la commande `network` ?**
6. **Différence entre Router ID et Process ID OSPF ?**
7. **L'état FULL signifie quoi ?**

<details>
<summary>📋 Solutions</summary>

1. Dijkstra (Shortest Path First — SPF)
2. 110
3. Area 0 (backbone)
4. **Problème** : OSPF exige que toutes les areas soient connectées à Area 0. Solution : virtual-link à travers une area transit (mais c'est un workaround, mal vu en design).
5. **Wildcard mask** (inverse du masque) — ex : 0.0.0.255 pour un /24
6. Router ID = identifiant unique du routeur dans le domaine OSPF (format IP). Process ID = numéro de processus OSPF local (1, 10, 100…), pas significatif sur le réseau.
7. Les 2 routeurs ont synchronisé leur LSDB et sont voisins opérationnels

</details>

---

## ⚠️ Pièges courants

- **Oublier `area 0`** : sans area, la commande network échoue
- **Wildcard vs subnet mask** : utiliser le subnet mask (255.255.255.0) au lieu du wildcard (0.0.0.255) donne une erreur ou un comportement bizarre
- **Router ID conflict** : 2 routeurs avec le même router ID = aucun voisinage. Toujours configurer explicitement avec `router-id X.X.X.X`
- **MTU mismatch** : si 2 routeurs ont une MTU différente sur l'interface OSPF, ils bloquent en état **Exchange** ou **Loading**. Symptôme classique.
- **OSPF hello/dead interval mismatch** : si tu modifies les timers, ils doivent être identiques des 2 côtés
- **OSPF passive interface** : sur les interfaces vers les utilisateurs (LAN), tu veux que les LSA partent mais que personne n'envoie de hellos depuis le LAN. Utilise `passive-interface Gi0/0` pour sécuriser.

---

## 📚 Ressources

- **Vidéo FR** : YouTube → "Cisco OSPF expliqué"
- **Vidéo EN** : Jeremy's IT Lab → CCNA OSPF
- **Lecture FR** : it-connect.fr → "OSPF"
- **RFC** : RFC 2328 (OSPFv2)

---

## ✅ Checklist finale

- [ ] OSPF activé sur R1, R2, R3 avec Router ID explicite
- [ ] Voisinage FULL entre tous les routeurs adjacents
- [ ] Table de routage contient des routes O (OSPF)
- [ ] PC1 ping PC2 fonctionne via OSPF (sans routes statiques)
- [ ] Test de convergence : panne + reprise observée
- [ ] Loopback ajoutée comme Router ID stable
- [ ] Capture Wireshark des hellos OSPF
- [ ] `passive-interface` configuré sur les ports LAN
- [ ] 7 exercices de validation réussis
- [ ] Score auto-éval /10
