# 📡 J14 — DHCP complet & relay

> **Semaine 2 · Jour 14 (dimanche) · 4h** · Track : Réseau · OFF dès 18h

## 🎯 Objectifs

- Comprendre le mécanisme DORA de DHCP
- Configurer un serveur DHCP sur Linux (isc-dhcp-server) et Cisco
- Mettre en place un DHCP relay pour servir plusieurs VLANs
- Maîtriser les options DHCP courantes (gateway, DNS, NTP, TFTP)

---

## 📖 Théorie

### À quoi sert DHCP ?

**DHCP** (Dynamic Host Configuration Protocol) attribue automatiquement aux clients :
- Une **adresse IP**
- Un **masque de sous-réseau**
- Une **passerelle par défaut**
- Des **serveurs DNS**
- Et plein d'autres options

Sans DHCP, il faudrait configurer manuellement chaque PC, ce qui est impossible à grande échelle.

### Le mécanisme DORA

DHCP fonctionne en 4 étapes : **D**iscover → **O**ffer → **R**equest → **A**ck (DORA).

```
Client (sans IP)              Serveur DHCP
       │                           │
       │── DISCOVER (broadcast) ──→│   "Y a-t-il un serveur DHCP ?"
       │                           │
       │←── OFFER ─────────────────│   "Voici une IP proposée : 192.168.1.10"
       │                           │
       │── REQUEST ───────────────→│   "OK, je prends 192.168.1.10"
       │                           │
       │←── ACK ───────────────────│   "Confirmé, c'est à toi pour 24h"
       │                           │
```

🔹 **DISCOVER** : envoyé en broadcast (source 0.0.0.0, dest 255.255.255.255) car le client n'a pas encore d'IP
🔹 **OFFER** : le(s) serveur(s) DHCP propose(nt) une IP
🔹 **REQUEST** : le client choisit une offre (s'il y en a plusieurs) et la demande officiellement
🔹 **ACK** : le serveur confirme et fixe le bail (lease)

### Ports DHCP

- **UDP/67** : serveur DHCP
- **UDP/68** : client DHCP

### Le bail (lease)

Le serveur attribue l'IP pour une durée déterminée (lease time). Par défaut souvent **24h ou 8 jours**.

- À **50%** du bail, le client tente de renouveler avec le **même serveur**
- À **87,5%**, il tente avec n'importe quel serveur
- À 100% sans renouvellement, il perd l'IP et recommence DORA

### Options DHCP courantes

| Option | Code | Usage |
|--------|------|-------|
| Subnet mask | 1 | Masque du réseau |
| Router (gateway) | 3 | Passerelle par défaut |
| DNS servers | 6 | Liste des DNS |
| Hostname | 12 | Nom du client |
| Domain name | 15 | Domaine DNS |
| NTP servers | 42 | Serveurs de temps |
| TFTP server name | 66 | Pour boot PXE |
| Bootfile name | 67 | Idem PXE |
| Vendor class | 60 | Identifie le type de client |

### DHCP Relay : le problème des VLANs

DHCP fonctionne par **broadcast** (255.255.255.255), donc dans un **seul broadcast domain**. Si tes VLANs ont chacun un broadcast domain séparé, et que ton serveur DHCP est sur un VLAN unique, **les autres VLANs ne reçoivent pas les DISCOVER**.

**Solution** : configurer un **DHCP relay** (ip helper-address) sur la SVI ou l'interface de chaque VLAN. Le routeur capture le DISCOVER en broadcast et le transmet en **unicast** vers le serveur DHCP.

```
PC (VLAN 20)                  Routeur SVI VLAN 20 (helper)             Serveur DHCP (VLAN 10)
   │                                  │                                        │
   │── DISCOVER broadcast ───────────→│                                        │
   │                                  │── Relayé unicast → 192.168.10.5 ──────→│
   │                                  │                                        │
   │                                  │←── OFFER (vers le relay) ──────────────│
   │←── OFFER (relayé broadcast) ─────│                                        │
```

Côté Cisco :
```
interface Vlan20
 ip address 192.168.20.1 255.255.255.0
 ip helper-address 192.168.10.5    ! IP du serveur DHCP
```

---

## 🧪 Lab — DHCP server sur Linux + Relay

### Partie 1 — DHCP server sur Debian (1h)

#### Étape 1 — Installer isc-dhcp-server (5 min)

Sur ta VM Debian (le master DNS de J12, ou nouvelle VM dédiée) :

```bash
sudo apt update
sudo apt install -y isc-dhcp-server
```

⚠️ Au premier lancement, le service va échouer car il n'est pas configuré. Normal.

#### Étape 2 — Spécifier l'interface (5 min)

Édite `/etc/default/isc-dhcp-server` :
```bash
sudo nano /etc/default/isc-dhcp-server
```

Définis l'interface à écouter (ex: `INTERFACEv4="ens33"`).

Pour connaître ton interface : `ip a`

#### Étape 3 — Configurer la zone DHCP (15 min)

Édite `/etc/dhcp/dhcpd.conf` :
```bash
sudo nano /etc/dhcp/dhcpd.conf
```

Remplace par :
```
# Options globales
default-lease-time 600;       # 10 min (court pour le lab)
max-lease-time 7200;          # 2h
ddns-update-style none;
authoritative;                # Je suis le DHCP officiel de ce LAN

log-facility local7;

# Subnet servi
subnet 192.168.1.0 netmask 255.255.255.0 {
  range 192.168.1.100 192.168.1.150;
  option routers 192.168.1.1;
  option subnet-mask 255.255.255.0;
  option domain-name-servers 192.168.1.10, 8.8.8.8;
  option domain-name "lab.local";
  option ntp-servers 192.168.1.10;
}

# Réservation par MAC
host srv-print {
  hardware ethernet 52:54:00:12:34:56;
  fixed-address 192.168.1.50;
}
```

Ajuste les IPs selon ton réseau réel.

#### Étape 4 — Vérifier la syntaxe (2 min)

```bash
sudo dhcpd -t -cf /etc/dhcp/dhcpd.conf
```

- [ ] Si OK : `Config file: /etc/dhcp/dhcpd.conf, Database file: ..., PID file: ...`
- [ ] Si erreur : message clair indiquant le numéro de ligne

#### Étape 5 — Démarrer (5 min)

```bash
sudo systemctl restart isc-dhcp-server
sudo systemctl enable isc-dhcp-server
sudo systemctl status isc-dhcp-server
```

- [ ] Statut : active (running)

Si erreur : `journalctl -u isc-dhcp-server`

#### Étape 6 — Tester depuis un client (15 min)

Le plus simple : un autre PC sur le même LAN (VM ou physique). Configure-le en DHCP.

Si tu n'as pas de client facile :
- Crée une 2ème VM ou utilise un live USB
- Ou désactive le DHCP de ta box pendant 5 min (avec son accord 😅)

Sur le client (Linux) :
```bash
sudo dhclient -r ens33       # Release
sudo dhclient ens33          # Renew
ip a                         # Voir l'IP attribuée
```

Tu dois recevoir une IP dans 192.168.1.100-150.

#### Étape 7 — Voir les baux (5 min)

```bash
sudo cat /var/lib/dhcp/dhcpd.leases
```

Tu vois chaque bail :
```
lease 192.168.1.105 {
  starts 1 2026/06/14 12:34:56;
  ends 1 2026/06/14 12:44:56;
  hardware ethernet 08:00:27:aa:bb:cc;
  client-hostname "client-pc";
}
```

#### Étape 8 — Capture DHCP avec Wireshark (10 min)

Lance Wireshark sur l'interface du LAN, filtre : `dhcp` ou `bootp`.

Depuis le client : `sudo dhclient -r ens33 && sudo dhclient ens33`

- [ ] Tu vois la séquence DORA dans Wireshark
- [ ] Examine chaque paquet : MAC du client, options demandées, etc.

### Partie 2 — DHCP Relay sur Cisco (1h30)

On va faire un lab où un serveur DHCP sur VLAN 10 sert les clients sur VLAN 20 et VLAN 30.

#### Topologie EVE-NG

```
                    Switch L3 / Router
                          ├── VLAN 10 : 192.168.10.0/24 (serveur DHCP en 10.10)
                          ├── VLAN 20 : 192.168.20.0/24 (clients)
                          └── VLAN 30 : 192.168.30.0/24 (clients)
```

#### Étape 1 — Configurer le switch L3 (15 min)

```
configure terminal
hostname SW-L3

ip routing

vlan 10
 name SERVERS
vlan 20
 name USERS-A
vlan 30
 name USERS-B

interface Vlan10
 ip address 192.168.10.1 255.255.255.0
 no shutdown

interface Vlan20
 ip address 192.168.20.1 255.255.255.0
 ip helper-address 192.168.10.5      ! IP du serveur DHCP
 no shutdown

interface Vlan30
 ip address 192.168.30.1 255.255.255.0
 ip helper-address 192.168.10.5
 no shutdown

! Ports access
interface Gi0/0
 switchport mode access
 switchport access vlan 10

interface Gi0/1
 switchport mode access
 switchport access vlan 20

interface Gi0/2
 switchport mode access
 switchport access vlan 30

end
write
```

#### Étape 2 — Ajouter les subnets sur le serveur DHCP (15 min)

Édite le `dhcpd.conf` du serveur Linux (sur VLAN 10) :
```
subnet 192.168.10.0 netmask 255.255.255.0 {
  # Serveur lui-même, pas de range nécessaire (sauf si on veut des clients sur VLAN 10)
}

subnet 192.168.20.0 netmask 255.255.255.0 {
  range 192.168.20.100 192.168.20.150;
  option routers 192.168.20.1;        ! SVI VLAN 20 sur SW-L3
  option subnet-mask 255.255.255.0;
  option domain-name-servers 192.168.10.10, 8.8.8.8;
}

subnet 192.168.30.0 netmask 255.255.255.0 {
  range 192.168.30.100 192.168.30.150;
  option routers 192.168.30.1;
  option subnet-mask 255.255.255.0;
  option domain-name-servers 192.168.10.10, 8.8.8.8;
}
```

⚠️ Important : pour que le DHCP serve un subnet via relay, il faut que **le serveur ait une route vers ce subnet** (et l'inverse). Si le serveur Linux n'a qu'une IP dans 192.168.10.0/24, il faut une route statique vers 192.168.20.0/24 et 192.168.30.0/24 via le SW-L3 (ou défaut).

```bash
# Sur le serveur DHCP
sudo ip route add 192.168.20.0/24 via 192.168.10.1
sudo ip route add 192.168.30.0/24 via 192.168.10.1

# Permanent : éditer /etc/network/interfaces ou Netplan selon ta distrib
```

Restart DHCP :
```bash
sudo systemctl restart isc-dhcp-server
```

#### Étape 3 — Tester avec un client VPCS (15 min)

Sur EVE-NG, ajoute un PC VPCS sur Gi0/1 (VLAN 20) :

```
PC1> dhcp
DDORA  IP 192.168.20.100/24  GW 192.168.20.1
```

- [ ] PC1 reçoit une IP dans la plage 192.168.20.100-150 ✅
- [ ] PC1 a la GW 192.168.20.1
- [ ] PC1 a les DNS configurés

Pareil avec un PC sur VLAN 30.

#### Étape 4 — Inspection des baux (10 min)

Sur le serveur DHCP :
```bash
sudo cat /var/lib/dhcp/dhcpd.leases
```

Tu vois tous les baux, dont ceux des VLANs 20 et 30, avec l'option **giaddr** (gateway address) qui indique le relay.

#### Étape 5 — Wireshark sur le relay (15 min)

Sur EVE-NG, capture sur le lien VLAN 10 entre SW-L3 et serveur DHCP.

Filtre : `dhcp`

- [ ] Tu vois le DISCOVER **relayé en unicast** par SW-L3 (source = 192.168.10.1, dest = 192.168.10.5)
- [ ] Champ giaddr = 192.168.20.1 (indique l'origine du DISCOVER, sert au serveur à choisir le bon subnet)

### Partie 3 — DHCP Cisco natif (bonus 30 min)

Tu peux aussi faire le DHCP **directement sur le routeur** Cisco, sans serveur Linux :

```
ip dhcp excluded-address 192.168.20.1 192.168.20.99       ! Réservé au routeur et alloc statiques

ip dhcp pool VLAN20-POOL
 network 192.168.20.0 255.255.255.0
 default-router 192.168.20.1
 dns-server 192.168.10.10 8.8.8.8
 domain-name lab.local
 lease 0 8 0       ! 8 heures
```

Pour des PME ou homelab, c'est souvent suffisant et plus simple qu'un serveur DHCP Linux dédié.

---

## 🏋️ Exercices de validation

1. **Cite les 4 étapes du processus DHCP dans l'ordre.**
2. **Ports UDP utilisés par DHCP ?**
3. **Pourquoi le DISCOVER est-il en broadcast ?**
4. **À quoi sert `ip helper-address` ?**
5. **À quel pourcentage du bail le client tente-t-il de renouveler ?**
6. **Que fait `excluded-address` dans la config DHCP Cisco ?**
7. **Comment réserver une IP fixe pour une MAC précise (Linux DHCP) ?**

<details>
<summary>📋 Solutions</summary>

1. DORA : Discover, Offer, Request, Ack
2. UDP 67 (serveur) et UDP 68 (client)
3. Le client n'a pas encore d'IP et ne sait pas où sont les serveurs DHCP → il diffuse à tout le monde
4. Faire du DHCP relay : transmettre les broadcasts DHCP d'un VLAN à un serveur DHCP situé sur un autre VLAN
5. À 50% du bail (puis 87,5% si pas de réponse)
6. Exclut une plage d'IPs du pool d'attribution DHCP (pour les serveurs, gateways, allocations statiques)
7. Avec un bloc `host` qui matche la `hardware ethernet` (MAC) et fixe `fixed-address`

</details>

---

## ⚠️ Pièges courants

- **Pas de route retour** : le serveur DHCP doit pouvoir ping le subnet du client (donc avoir une route). Sinon, l'OFFER ne revient pas.
- **Range qui chevauche une IP fixe** : le client peut recevoir une IP déjà utilisée → conflit. Toujours `excluded-address` pour les IPs serveurs/gateway.
- **2 DHCP servers concurrents** sur le même LAN sans coordination : chaque PC reçoit une IP aléatoire de l'un ou l'autre. Conflit IP probable. Soit isoler, soit utiliser le **failover DHCP**.
- **`authoritative;` manquant** : isc-dhcp-server ne répond pas aux DHCPREQUEST pour des IPs qu'il ne connaît pas (silencieux). Ajoute-le.
- **Switch IP source-guard activé** sans réservation : bloque les DHCP discovers. Connaitre cette feature pour le troubleshooting.
- **Firewall sur le serveur DHCP** qui bloque UDP/67 : DORA ne marche pas. Ouvre le port.

---

## 📚 Ressources

- **Vidéo FR** : YouTube → "Cocadmin DHCP"
- **Lecture FR** : it-connect.fr → "DHCP isc-dhcp-server"
- **Doc ISC** : https://kb.isc.org/docs

---

## ✅ Checklist finale Semaine 2

- [ ] DHCP server installé et configuré sur Debian
- [ ] Client reçoit une IP par DORA → testé et observé Wireshark
- [ ] Réservation par MAC fonctionnelle (option host)
- [ ] Lab DHCP Relay : 1 serveur DHCP sert 2 VLANs via `ip helper-address`
- [ ] Logs et baux examinés (`/var/lib/dhcp/dhcpd.leases`)
- [ ] Bonus : DHCP natif Cisco testé sur routeur
- [ ] 7 exercices de validation réussis
- [ ] Score auto-éval Semaine 2 /10

🎉 **Semaine 2 terminée.** Tu maîtrises maintenant routage statique + OSPF + Linux base + NAT + DNS master/slave + DHCP relay.

🛑 **18h dimanche → OFF total. Reviens lundi 21h pour la Semaine 3 (Firewall + VPN + Linux suite).**
