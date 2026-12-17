# 🔄 J11 — NAT, PAT, port forwarding

> **Semaine 2 · Jour 11 · 2h** · Track : Réseau

## 🎯 Objectifs

- Comprendre pourquoi NAT existe (épuisement IPv4, sécurité)
- Maîtriser les 3 types : static NAT, dynamic NAT, PAT (NAT overload)
- Configurer un router Cisco pour faire du NAT vers Internet
- Comprendre le port forwarding (DNAT)

---

## 📖 Théorie

### Pourquoi le NAT ?

Le NAT (Network Address Translation) résout 2 problèmes :

1. **Épuisement IPv4** : pas assez d'IPs publiques pour 8 milliards d'humains. Avec NAT, tout un réseau interne (100, 1000 PCs) partage **1 seule IP publique**.

2. **Sécurité légère** : les machines internes ne sont pas joignables directement depuis Internet (le NAT cache les IPs privées).

### Le principe

Quand un PC interne (192.168.1.10) veut joindre Google (142.250.190.78), le routeur NAT :
1. Reçoit le paquet avec source 192.168.1.10
2. **Remplace** la source par son IP publique (ex : 203.0.113.5)
3. Note la traduction dans sa **table NAT**
4. Envoie sur Internet
5. Google répond à 203.0.113.5
6. Le routeur consulte sa table, voit que c'est pour 192.168.1.10
7. **Réécrit** la destination et délivre au PC interne

### Les 3 types de NAT

#### 1. Static NAT (1:1)

Une IP privée mappée **toujours** à la même IP publique. Réversible et permanent.

```
192.168.1.10  ⇄  203.0.113.10
192.168.1.11  ⇄  203.0.113.11
```

**Usage** : serveurs internes à exposer (mail, web), accès distant à des équipements spécifiques. Coût : 1 IP publique par serveur. Cher.

#### 2. Dynamic NAT (pool d'IPs)

Plusieurs IPs privées partagent un **pool** d'IPs publiques (mais 1:1 à un instant T).

```
192.168.1.0/24 → pool [203.0.113.5-203.0.113.20]
```

**Usage** : rare aujourd'hui. Limite = autant de connexions simultanées que d'IPs dans le pool.

#### 3. PAT — Port Address Translation (NAT overload) ⭐

La plus utilisée. **TOUTES** les IPs privées partagent **1 seule IP publique**, différenciées par **port source**.

```
192.168.1.10:51234  →  203.0.113.5:51234  (vers Google:443)
192.168.1.11:51234  →  203.0.113.5:60001  (vers Google:443)
192.168.1.12:51234  →  203.0.113.5:60002  (vers Facebook:443)
```

Le routeur tient une **NAT translation table** :

| Inside Local | Inside Global | Outside Global |
|--------------|---------------|----------------|
| 192.168.1.10:51234 | 203.0.113.5:51234 | 142.250.190.78:443 |
| 192.168.1.11:51234 | 203.0.113.5:60001 | 142.250.190.78:443 |

**C'est ce qui tourne dans ta box Free / Orange / SFR**.

### Terminologie Cisco

| Terme | Signification |
|-------|--------------|
| **Inside Local** | IP source vue depuis l'INTÉRIEUR (privée) |
| **Inside Global** | IP source vue depuis l'EXTÉRIEUR (publique après NAT) |
| **Outside Local** | IP destination vue depuis l'INTÉRIEUR |
| **Outside Global** | IP destination vue depuis l'EXTÉRIEUR |

Pour les flux sortants classiques, ce qui compte : **Inside Local** (192.168.x) → **Inside Global** (203.x).

### Port forwarding (DNAT — Destination NAT)

L'inverse du PAT : on veut qu'une connexion entrante depuis Internet arrive à un serveur interne précis.

```
Internet → 203.0.113.5:80 → traduit en → 192.168.1.100:80 (serveur web interne)
```

Sur ta box, c'est la fonction "ouvrir un port" / "port forwarding".

### NAT et limitations

🔹 **Casse certains protocoles** : FTP actif, SIP, P2P (besoin de "NAT helpers" ou STUN/TURN)
🔹 **CGN (Carrier-Grade NAT)** : double NAT chez les opérateurs (mobile 4G/5G), encore plus problématique pour P2P / port forwarding
🔹 **IPv6 supprime le NAT** : chaque device a une IP publique, plus besoin de translation
🔹 **Empêche les serveurs derrière** : sans port forwarding, impossible de joindre un serveur derrière NAT depuis Internet
🔹 **Casse la traçabilité** : derrière 1 IP publique partagée, comment identifier l'utilisateur ? (Logs de l'ISP nécessaires)

---

## 🧪 Lab — PAT sur routeur Cisco

### Topologie

```
LAN interne          Routeur              Internet (simulé)
192.168.10.0/24      Gi0/0  Gi0/1         203.0.113.0/30
                                          ↓
PC1 192.168.10.10 ── R1 ────── R-Internet ── Loopback "Web Server"
PC2 192.168.10.11                          203.0.113.1
```

- R1 = ton routeur NAT
- R-Internet simule l'Internet
- Loopback sur R-Internet = un serveur web fictif accessible

### Configuration R1 (NAT box)

```
enable
configure terminal
hostname R1

! Interface LAN (Inside)
interface Gi0/0
 ip address 192.168.10.1 255.255.255.0
 ip nat inside
 no shutdown

! Interface WAN (Outside)
interface Gi0/1
 ip address 203.0.113.5 255.255.255.252
 ip nat outside
 no shutdown

! ACL définissant quelles IPs internes peuvent sortir
ip access-list standard NAT-INSIDE
 permit 192.168.10.0 0.0.0.255

! PAT (overload) — toutes les IPs ACL sortent par Gi0/1
ip nat inside source list NAT-INSIDE interface Gi0/1 overload

! Route par défaut vers Internet
ip route 0.0.0.0 0.0.0.0 203.0.113.6

end
write
```

### Configuration R-Internet (simulation)

```
enable
configure terminal
hostname R-Internet

interface Gi0/0
 ip address 203.0.113.6 255.255.255.252
 no shutdown

interface Loopback0
 ip address 8.8.8.8 255.255.255.255
 no shutdown

! Route retour vers le LAN privé via R1 (en réalité, Internet ne le ferait pas)
ip route 192.168.10.0 255.255.255.0 203.0.113.5

end
write
```

⚠️ Note : en vrai Internet, la route retour vers 192.168.10.0/24 n'existe pas (RFC 1918 n'est pas routée). C'est précisément pour ça qu'on fait du NAT — le retour se fait vers l'IP publique 203.0.113.5, et R1 réécrit en interne.

### Configuration PCs

```
PC1> ip 192.168.10.10/24 192.168.10.1
PC2> ip 192.168.10.11/24 192.168.10.1
```

### Tests

- [ ] **Test 1** — Sur R1, vide la table NAT : `clear ip nat translation *`
- [ ] **Test 2** — PC1 ping 8.8.8.8 → doit fonctionner
- [ ] **Test 3** — Sur R1 : `show ip nat translations`
  ```
  Pro  Inside global       Inside local        Outside local       Outside global
  icmp 203.0.113.5:1       192.168.10.10:1     8.8.8.8:1           8.8.8.8:1
  ```
- [ ] **Test 4** — PC2 ping 8.8.8.8 en même temps → `show ip nat translations` montre 2 entrées différentes
- [ ] **Test 5** — `show ip nat statistics` → packets translated count

### Étape bonus — Static NAT (port forwarding)

Imagine que tu veux exposer un serveur web interne (192.168.10.100) sur ton IP publique :

```
ip nat inside source static tcp 192.168.10.100 80 interface Gi0/1 80
```

Effet : tout paquet entrant sur 203.0.113.5:80 sera redirigé vers 192.168.10.100:80.

- [ ] Configure un node "WebServer" sur ton lab à 192.168.10.100
- [ ] Lance un serveur HTTP simple dessus (si VPCS : impossible, mais sur une vraie machine Linux : `python3 -m http.server 80`)
- [ ] Depuis l'autre côté : `curl 203.0.113.5:80` → réponse du serveur interne ✅

### Étape bonus — `debug ip nat`

Pour voir le NAT en action :
```
R1# debug ip nat
```

Puis depuis PC1 : `ping 8.8.8.8`

Tu vois les translations en temps réel :
```
NAT*: s=192.168.10.10->203.0.113.5, d=8.8.8.8 [12345]
NAT*: s=8.8.8.8, d=203.0.113.5->192.168.10.10 [12345]
```

⚠️ Désactive après test : `no debug ip nat` (sinon ton terminal est inondé).

---

## 🏋️ Exercices de validation

1. **Pourquoi le NAT existe-t-il (2 raisons) ?**
2. **Quelle différence entre NAT statique et PAT ?**
3. **Qu'est-ce qu'une "Inside Global address" ?**
4. **Pourquoi le NAT casse-t-il les serveurs derrière la box ?**
5. **Quelle commande pour vider la table NAT sur Cisco ?**
6. **IPv6 a-t-il besoin de NAT ?**

<details>
<summary>📋 Solutions</summary>

1. (1) Épuisement IPv4 : plusieurs IPs internes partagent 1 IP publique. (2) Sécurité légère : machines internes non joignables depuis l'extérieur sans port forwarding.
2. NAT statique = 1:1 permanent (1 IP privée ↔ 1 IP publique). PAT = N:1 dynamique (N IPs privées partagent 1 IP publique via ports différents).
3. L'IP source vue depuis l'extérieur après NAT (= ton IP publique)
4. Sans port forwarding configuré, le NAT ne sait pas vers quel serveur interne envoyer une connexion entrante (port aléatoire). Il drop.
5. `clear ip nat translation *`
6. **Non**, chaque device a une IP publique propre. Le NAT n'a plus de raison d'être (mais NAT66 existe parfois pour des usages spécifiques)

</details>

---

## ⚠️ Pièges courants

- **Oublier `ip nat inside` / `ip nat outside`** sur les interfaces : le NAT ne se déclenche pas. Symptôme : ping de sortie échoue.
- **ACL trop permissive** : `permit any` NATe TOUT, y compris du trafic non désiré
- **`overload` manquant** : sans `overload`, c'est du dynamic NAT (1:1) — vite saturé
- **Port forwarding sans firewall** : exposer un port = risque d'attaque. Toujours coupler avec un firewall qui filtre.
- **NAT et VPN site-to-site** : si les 2 sites ont des plages internes qui se chevauchent (ex: les deux en 192.168.1.0/24), il faut du **Twice NAT**. Cas pénible.
- **`debug ip nat` en prod** : peut faire crasher un routeur sous charge. Réservé au lab et au troubleshooting court.

---

## 📚 Ressources

- **Vidéo FR** : YouTube → "Cocadmin NAT"
- **Lecture FR** : it-connect.fr → "NAT et PAT"
- **Cisco doc** : https://www.cisco.com/c/en/us/support/docs/ip/network-address-translation-nat/

---

## ✅ Checklist finale

- [ ] Lab `S2-J11-NAT` créé dans EVE-NG
- [ ] R1 configuré avec PAT (overload)
- [ ] PC1 et PC2 sortent vers "Internet" (8.8.8.8 simulé)
- [ ] `show ip nat translations` lu et compris
- [ ] `show ip nat statistics` examiné
- [ ] Bonus : Static NAT (port forwarding) testé
- [ ] Bonus : `debug ip nat` observé puis désactivé
- [ ] 6 exercices de validation réussis
- [ ] Score auto-éval /10
