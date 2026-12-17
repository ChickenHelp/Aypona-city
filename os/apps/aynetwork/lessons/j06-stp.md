# 🌳 J06 — STP & RSTP

> **Semaine 1 · Jour 6 (samedi) · 4h** · Track : Réseau

## 🎯 Objectifs

- Comprendre pourquoi les boucles L2 sont catastrophiques (broadcast storm)
- Maîtriser l'algorithme STP : élection du root bridge, états des ports
- Connaître les améliorations RSTP (convergence rapide)
- Observer STP en action dans un lab à 3 switches

---

## 📖 Théorie

### Le problème : boucles L2

Si tu connectes 2 switches par 2 câbles (pour la redondance), tu crées une **boucle**. Comme les switches floodent les broadcasts sur tous les ports sauf l'arrivée, la trame circule **indéfiniment** :

```
SW1 ⇄ SW2
SW1 ⇄ SW2 (2ème câble)
```

Une trame broadcast :
1. Arrive sur SW1
2. SW1 flood vers SW2 par le câble 1
3. SW2 flood vers SW1 par le câble 2
4. SW1 reflood... etc. à l'infini

Conséquences :
- **Broadcast storm** : le réseau s'effondre en secondes
- **MAC flapping** : la même MAC vue sur 2 ports différents → table MAC instable
- **Disponibilité = 0**

**Solution** : un protocole qui **détecte les boucles** et **bloque** logiquement certains liens redondants. C'est **STP** (Spanning Tree Protocol).

### Algorithme STP (802.1D — original)

**Idée** : transformer le réseau en **arbre** (pas de boucle), en gardant la redondance comme backup.

**Étapes** :

1. **Élection du Root Bridge** : un seul switch devient la "racine" de l'arbre.
   - Critère : **plus petit Bridge ID** (priorité + MAC)
   - Priorité par défaut Cisco : **32768**, modifiable par incréments de 4096
   - En cas d'égalité de priorité : plus petite MAC

2. **Élection du Root Port (RP) sur chaque switch non-root** : le port qui mène au root bridge avec le **coût le plus bas**.
   - Coût = somme des coûts des liens traversés
   - Coûts par défaut : 100M = 19, 1G = 4, 10G = 2

3. **Élection du Designated Port (DP) sur chaque segment** : le port qui peut envoyer du trafic depuis ce segment vers le root.

4. **Les autres ports** (non RP, non DP) → **Blocking** (bloqués, mais surveillent les BPDU pour réactivation en cas de panne).

### États des ports STP

| État | Comportement |
|------|--------------|
| **Disabled** | Port admin-down, rien ne passe |
| **Blocking** | Bloqué, écoute les BPDU uniquement |
| **Listening** | Écoute, prépare une éventuelle activation (15s) |
| **Learning** | Apprend les MAC, sans forwarder (15s) |
| **Forwarding** | Actif, trafic passe normalement |

⚠️ Avec STP, **30 secondes** entre branchement d'un câble et port forwarding. Long.

### BPDU (Bridge Protocol Data Unit)

Les switches s'échangent en permanence des **BPDU** (toutes les 2 sec par défaut) sur tous leurs ports. Une BPDU contient :
- Bridge ID de l'émetteur
- Bridge ID du root supposé
- Coût pour atteindre le root
- Port ID

C'est avec ces infos que les switches élisent root, calculent les coûts, et décident qui bloque/forward.

### RSTP (802.1w — Rapid STP, le standard actuel)

STP était trop lent (30s de convergence). **RSTP** corrige ça :
- Convergence en **quelques secondes** au lieu de 30s
- Remplace les états Listening / Learning par un seul **Discarding**
- Nouveaux rôles : Alternate Port (backup du RP), Backup Port (backup du DP)
- Compatible STP (peut s'adapter)

C'est **RSTP qui tourne par défaut** sur les switches Cisco modernes (`spanning-tree mode rapid-pvst`).

### MSTP (Multiple Spanning Tree, 802.1s)

Si tu as beaucoup de VLANs, faire tourner 1 STP par VLAN est lourd. MSTP permet de **regrouper plusieurs VLANs en instances STP**. Utilisé en datacenter / grandes entreprises.

### PortFast & BPDU Guard (sécurité)

Sur un port **access** (vers un PC), on ne veut pas attendre 30s. On active **PortFast** : le port passe direct en Forwarding.

```
interface Gi0/1
 switchport mode access
 spanning-tree portfast
 spanning-tree bpduguard enable
```

🔹 **PortFast** : passage immédiat en Forwarding (PC final, pas de boucle possible)
🔹 **BPDU Guard** : si une BPDU est reçue sur ce port (genre quelqu'un branche un switch sauvage), le port est **err-disabled** automatiquement. Sécurité essentielle.

### Bridge Priority — comment forcer le Root

Le Root doit être un switch **central, performant, stable**. Pas un switch d'accès au fond d'un couloir.

Pour forcer un switch à devenir Root :
```
spanning-tree vlan 1-4094 priority 4096
```

Le switch avec priorité 4096 gagnera contre tous les switches en 32768 par défaut.

---

## 🧪 Lab — STP en action (3 switches en triangle)

### Topologie

```
       ┌──────┐
       │ SW1  │  ← futur Root (à forcer)
       └──┬─┬─┘
       Gi0/1│ │Gi0/2
            │ │
   ┌────────┘ └─────────┐
   │                    │
┌──┴───┐ Gi0/3      ┌──┴───┐
│ SW2  │────────────│ SW3  │
└──────┘            └──────┘
```

3 switches en triangle, chacun a 3 liens : 2 vers les autres switches.

### Setup EVE-NG

- [ ] Nouveau lab : `S1-J06-STP`
- [ ] 3 switches : SW1, SW2, SW3
- [ ] Connecte en triangle (3 liens)
- [ ] Démarre tout

### Configuration initiale (sur les 3 switches)

```
enable
configure terminal

hostname SW1   (à adapter pour SW2 et SW3)

! Active RSTP
spanning-tree mode rapid-pvst

! Bring up des ports trunk
interface range Gi0/1 - 3
 switchport trunk encapsulation dot1q
 switchport mode trunk

end
write
```

### Étape 1 — Observer le root spontané (15 min)

Sur chaque switch :
```
show spanning-tree vlan 1
```

- [ ] Identifie quel switch est Root (le seul avec "This bridge is the root")
- [ ] Note la MAC du root → c'est celui avec la plus petite MAC (puisque priorité par défaut identique sur les 3)
- [ ] Sur les non-root : repère le Root Port (RP) et l'Alternate Port (ALT - bloqué)

### Étape 2 — Forcer SW1 comme root (15 min)

Sur SW1 :
```
configure terminal
spanning-tree vlan 1 priority 4096
end
```

- [ ] Refais `show spanning-tree vlan 1` sur les 3 switches
- [ ] SW1 doit maintenant être root
- [ ] Note le changement de rôle des ports sur SW2 et SW3

### Étape 3 — Provoquer une panne (15 min)

- [ ] Sur EVE-NG, supprime le lien entre SW1 et SW2
- [ ] Sur SW2 : refais `show spanning-tree vlan 1`
- [ ] SW2 doit avoir basculé : son port vers SW3 est maintenant Root Port (il passe par SW3 pour atteindre SW1)
- [ ] Mesure le temps de convergence : avec RSTP, c'est **2-3 secondes** max

### Étape 4 — Restaure et observe (10 min)

- [ ] Remets le lien SW1↔SW2
- [ ] STP reconverge → l'ancien lien direct redevient Root Port pour SW2
- [ ] Le lien SW2↔SW3 redevient Alternate (bloqué)

### Étape 5 — PortFast + BPDU Guard (15 min)

- [ ] Ajoute un PC (VPCS) sur SW2 port Gi0/4
- [ ] Sur SW2 :
  ```
  interface Gi0/4
   switchport mode access
   spanning-tree portfast
   spanning-tree bpduguard enable
  ```
- [ ] Démarre le PC → `show spanning-tree interface Gi0/4` → état Forwarding **immédiat**
- [ ] **Test BPDU Guard** : remplace le PC par un mini-switch ou un autre node Cisco. Le port doit passer en `err-disabled` quand il reçoit une BPDU.

### Étape 6 — Captures Wireshark (15 min)

EVE-NG permet de capturer le trafic sur un lien :
- [ ] Clic-droit sur un lien entre 2 switches → Capture
- [ ] Wireshark s'ouvre via WebSocket (avec le plugin EVE-NG installé)
- [ ] Filtre : `stp`
- [ ] Observe les BPDU : Bridge ID, Root ID, Cost, Port ID
- [ ] Note dans Obsidian la fréquence (toutes les 2s par défaut)

### Étape 7 — Reset & Doc (15 min)

- [ ] Sauve la topologie sur EVE-NG
- [ ] Dans Obsidian, fais un schéma de la topologie avec :
  - Root, Root Ports, Designated Ports, Alternate Ports
  - Priorité de chaque switch
  - Temps de convergence mesuré

---

## 🏋️ Exercices de validation

1. **Qu'est-ce qu'un broadcast storm ?**
2. **Quel est le critère principal pour élire le root bridge ?**
3. **Combien de Root Port maximum par switch ?**
4. **Que fait BPDU Guard ?**
5. **Différence STP vs RSTP en une phrase ?**
6. **Sur quel port active-t-on PortFast ?**
7. **Comment force-t-on un switch à devenir root ?**

<details>
<summary>📋 Solutions</summary>

1. Boucle L2 où une trame broadcast circule indéfiniment, saturant le réseau
2. Plus petit Bridge ID (priorité, puis MAC en tie-break)
3. **Un seul** Root Port par switch (le chemin de moindre coût vers le root)
4. Désactive automatiquement (err-disabled) un port qui reçoit une BPDU alors qu'il est censé être un port access (anti-sabotage / anti-erreur)
5. STP convergence en 30s, RSTP en 2-3s
6. Port **access** vers un PC final (jamais sur un trunk vers un autre switch !)
7. `spanning-tree vlan X priority 4096` (ou 0 pour être sûr)

</details>

---

## ⚠️ Pièges courants

- **Activer PortFast sur un trunk** : catastrophe garantie. PortFast = uniquement vers PC final.
- **Oublier BPDU Guard** : sans BPDU Guard, un employé branche un switch perso → STP recalcule → boucle possible / panne.
- **Modifier la priority par +1** : la priorité STP se modifie par **incréments de 4096** (sinon ignoré par certains équipements). Valeurs valides : 0, 4096, 8192, 12288, 16384, 20480, 24576, 28672, 32768, etc.
- **Confondre RSTP et MSTP** : RSTP = 1 instance par VLAN (sur Cisco PVST+). MSTP = plusieurs VLANs groupés en instances.
- **MAC flapping logs** : si tu vois `MAC flapping between Gi0/X and Gi0/Y`, **boucle physique détectée**. Vérifie STP et le câblage.

---

## 📚 Ressources

- **Vidéo FR** : YouTube → "Cisco STP expliqué"
- **Lecture FR** : it-connect.fr → "Spanning Tree Protocol"
- **Cisco STP guide** : https://www.cisco.com/c/en/us/support/docs/lan-switching/spanning-tree-protocol/
- **Drill** : AyNetwork module Acronymes (questions STP, BPDU)

---

## ✅ Checklist finale

- [ ] Lab S1-J06-STP créé avec 3 switches en triangle
- [ ] RSTP activé sur les 3 switches
- [ ] Root spontané identifié, puis SW1 forcé comme root
- [ ] Panne simulée, convergence observée (< 3 sec)
- [ ] PortFast + BPDU Guard configurés sur un port access
- [ ] Capture Wireshark des BPDU réussie
- [ ] Schéma topologie + rôles des ports dans Obsidian
- [ ] 7 exercices de validation réussis
- [ ] Score auto-éval /10
