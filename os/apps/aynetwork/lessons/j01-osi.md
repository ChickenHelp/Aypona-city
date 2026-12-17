# 📚 J01 — Modèle OSI & TCP/IP

> **Semaine 1 · Jour 1 · 2h** · Track : Réseau

## 🎯 Objectifs

À la fin de cette leçon, tu sauras :

- Citer les 7 couches OSI et leur équivalent TCP/IP dans l'ordre
- Identifier sur quelle couche travaille chaque équipement (hub, switch, routeur, firewall L7)
- Expliquer l'encapsulation d'un paquet de bout en bout
- Capturer du trafic avec Wireshark et identifier les 3 couches principales d'un paquet

---

## 📖 Théorie

### Pourquoi un modèle en couches ?

Le réseau, c'est complexe : transporter un email entre Paris et Tokyo implique des câbles, des signaux électriques, des adresses, du routage, du chiffrement, du formatage. **Découper en couches** permet à chaque équipement de ne se préoccuper que de son rôle. Un switch ne lit pas l'IP, un routeur ne touche pas au HTTP.

**Bénéfice clé** : interopérabilité. Cisco peut fabriquer un routeur, Intel une carte réseau, Mozilla un navigateur — tous parlent les mêmes protocoles standardisés.

### Les 7 couches OSI

| # | Couche | Rôle | PDU | Exemples |
|---|--------|------|-----|----------|
| 7 | **Application** | Interface utilisateur, protocoles applicatifs | Data | HTTP, SMTP, DNS, FTP |
| 6 | **Présentation** | Encodage, chiffrement, compression | Data | TLS, JPEG, ASCII |
| 5 | **Session** | Ouverture/fermeture de sessions | Data | NetBIOS, RPC |
| 4 | **Transport** | Bout en bout, fiabilité, ports | Segment / Datagram | TCP, UDP |
| 3 | **Réseau** | Adressage logique, routage | Packet | IP, ICMP, OSPF |
| 2 | **Liaison** | Adressage physique (MAC), trames | Frame | Ethernet, Wi-Fi, ARP |
| 1 | **Physique** | Signal électrique/optique, câbles | Bit | RJ45, fibre, RF |

**Astuce mnémo (en partant du haut)** : **A**pplicants **P**resent **S**erious **T**hreats — **N**etworks **D**efend **P**erfectly.

### Le modèle TCP/IP (4 couches, plus utilisé en pratique)

| TCP/IP | Couches OSI correspondantes |
|--------|----------------------------|
| Application | 5, 6, 7 |
| Transport | 4 |
| Internet | 3 |
| Accès réseau | 1, 2 |

Dans la vraie vie, on parle souvent en mélangeant les deux : "ça se joue en couche 3" (modèle OSI) ou "c'est la couche application" (modèle TCP/IP). Les deux sont OK, sois fluide avec les deux.

### Encapsulation

Quand tu envoies une requête HTTP, chaque couche **ajoute son en-tête** (header) à la donnée d'origine. À la réception, chaque couche **enlève son header** et passe la suite à la couche supérieure.

```
[Ethernet header][IP header][TCP header][HTTP data][Ethernet trailer]
   couche 2          3          4         7
```

C'est comme une enveloppe dans une enveloppe dans une enveloppe.

### Équipements et couches

| Équipement | Couche principale | Pourquoi |
|------------|------------------|----------|
| Hub | 1 (Physique) | Recopie le signal sur tous les ports, ne lit rien |
| Switch | 2 (Liaison) | Lit la MAC pour aiguiller la trame |
| Switch L3 | 2 + 3 | Lit aussi l'IP pour router |
| Routeur | 3 (Réseau) | Lit l'IP, décide du prochain saut |
| Firewall L4 | 4 (Transport) | Filtre par IP + port |
| Firewall L7 (NGFW) | 7 (Application) | Comprend le contenu HTTP, SQL, etc |
| Load balancer | 4 ou 7 | Distribue le trafic |

### Concepts essentiels à retenir

🔹 **MTU (Maximum Transmission Unit)** : taille max d'une trame. Standard Ethernet = **1500 octets**. Si un paquet IP fait 2000 octets, il sera **fragmenté** en 2 morceaux.

🔹 **Fragmentation** : se passe en couche 3 (IP). Le routeur découpe si nécessaire. Le destinataire réassemble.

🔹 **ARP (Address Resolution Protocol)** : avant d'envoyer une trame, on doit connaître la MAC de destination. ARP demande en broadcast "qui a l'IP 192.168.1.1 ?" et la machine concernée répond avec sa MAC. C'est de la **couche 2-3** (entre).

🔹 **MAC vs IP** :
- MAC = adresse physique, gravée sur la carte réseau, unique au monde (en théorie), format `aa:bb:cc:dd:ee:ff`
- IP = adresse logique, attribuée par config ou DHCP, change selon le réseau
- Une machine = 1 MAC par interface + 1 IP par interface

---

## 🧪 Lab — Capture Wireshark guidée

### Préparation (5 min)

- [ ] Wireshark installé et lancé
- [ ] ChmodBPF accepté (sinon aucune interface visible)
- [ ] Identifie ton interface active (généralement Wi-Fi : `en0` sur Mac)

### Capture 1 — ICMP (15 min)

1. [ ] Démarre une capture sur ton interface active (aileron de requin bleu)
2. [ ] Ouvre Terminal, lance : `ping -c 4 8.8.8.8`
3. [ ] Stoppe la capture (carré rouge)
4. [ ] Applique le filtre display : `icmp`
5. [ ] Clique sur un paquet "Echo (ping) request"
6. [ ] Dans le panneau du bas, déplie chaque couche :
   - [ ] **Ethernet II** → note la MAC source et destination
   - [ ] **Internet Protocol Version 4** → note l'IP source, IP destination, TTL, Protocol = 1
   - [ ] **Internet Control Message Protocol** → Type = 8 (request) ou 0 (reply)
7. [ ] **Screenshot annoté** dans Obsidian

### Capture 2 — TCP 3-way handshake (15 min)

1. [ ] Nouvelle capture
2. [ ] Terminal : `curl http://neverssl.com` (HTTP volontairement, pas HTTPS)
3. [ ] Stoppe
4. [ ] Filtre : `tcp.flags.syn == 1 or tcp.flags.fin == 1`
5. [ ] Identifie la séquence dans l'ordre :
   - [ ] Paquet 1 : **SYN** (client → serveur:80)
   - [ ] Paquet 2 : **SYN, ACK** (serveur:80 → client)
   - [ ] Paquet 3 : **ACK** (client → serveur:80)
   - [ ] Plus tard : **FIN, ACK** pour fermer
6. [ ] Note dans Obsidian : ports utilisés (serveur=80, client=aléatoire >1024)

### Capture 3 — DNS + HTTP (15 min)

1. [ ] Nouvelle capture
2. [ ] Terminal : `curl http://neverssl.com` (refais)
3. [ ] Stoppe
4. [ ] Filtre : `dns or http`
5. [ ] Observe l'ordre des événements :
   - [ ] DNS Query A `neverssl.com` (UDP/53)
   - [ ] DNS Response avec l'IP
   - [ ] (TCP handshake invisible avec ce filtre)
   - [ ] HTTP GET / (TCP/80)
   - [ ] HTTP Response 200 OK
6. [ ] Conclusion à noter : **DNS arrive AVANT HTTP**

### Synthèse à écrire dans Obsidian (10 min)

- [ ] Dans la note `Lun-01-OSI-Wireshark.md`, section "Lab réalisé", rédige en 10 lignes max :

> "Quand je tape google.com dans Safari : mon Mac fait d'abord une requête DNS (UDP/53) pour résoudre l'IP. Avant ça, ARP a déjà résolu la MAC de la box (couche 2). Une fois l'IP obtenue, le navigateur ouvre une connexion TCP (3-way handshake) sur le port 443. TLS handshake. Puis HTTP GET chiffré. Le serveur répond, j'affiche la page."

---

## 🏋️ Exercices de validation

À faire de tête, sans regarder tes notes :

1. **Quelle couche OSI gère les adresses IP ? Les MAC ? Les ports TCP ?**
2. **Quel filtre Wireshark pour ne voir que les paquets DNS ?**
3. **Quels sont les 3 flags du 3-way handshake TCP dans l'ordre ?**
4. **Que se passe-t-il si un paquet de 2000 octets traverse un lien avec MTU 1500 ?**
5. **Sur quelle couche travaille un switch L2 ? Un routeur ?**
6. **Quelle est la différence entre MAC et IP ?**

<details>
<summary>📋 Solutions</summary>

1. IP = couche 3 (Réseau), MAC = couche 2 (Liaison), Ports TCP = couche 4 (Transport)
2. `dns`
3. SYN → SYN/ACK → ACK
4. Fragmentation IP (couche 3), le paquet est découpé en 2 fragments par le routeur, réassemblé à l'arrivée
5. Switch L2 = couche 2, Routeur = couche 3
6. MAC = physique, gravée, ne change pas. IP = logique, attribuée, change selon le réseau

</details>

---

## ⚠️ Pièges courants

- **Confondre MAC et IP** : la MAC ne sort jamais du réseau local (elle change à chaque saut de routeur). L'IP source/destination reste la même de bout en bout.
- **Penser que TLS est en couche 7** : techniquement TLS est en couche 6 (Présentation), mais c'est un débat. HTTPS = HTTP sur TLS.
- **Oublier ARP** : ARP est invisible mais indispensable. Sans ARP, ton Mac ne sait pas à qui envoyer la trame, même s'il connaît l'IP.
- **Confondre Wireshark capture filter et display filter** : capture filter (BPF) = avant capture, display filter = après. Pour cette semaine, utilise UNIQUEMENT les display filters.

---

## 📚 Ressources

- **Vidéo FR** : YouTube → "Cocadmin modèle OSI"
- **Vidéo EN visuelle** : YouTube → "PowerCert OSI Model Explained"
- **Lecture FR** : it-connect.fr → article "modèle OSI"
- **Drill** : AyNetwork → module OSI/TCP-IP (25 questions)

---

## ✅ Checklist finale de la leçon

- [ ] Théorie lue et notes Obsidian prises
- [ ] Capture 1 (ICMP) faite avec screenshot annoté
- [ ] Capture 2 (TCP handshake) faite et analysée
- [ ] Capture 3 (DNS+HTTP) faite et analysée
- [ ] Synthèse 10 lignes "google.com" rédigée
- [ ] 6 exercices de validation réussis sans triche
- [ ] Score auto-éval /10 noté dans Obsidian
