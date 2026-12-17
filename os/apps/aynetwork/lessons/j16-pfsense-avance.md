# ⚙️ J16 — pfSense avancé : NAT 1:1, aliases, schedules

> **Semaine 3 · Jour 16 · 2h** · Track : Réseau

## 🎯 Objectifs

- Maîtriser les aliases (groupes d'IPs, ports, FQDN)
- Configurer le NAT 1:1 et le NAT outbound manuel
- Mettre en place des règles avec schedules
- Activer un IDS basique (Suricata)

---

## 📖 Théorie

### Aliases : la base de la maintenabilité

Sans alias, tu auras 50 règles "Allow 192.168.1.10, 192.168.1.20, 192.168.1.30 vers port 22, 80, 443". **Cauchemar à maintenir**.

Avec alias :
- `ADMIN_HOSTS` = liste d'IPs des postes admin
- `WEB_PORTS` = 80, 443
- Une seule règle : "Allow ADMIN_HOSTS → server WEB_PORTS"

Types d'alias :
- **Host(s)** : liste d'IPs
- **Network(s)** : liste de CIDRs
- **Port(s)** : liste de ports / range
- **URL Table** : liste téléchargée depuis une URL externe (ex: blocklist IPs malveillantes auto-update)
- **FQDN** : pfSense résout périodiquement les DNS

### NAT 1:1

Tu as plusieurs IPs publiques (rare en PME, courant en datacenter). Tu veux mapper :
```
WAN 203.0.113.10  ⇄  192.168.99.10 (serveur web)
WAN 203.0.113.11  ⇄  192.168.99.11 (serveur mail)
WAN 203.0.113.12  ⇄  192.168.99.12 (serveur backup)
```

Avantage par rapport au port forward : **tous les ports** sont mappés automatiquement.

### NAT outbound manuel

Par défaut, pfSense fait du **automatic outbound NAT** : tout LAN → WAN est NATé sur l'IP du WAN. Mais parfois tu veux personnaliser :
- Forcer un client précis à sortir avec une IP publique spécifique
- Désactiver le NAT pour certains flux (ex: VPN site-to-site où les IPs internes doivent être préservées)

Modes :
- **Automatic** : pfSense gère tout (défaut, OK pour 99% des cas)
- **Hybrid** : auto + tes règles en plus
- **Manual** : tu gères tout

### Schedules : règles temporelles

Permet d'activer/désactiver une règle selon l'heure ou le jour.

Exemples :
- "Bloquer Facebook entre 9h et 18h en semaine"
- "Allow le SSH externe seulement aux heures de bureau"
- "Wi-Fi invité actif que de 8h à 22h"

### Floating rules

Règles qui s'appliquent à **toutes** les interfaces ou en sens spécifique (in/out). Avancé.

Cas d'usage : appliquer une règle "block country XX" sur toutes les interfaces sans la dupliquer.

### Logging et reporting

pfSense intègre :
- **Status → System Logs → Firewall** : logs en temps réel
- **Status → Traffic Graph** : trafic par interface en temps réel
- **Diagnostics → pftop** : table des états (l'équivalent de `top` mais pour les connexions)
- **Reporting** (via plugin Telegraf + Grafana ou solution équivalente)

### Suricata / Snort : IDS/IPS

pfSense peut héberger un **IDS** (Intrusion Detection System) ou **IPS** (Prevention) :
- **Suricata** : moderne, multithreadé (préféré)
- **Snort** : historique, encore très utilisé

Détecte les patterns d'attaque (scans, exploits, malware C&C) selon des signatures (règles téléchargées depuis ET Open ou Snort VRT).

---

## 🧪 Lab — Exercices pratiques pfSense avancé

Reprends ton lab `S3-J15-pfSense`.

### Partie 1 — Aliases (30 min)

#### Étape 1 — Créer des aliases

**Firewall → Aliases → IPs → Add**

Alias 1 : `ADMINS`
- Type : Host(s)
- IPs : 192.168.1.10, 192.168.1.11 (postes admin)

Alias 2 : `INTERNAL_NETS`
- Type : Network(s)
- Networks : 192.168.1.0/24, 192.168.99.0/24

Alias 3 (FQDN) : `GOOGLE_DNS`
- Type : Host(s) (mais via FQDN)
- Hosts : dns.google → pfSense résout périodiquement

Alias 4 (Port) : `WEB_PORTS`
- Type : Port(s)
- Ports : 80, 443

#### Étape 2 — Utiliser dans une règle

**Firewall → Rules → LAN → Add** :
- Source : `ADMINS` (alias, autocomplétion)
- Destination : any
- Destination port : `WEB_PORTS`
- Description : "Admins web access"

### Partie 2 — NAT outbound manuel (20 min)

**Firewall → NAT → Outbound** :
- Mode : Manual Outbound NAT rule generation
- Save

pfSense affiche les règles qu'il avait en automatique → tu peux maintenant les modifier.

Exemple : forcer le client 192.168.1.50 à sortir avec une IP publique différente (si tu en as une) :
- Add manual outbound NAT rule
- Interface : WAN
- Source : single host 192.168.1.50
- Translation : interface address ou IP statique

### Partie 3 — Schedule pour bloquer Facebook (20 min)

#### Étape 1 — Créer le schedule

**Firewall → Schedules → Add** :
- Name : `BusinessHours`
- Description : 9h-18h lundi-vendredi
- Sélectionne lundi-vendredi, 9:00 - 18:00
- Save

#### Étape 2 — Bloquer Facebook pendant ces heures

Alias FQDN :
- Name : `BLOCKED_SITES`
- Type : Host(s) (FQDN supportés)
- Hosts : facebook.com, www.facebook.com, m.facebook.com, instagram.com

Règle (au-dessus de la règle "default allow LAN") :
- Action : Block
- Source : LAN net
- Destination : `BLOCKED_SITES`
- Schedule : `BusinessHours`
- Description : "Block social media business hours"

Apply Changes.

⚠️ Limite : ça bloque sur DNS, donc inefficace si l'utilisateur utilise un autre DNS ou un VPN. Solution complète = filtrage DNS (pfBlockerNG plugin).

### Partie 4 — pfBlockerNG (30 min)

Plugin essentiel pour le filtrage DNS et géolocalisation.

#### Installation

**System → Package Manager → Available Packages** → pfBlockerNG-devel → Install

#### Configuration de base

**Firewall → pfBlockerNG** → Wizard :
- Configure les interfaces (généralement WAN out + LAN in)
- Active DNSBL (filtrage DNS)
- Sélectionne quelques listes : ads (publicités), malware, phishing

#### Test

Après quelques minutes, les listes se téléchargent. Pour tester :
- Depuis un client LAN : `nslookup doubleclick.net` → résolu vers 0.0.0.0 ou bloqué
- Surfe avec un navigateur → moins de pubs

### Partie 5 — Activer Suricata (40 min)

#### Installation

**System → Package Manager → Available Packages** → Suricata → Install

#### Configuration

**Services → Suricata** :

1. **Global Settings** :
   - Install ET Open rules : check
   - Save

2. **Update** :
   - Update les règles

3. **Interfaces → Add (WAN)** :
   - Enable on this interface : check
   - Block offenders : NO d'abord (mode IDS seulement)
   - Save

4. **Categories → WAN** :
   - Coche quelques catégories : `emerging-trojan.rules`, `emerging-malware.rules`, `emerging-scan.rules`
   - Save

5. **Démarrer Suricata** sur l'interface WAN (icône play)

#### Test

**Services → Suricata → Alerts → WAN** :

Lance un scan nmap depuis l'extérieur (un PC simulé sur le côté WAN) vers ton IP WAN :
```bash
nmap -sV <IP-WAN-pfsense>
```

- [ ] Tu vois des alertes "scan" dans l'onglet Alerts ✅

#### Passer en IPS

Une fois confiant que ça ne génère pas de faux positifs :
- Interfaces → WAN → Block offenders : Yes
- Block on : Both (source et destination)

Les attaquants détectés sont automatiquement ajoutés à la table de blocage.

---

## 🏋️ Exercices de validation

1. **Quel type d'alias pour une liste de réseaux ?**
2. **Que fait NAT outbound mode "Hybrid" ?**
3. **À quoi sert un schedule ?**
4. **Suricata est un IDS ou IPS ?**
5. **Différence pfBlockerNG vs filtrage par alias FQDN ?**
6. **Une URL Table alias se met à jour comment ?**

<details>
<summary>📋 Solutions</summary>

1. Network(s)
2. Combine NAT automatique pfSense + tes règles personnalisées
3. Activer/désactiver une règle selon le jour/l'heure (ex: bloquer un site pendant les heures de bureau)
4. **Les deux**. En mode "alert only" = IDS. En mode "block offenders" = IPS.
5. pfBlockerNG bloque au niveau DNS (résolution) et IP (blacklists). Alias FQDN ne bloque que par destination IP résolue. pfBlockerNG est plus complet et automatisé.
6. Téléchargement périodique depuis une URL externe (configurable, souvent 1h ou 6h)

</details>

---

## ⚠️ Pièges courants

- **Aliases nommés avec espaces ou caractères spéciaux** : interdit. Lettres, chiffres, underscore uniquement.
- **NAT outbound manuel sans avoir reproduit les règles auto** : tu coupes l'accès Internet aux clients LAN. Toujours partir du "Hybrid" pour ne pas casser le défaut.
- **Schedule mal configuré (timezone)** : vérifie le fuseau pfSense dans **System → General Setup**
- **Suricata bloque ton propre trafic légitime** : ajoute tes IPs internes à la liste blanche dans Suricata → Pass Lists
- **Sur-bloquer avec pfBlockerNG** : trop de blocages = expérience utilisateur pourrie. Commence avec listes prudentes, ajoute progressivement.
- **Ignorer les logs IDS** : un IDS qui crie dans le vide ne sert à rien. Configure une alerte (email, Telegram via webhook…).

---

## 📚 Ressources

- **Doc pfBlockerNG** : https://docs.netgate.com/pfsense/en/latest/packages/pfblockerng/
- **Doc Suricata** : https://suricata.io/documentation/
- **ET Open rules** : https://rules.emergingthreats.net/
- **Wiki pfSense** : https://docs.netgate.com/pfsense/

---

## ✅ Checklist finale

- [ ] 4 aliases créés (host, network, FQDN, port)
- [ ] Règle utilisant un alias fonctionnelle
- [ ] NAT outbound passé en mode Manual ou Hybrid
- [ ] Schedule "BusinessHours" créé
- [ ] Règle de blocage avec schedule active
- [ ] pfBlockerNG installé et configuré (au moins DNSBL basique)
- [ ] Suricata installé + 3 catégories de rules actives
- [ ] Scan nmap détecté dans les alertes Suricata
- [ ] 6 exercices de validation réussis
- [ ] Score auto-éval /10
