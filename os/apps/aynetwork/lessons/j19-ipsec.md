# 🔒 J19 — IPsec site-to-site

> **Semaine 3 · Jour 19 · 2h** · Track : Réseau

## 🎯 Objectifs

- Comprendre les phases d'établissement IPsec (IKE + ESP)
- Configurer un tunnel site-to-site entre 2 pfSense
- Maîtriser les paramètres critiques : pre-shared key, transforms, lifetimes
- Diagnostiquer un tunnel qui ne monte pas

---

## 📖 Théorie

### IPsec, c'est quoi ?

**IPsec** (IP Security) = suite de protocoles standards pour chiffrer et authentifier les paquets IP. Utilisé majoritairement pour les **VPN site-to-site** entre 2 entreprises ou 2 sites d'une même boîte.

Avantages :
- **Standard** : interopérable entre vendors (Cisco, Fortinet, Juniper, pfSense, Linux strongSwan…)
- **Mature** : depuis 1998, éprouvé en production massivement
- **Performant** : implémentations hardware sur les firewalls pro

Inconvénients :
- **Complexe** à configurer (beaucoup de paramètres doivent matcher des 2 côtés)
- **NAT-T** parfois nécessaire si NAT entre les sites
- Concurrencé par **WireGuard** (simpler, plus rapide) → J20

### Deux modes

**Tunnel mode** (le plus utilisé) :
- Le paquet IP original est **encapsulé** dans un nouveau paquet IP
- Header source/dest = IPs publiques des firewalls
- Le paquet original reste secret

**Transport mode** :
- Seul le payload est chiffré, headers IP restent visibles
- Usage : host-to-host (rare)

Pour site-to-site, **toujours Tunnel mode**.

### Les 2 phases d'IKE

#### Phase 1 (IKE / ISAKMP) : authentifier et créer un canal sécurisé

But : les 2 peers se reconnaissent et créent un **canal chiffré** pour discuter de la phase 2.

Paramètres à matcher :
- **Authentication** : pre-shared key (PSK) ou certificats
- **Encryption** : AES-256, AES-128, 3DES (déprécié)
- **Hash** : SHA-256, SHA-1 (déprécié)
- **DH Group** : Diffie-Hellman pour l'échange de clés (14, 15, 19, 20, 21…)
- **Lifetime** : durée de la SA (typiquement 28800s = 8h)

#### Phase 2 (IPsec / ESP) : chiffrer le trafic utile

But : créer des **Security Associations (SA)** pour chiffrer les paquets réels du tunnel.

Paramètres :
- **Protocol** : ESP (préféré, chiffre+authentifie) ou AH (authentifie sans chiffrer)
- **Encryption** : AES-256-GCM (recommandé), AES-256-CBC, etc.
- **Hash** : SHA-256, SHA-1
- **PFS (Perfect Forward Secrecy)** : DH group pour renégocier
- **Lifetime** : 3600s (1h) typiquement
- **Local network** + **Remote network** : les subnets autorisés à traverser le tunnel

### IKEv1 vs IKEv2

| | IKEv1 | IKEv2 |
|---|-------|-------|
| Standard | 1998 | 2005 |
| Robustesse | Moins | Plus (reprise, MOBIKE, EAP) |
| NAT-T | Hack ajouté | Natif |
| Préféré | Non | **Oui** |

→ Utilise **IKEv2** sauf si compatibilité avec ancien matériel.

### Pre-shared Key vs Certificats

- **PSK** : un secret partagé entre les 2 firewalls. Simple, mais sensible (si fuité = tunnel compromis).
- **Certificats** : PKI plus complexe à mettre en place mais plus sûr à grande échelle (révocation possible).

Pour ce lab : PSK suffira.

---

## 🧪 Lab — Tunnel IPsec site-to-site entre 2 pfSense

### Topologie

```
       Site A                                 Site B
   ┌─────────────┐                       ┌─────────────┐
   │ LAN-A       │                       │ LAN-B       │
   │ 192.168.10.0/24                     │ 192.168.20.0/24
   └──────┬──────┘                       └──────┬──────┘
          │                                     │
   ┌──────┴──────┐    Internet simulé    ┌──────┴──────┐
   │  pfSense-A  │═════════════════════│  pfSense-B  │
   │ WAN:        │  Tunnel IPsec ESP   │ WAN:        │
   │ 203.0.113.1 │                     │ 203.0.113.2 │
   └─────────────┘                     └─────────────┘
```

### Pré-requis

- 2 pfSense installés (cf J15)
- Connectivité entre les 2 WAN (via un routeur "Internet" EVE-NG ou un cloud)

### Étape 1 — Préparer les 2 pfSense (10 min)

- [ ] pfSense-A : LAN = 192.168.10.1/24, WAN = 203.0.113.1
- [ ] pfSense-B : LAN = 192.168.20.1/24, WAN = 203.0.113.2
- [ ] Routeur "Internet" : connecte les 2 WAN
- [ ] Test : depuis pfSense-A, ping 203.0.113.2 → doit fonctionner

### Étape 2 — Configurer Phase 1 sur pfSense-A (20 min)

**VPN → IPsec → Tunnels → Add P1**

- Description : `Tunnel-vers-SiteB`
- Disabled : décoché
- Key Exchange version : `IKEv2`
- Internet Protocol : `IPv4`
- Interface : `WAN`
- Remote Gateway : `203.0.113.2`
- Authentication Method : `Mutual PSK`
- My identifier : `My IP address`
- Peer identifier : `Peer IP address`
- Pre-Shared Key : `MotDePasseSuperLong123!`  *(à mettre IDENTIQUE des 2 côtés)*

**Phase 1 Proposal (Algorithms)** :
- Encryption Algorithm : `AES`, `256 bits`
- Hash Algorithm : `SHA256`
- DH Group : `14 (2048 bit)`
- Lifetime : `28800`

Save → Apply Changes.

### Étape 3 — Configurer Phase 2 sur pfSense-A (10 min)

Sous le Phase 1 que tu viens de créer, clique sur **+ Show Phase 2 entries → Add P2**

- Disabled : décoché
- Mode : `Tunnel IPv4`
- Local Network : `LAN subnet` (= 192.168.10.0/24)
- Remote Network : `Network 192.168.20.0/24`
- Protocol : `ESP`

**Phase 2 Proposal** :
- Encryption Algorithms : cocher `AES-256-GCM` (avec auth integrée)
- Hash Algorithms : laisser vide si AES-GCM, sinon `SHA256`
- PFS key group : `14 (2048 bit)`
- Lifetime : `3600`

Save → Apply Changes.

### Étape 4 — Configurer Phase 1 + 2 sur pfSense-B (15 min)

Symétrique :

**Phase 1** :
- Remote Gateway : `203.0.113.1`
- PSK : `MotDePasseSuperLong123!` (identique)
- Reste identique à pfSense-A

**Phase 2** :
- Local Network : `LAN subnet` (192.168.20.0/24)
- Remote Network : `192.168.10.0/24`
- Tous les algorithmes identiques

### Étape 5 — Règles firewall pour autoriser le tunnel (10 min)

**Sur chaque pfSense** : il faut autoriser :
1. Le trafic IPsec sur WAN (créé automatiquement par pfSense souvent, mais vérifier)
2. Le trafic du LAN distant à passer

**Firewall → Rules → IPsec → Add** (pour autoriser le trafic à passer DU tunnel VERS le LAN) :
- Action : Pass
- Interface : IPsec
- Protocol : any
- Source : `Network 192.168.20.0/24` (l'autre site)
- Destination : `LAN net`
- Description : "Allow Site B → A"

(Adapte pour pfSense-B en miroir.)

### Étape 6 — Démarrer le tunnel (5 min)

**Status → IPsec → Overview**

- Tu vois la Phase 1 avec un bouton "Connect"
- Clique sur Connect

Si tout est OK :
- Phase 1 : `ESTABLISHED`
- Phase 2 : `INSTALLED`

Si échec, va dans **Status → System Logs → IPsec** pour voir les erreurs.

### Étape 7 — Tests (15 min)

Depuis un PC sur LAN-A (192.168.10.x) :
```
ping 192.168.20.1     # SVI/gateway de pfSense-B
ping 192.168.20.X     # un PC du LAN B
```

- [ ] Ping réussi à travers le tunnel ✅

Depuis un PC LAN-B vers LAN-A : pareil.

### Étape 8 — Capture Wireshark (10 min)

Capture sur le lien entre pfSense-A et "Internet" :

- [ ] Filtre `esp` → tu vois des paquets ESP (encapsulés, pas lisibles → c'est le but)
- [ ] Filtre `isakmp` → tu vois les négociations IKE
- [ ] Aucun trafic en clair = succès du chiffrement

### Étape 9 — Diagnostic (10 min)

Apprends à debugger un tunnel qui ne monte pas. Va dans **Status → System Logs → IPsec** ou en CLI :

```bash
# Sur pfSense (via SSH)
ipsec status
ipsec statusall
swanctl --list-sas
```

Erreurs courantes et leur signification (cf section Pièges courants).

### Étape 10 — Forcer une renégociation (5 min)

```bash
# Sur pfSense
ipsec restart
```

Ou via la GUI : Status → IPsec → bouton "Disconnect" puis "Connect".

---

## 🏋️ Exercices de validation

1. **Quelles sont les 2 phases d'IKE ?**
2. **Quel protocole chiffre les données réelles (Phase 2) ?**
3. **Pourquoi préférer IKEv2 à IKEv1 ?**
4. **À quoi sert le DH Group ?**
5. **Que se passe-t-il si les transforms ne matchent pas des 2 côtés ?**
6. **PFS, c'est quoi ?**

<details>
<summary>📋 Solutions</summary>

1. Phase 1 (IKE/ISAKMP) : auth + canal sécurisé. Phase 2 (IPsec/ESP) : chiffrement du trafic utile.
2. ESP (Encapsulating Security Payload). AH existe mais ne chiffre que l'authentification.
3. IKEv2 : plus robuste (reprise après coupure), NAT-T natif, MOBIKE (changement d'IP en cours de session), EAP supporté.
4. Diffie-Hellman Group : définit la force de l'échange de clés. Plus le groupe est élevé, plus c'est sécurisé mais coûteux en CPU. Group 14 (2048 bit) = bon compromis. 19+ = courbes elliptiques.
5. Le tunnel ne monte pas. Erreur typique : `NO_PROPOSAL_CHOSEN`. Les 2 peers doivent partager au moins un set d'algorithmes commun.
6. Perfect Forward Secrecy : à chaque renégociation Phase 2, on génère de nouvelles clés DH. Si une clé est compromise, elle ne permet pas de déchiffrer le trafic passé ou futur.

</details>

---

## ⚠️ Pièges courants

- **PSK différents des 2 côtés** : Phase 1 ne s'établit pas. Erreur silencieuse côté pfSense (ou "no proposal chosen"). Re-saisir le PSK des 2 côtés.
- **Transforms non identiques** : `NO_PROPOSAL_CHOSEN`. Vérifie que les algos Phase 1 et Phase 2 matchent.
- **Subnets qui se chevauchent** : si LAN-A = 192.168.1.0/24 et LAN-B = 192.168.1.0/24, impossible. Il faut soit changer un côté, soit faire du NAT à travers le tunnel (compliqué).
- **Règles firewall IPsec manquantes** : tunnel monté mais ping KO. Vérifie l'onglet "IPsec" dans Firewall → Rules.
- **NAT entre les 2 sites** : si un des sites est derrière un NAT (box opérateur), il faut **NAT-T** activé et que le NAT autorise UDP/500 + UDP/4500.
- **Lifetimes très différents** : l'un renégocie toutes les 1h et l'autre toutes les 24h → renégociations fréquentes et possibles micro-coupures.
- **MTU et fragmentation** : tunnel ajoute des octets de header → si le MTU du réseau ne tient pas, fragmentation. Symptôme : ping OK, mais HTTPS qui hang. Solution : `MSS clamping` (souvent automatique pfSense).

---

## 📚 Ressources

- **Doc pfSense IPsec** : https://docs.netgate.com/pfsense/en/latest/vpn/ipsec/
- **Lecture FR** : it-connect.fr → "IPsec pfSense"
- **strongSwan (Linux)** : https://www.strongswan.org/ (si tu veux faire IPsec sur Debian)
- **RFC 4301** : Security Architecture for the IP

---

## ✅ Checklist finale

- [ ] 2 pfSense déployés et connectés via "Internet"
- [ ] Phase 1 (IKEv2 + AES256 + SHA256 + DH14) configurée des 2 côtés
- [ ] Phase 2 (ESP + AES-256-GCM) configurée des 2 côtés
- [ ] Règles firewall IPsec ouvertes
- [ ] Tunnel ESTABLISHED + INSTALLED dans Status
- [ ] Ping cross-site réussi (LAN-A ↔ LAN-B)
- [ ] Capture Wireshark : paquets ESP chiffrés visibles
- [ ] Logs IPsec consultés en cas d'erreur
- [ ] 6 exercices de validation réussis
- [ ] Score auto-éval /10
