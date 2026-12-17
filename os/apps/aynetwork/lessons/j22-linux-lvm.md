# 💾 J22 — Linux : LVM, RAID, fstab

> **Semaine 4 · Jour 22 · 2h** · Track : Linux

## 🎯 Objectifs

- Comprendre les volumes physiques, groupes et logiques (LVM)
- Maîtriser `pvcreate`, `vgcreate`, `lvcreate`, `lvresize`
- Connaître les niveaux de RAID logiciel (mdadm)
- Configurer le montage automatique via `/etc/fstab`

---

## 📖 Théorie

### Pourquoi LVM ?

**LVM** (Logical Volume Manager) = abstraction entre les disques physiques et le système de fichiers. Avantages :

- 🔧 **Redimensionnement à chaud** : agrandir un volume sans redémarrer
- 💽 **Agrégation** : combiner plusieurs disques en un seul "pool"
- 📸 **Snapshots** : capturer un état pour backup ou rollback
- 🔄 **Migration** : déplacer un volume d'un disque physique à un autre sans coupure
- 🧰 **Thin provisioning** : allouer de l'espace virtuel > espace réel

### Architecture LVM

```
   Disques physiques :  /dev/sdb  /dev/sdc  /dev/sdd
        ▼               ▼          ▼          ▼
   Physical Volumes (PV) : pv1     pv2        pv3
                 \         |         /
                  ─── Volume Group (VG) "vg_data" ───
                  /          |          \
   Logical Volumes (LV) :   lv_app    lv_db    lv_logs
        ▼                    ▼          ▼          ▼
   Systèmes de fichiers :   ext4      ext4      ext4
        ▼                    ▼          ▼          ▼
   Points de montage :    /app       /db        /logs
```

3 niveaux :
1. **PV** : un disque/partition formaté pour LVM
2. **VG** : "pool" qui regroupe un ou plusieurs PV
3. **LV** : "tranche" du VG, utilisable comme un disque

### Commandes LVM essentielles

```bash
# Lister
pvs                          # Physical volumes
vgs                          # Volume groups
lvs                          # Logical volumes
pvdisplay /dev/sdb           # Détails d'un PV
vgdisplay vg_data
lvdisplay /dev/vg_data/lv_app

# Créer
pvcreate /dev/sdb
vgcreate vg_data /dev/sdb /dev/sdc
lvcreate -L 10G -n lv_app vg_data
lvcreate -l 100%FREE -n lv_logs vg_data    # Utilise tout l'espace restant

# Étendre
lvextend -L +5G /dev/vg_data/lv_app        # Ajoute 5 Go
lvextend -l +100%FREE /dev/vg_data/lv_app  # Tout l'espace libre
resize2fs /dev/vg_data/lv_app              # Pour ext4
xfs_growfs /mountpoint                     # Pour XFS

# Réduire (DANGEREUX, à éviter)
# Nécessite démonter, fsck, resize2fs --shrink, lvreduce

# Snapshot
lvcreate -L 1G -s -n snap_app /dev/vg_data/lv_app
# Restaurer
lvconvert --merge /dev/vg_data/snap_app
# Supprimer
lvremove /dev/vg_data/snap_app
```

### RAID (Redundant Array of Independent Disks)

RAID = combiner plusieurs disques pour de la **performance** et/ou **résilience**.

| RAID | Description | Disques min | Tolérance panne | Performance |
|------|-------------|-------------|-----------------|-------------|
| **0** | Stripe (entrelacement) | 2 | ❌ Aucune | 🚀 Très rapide R+W |
| **1** | Mirror (miroir) | 2 | ✅ 1 disque | Rapide R, normal W |
| **5** | Stripe + parity | 3 | ✅ 1 disque | Rapide R, lent W |
| **6** | Stripe + double parity | 4 | ✅ 2 disques | Rapide R, lent W |
| **10** | Mirror + Stripe (0+1) | 4 | ✅ 1 par mirror | 🚀 Rapide R+W |

🔹 **RAID 0** : performance maximale, mais 1 disque mort = tout perdu. Usage : caches, données régénérables.
🔹 **RAID 1** : safe pour 2 disques, capacité utile = capacité d'un seul disque
🔹 **RAID 5** : compromis classique, 1 disque de parité réparti. 3 disques minimum, capacité utile = (N-1) × taille
🔹 **RAID 6** : RAID 5 avec 2 parités, supporte 2 pannes simultanées
🔹 **RAID 10** : top performance + résilience, mais 50% de la capacité perdue

**Important** : RAID ≠ backup. RAID protège contre les **pannes hardware**. Un `rm -rf /` ou un ransomware impactera tous les disques du RAID. **Backup hors-RAID requis.**

### mdadm : RAID logiciel Linux

```bash
# Créer un RAID 1 (mirror)
sudo mdadm --create /dev/md0 --level=1 --raid-devices=2 /dev/sdb /dev/sdc

# Voir l'état
sudo mdadm --detail /dev/md0
cat /proc/mdstat

# Sauvegarder la config
sudo mdadm --detail --scan | sudo tee -a /etc/mdadm/mdadm.conf
sudo update-initramfs -u

# Ajouter un disque hot-spare
sudo mdadm --add /dev/md0 /dev/sdd

# Retirer un disque cassé
sudo mdadm --fail /dev/md0 /dev/sdb
sudo mdadm --remove /dev/md0 /dev/sdb
```

### /etc/fstab : montage automatique

`/etc/fstab` liste les systèmes de fichiers à monter au boot.

Format :
```
# <file system>      <mount point>  <type>  <options>            <dump> <pass>
UUID=abc-1234-...    /              ext4    errors=remount-ro    0      1
UUID=def-5678-...    /home          ext4    defaults             0      2
/dev/vg_data/lv_app  /opt/app       ext4    defaults             0      2
192.168.10.10:/data  /mnt/nfs       nfs     defaults,_netdev     0      0
```

Options utiles :
- `defaults` = rw, suid, dev, exec, auto, nouser, async
- `noatime` = ne pas mettre à jour l'access time (perf+)
- `noexec` = pas d'exécutables (sécurité, pour /tmp)
- `nodev` = pas de devices (sécurité)
- `_netdev` = monter seulement quand le réseau est up (NFS, iSCSI)
- `errors=remount-ro` = en cas d'erreur, remonte en read-only (sécurité données)

`<pass>` : ordre du fsck au boot (0 = pas de fsck, 1 = root, 2 = autres).

UUIDs : préférable à `/dev/sdX` car immuables. Trouve avec `blkid`.

```bash
# Tester sans rebooter
sudo mount -a

# Voir les montages actifs
df -h
mount | column -t
findmnt
```

---

## 🧪 Lab — LVM + RAID + fstab

### Étape 1 — Ajouter 3 disques à ta VM Debian (10 min)

Sur VMware Fusion :
- VM éteinte (ou via Hot Add si supporté)
- Settings → Hard Disk → Add Device → Hard Disk → 5 Go × 3
- Démarre la VM

Vérification dans Debian :
```bash
lsblk
# Tu dois voir sdb, sdc, sdd
```

### Étape 2 — Partie LVM (60 min)

#### Installer LVM tools

```bash
sudo apt install -y lvm2
```

#### Créer 2 PV

```bash
sudo pvcreate /dev/sdb /dev/sdc
sudo pvs
sudo pvdisplay
```

#### Créer un VG

```bash
sudo vgcreate vg_data /dev/sdb /dev/sdc
sudo vgs
sudo vgdisplay vg_data
# Total ~10 Go (2x5G)
```

#### Créer 2 LV

```bash
sudo lvcreate -L 4G -n lv_app vg_data
sudo lvcreate -L 4G -n lv_logs vg_data
sudo lvs
```

#### Formater et monter

```bash
sudo mkfs.ext4 /dev/vg_data/lv_app
sudo mkfs.ext4 /dev/vg_data/lv_logs

sudo mkdir /opt/app /var/log_lv
sudo mount /dev/vg_data/lv_app /opt/app
sudo mount /dev/vg_data/lv_logs /var/log_lv

df -h | grep vg_data
```

#### Étendre un LV (DEMO clé)

```bash
# Ajoute 1 Go à lv_app
sudo lvextend -L +1G /dev/vg_data/lv_app
sudo resize2fs /dev/vg_data/lv_app

# Vérifie
df -h /opt/app
# Devrait montrer ~5 Go
```

À **chaud, sans coupure** : c'est le superpouvoir de LVM.

#### Snapshot LVM

```bash
# Crée un snapshot d'1 Go
sudo lvcreate -L 1G -s -n snap_app /dev/vg_data/lv_app

# Modifie des données dans /opt/app
sudo touch /opt/app/test1 /opt/app/test2

# Monter le snapshot ailleurs
sudo mkdir /mnt/snap
sudo mount /dev/vg_data/snap_app /mnt/snap
ls /mnt/snap
# Tu vois l'état AVANT la modification (pas de test1/test2)

# Supprimer le snapshot
sudo umount /mnt/snap
sudo lvremove -f /dev/vg_data/snap_app
```

#### Persister via fstab

```bash
# Trouve les UUID
sudo blkid /dev/vg_data/lv_app /dev/vg_data/lv_logs
```

Édite `/etc/fstab` :
```
/dev/vg_data/lv_app   /opt/app     ext4   defaults,noatime    0   2
/dev/vg_data/lv_logs  /var/log_lv  ext4   defaults,noatime    0   2
```

Ou avec UUID (recommandé) :
```
UUID=<uuid-1>   /opt/app     ext4   defaults,noatime    0   2
UUID=<uuid-2>   /var/log_lv  ext4   defaults,noatime    0   2
```

Teste :
```bash
sudo umount /opt/app /var/log_lv
sudo mount -a
df -h
```

### Étape 3 — Partie RAID logiciel (50 min)

On va utiliser le 3ème disque + un 4ème (ajoute-en encore un si nécessaire) pour faire un RAID 1.

Si tu n'as que sdd disponible, **détruis** d'abord le VG pour libérer sdc (en lab seulement) :
```bash
# DEMO uniquement, NE PAS faire en prod !
sudo umount /opt/app /var/log_lv
sudo lvremove -f vg_data/lv_app vg_data/lv_logs
sudo vgremove vg_data
sudo pvremove /dev/sdb /dev/sdc
```

Tu as maintenant sdb, sdc, sdd libres.

#### Installer mdadm

```bash
sudo apt install -y mdadm
```

#### Créer un RAID 1 (mirror)

```bash
sudo mdadm --create /dev/md0 --level=1 --raid-devices=2 /dev/sdb /dev/sdc
# Confirme "yes" si demande

# Voir l'état
sudo mdadm --detail /dev/md0
cat /proc/mdstat
# Tu vois "[UU]" = 2 disques up
```

#### Format et montage

```bash
sudo mkfs.ext4 /dev/md0
sudo mkdir /mnt/raid1
sudo mount /dev/md0 /mnt/raid1

# Vérifier
df -h /mnt/raid1
# ~5 Go (1 disque utile, l'autre est miroir)
```

#### Sauvegarder la config mdadm

```bash
sudo mdadm --detail --scan | sudo tee -a /etc/mdadm/mdadm.conf
sudo update-initramfs -u
```

#### Ajouter dans fstab

```bash
sudo blkid /dev/md0
```

`/etc/fstab` :
```
UUID=<uuid-md0>  /mnt/raid1  ext4  defaults,noatime  0  2
```

#### Simuler une panne disque (DEMO)

```bash
# Simule la panne de sdb
sudo mdadm --fail /dev/md0 /dev/sdb

# Voir l'état dégradé
sudo mdadm --detail /dev/md0
# Tu vois "[_U]" → un disque manquant, mais le RAID continue

# Tester accès
ls /mnt/raid1
sudo touch /mnt/raid1/test_pendant_panne

# Réintégrer (remplace par un nouveau disque en prod)
sudo mdadm --remove /dev/md0 /dev/sdb
sudo mdadm --zero-superblock /dev/sdb
sudo mdadm --add /dev/md0 /dev/sdb

# Voir la resynchro
cat /proc/mdstat
# Tu vois la progression %, peut prendre quelques minutes
```

C'est exactement comme ça que tu changeras un disque en prod : retire le mort, mets un neuf, `mdadm --add`. Resynchro automatique.

### Étape 4 — Combiner RAID + LVM (le combo pro) — bonus (20 min)

En prod, on fait souvent **PV sur RAID** pour cumuler les bénéfices :

```bash
# Crée un PV sur le RAID
sudo pvcreate /dev/md0

# VG sur le PV
sudo vgcreate vg_raid /dev/md0

# LV
sudo lvcreate -L 2G -n lv_secure vg_raid
sudo mkfs.ext4 /dev/vg_raid/lv_secure

# Bénéfice : tolérance panne (RAID) + flexibilité redimensionnement (LVM)
```

---

## 🏋️ Exercices de validation

1. **Quels sont les 3 niveaux de LVM ?**
2. **Comment étendre un LV en ligne ?**
3. **Que fait `mdadm --fail` ?**
4. **Différence RAID 5 vs RAID 6 ?**
5. **Pourquoi utiliser UUID dans fstab plutôt que /dev/sdX ?**
6. **Que signifie `noatime` en option de montage ?**
7. **RAID protège-t-il contre un `rm -rf /` accidentel ?**

<details>
<summary>📋 Solutions</summary>

1. Physical Volume (PV), Volume Group (VG), Logical Volume (LV)
2. `lvextend -L +XG /dev/vg/lv` puis `resize2fs` (ext4) ou `xfs_growfs` (xfs)
3. Marque un disque comme en panne dans le RAID (simulation ou retrait propre avant remove)
4. RAID 5 = 1 parité (tolère 1 panne). RAID 6 = 2 parités (tolère 2 pannes). RAID 6 plus sûr mais perd 2 disques de capacité utile.
5. UUID est unique et immuable. /dev/sdX peut changer si tu ajoutes/retires des disques (sdb peut devenir sdc).
6. Ne met PAS à jour la date d'accès (atime) à chaque lecture. Réduit l'usure SSD et améliore les perfs (moins d'écritures).
7. NON. RAID protège contre les **pannes hardware**. Une suppression logique impacte tous les disques simultanément. Le backup est OBLIGATOIRE en plus.

</details>

---

## ⚠️ Pièges courants

- **fstab cassé = boot impossible** : si tu mets un mauvais UUID, le système peut refuser de booter. Toujours tester avec `mount -a` avant de redémarrer. Si tu te plantes : boot en mode rescue et corrige.
- **Réduire un LV qui contient un FS** : extrêmement risqué. Toujours backup + démontage + fsck + resize2fs --shrink + lvreduce, dans cet ordre. Mieux : ne réduis pas, crée un nouveau LV plus petit et migre.
- **RAID 0 en prod sans backup** : 1 disque qui meurt = tout perdu. À utiliser uniquement pour des données régénérables (cache, swap temporaire).
- **Oublier `update-initramfs -u` après config mdadm** : au prochain reboot, le RAID peut ne pas s'assembler. `mdadm --detail --scan` dans `/etc/mdadm/mdadm.conf` est essentiel.
- **PV/VG sur un disque qui contenait déjà LVM** : tu peux avoir des warnings de superblocks fantômes. Utilise `wipefs -a /dev/sdX` avant.
- **`_netdev`** absent sur NFS : boot peut hang en attendant le montage NFS d'un serveur qui n'est pas encore joignable. Toujours `_netdev` pour les montages réseau.

---

## 📚 Ressources

- **Lecture FR** : it-connect.fr → "LVM Linux" et "mdadm RAID"
- **Doc RH** : https://access.redhat.com/documentation/en-us/red_hat_enterprise_linux/9/html/configuring_and_managing_logical_volumes/
- **mdadm cheatsheet** : https://wiki.archlinux.org/title/RAID

---

## ✅ Checklist finale

- [ ] LVM installé, 3 disques ajoutés à la VM
- [ ] PV créés, VG `vg_data` créé sur 2 disques
- [ ] 2 LV créés et formatés ext4
- [ ] Extension à chaud d'un LV testée (lvextend + resize2fs)
- [ ] Snapshot LVM créé, examiné, supprimé
- [ ] /etc/fstab persiste les montages LVM
- [ ] RAID 1 créé avec mdadm
- [ ] Panne simulée et reconstruction observée
- [ ] Combo RAID + LVM testé (bonus)
- [ ] 7 exercices de validation réussis
- [ ] Score auto-éval /10
