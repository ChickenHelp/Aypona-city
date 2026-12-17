// lessons/manifest.js
// Manifest des 28 leçons de Juin 2026 - Réseau + Linux server

const LESSONS_MANIFEST = {
  weeks: [
    {
      id: "s1",
      name: "Semaine 1",
      title: "OSI, Subnetting, Switching, VLAN",
      dates: "1-7 juin",
      lessons: [
        { id: "j01-osi", title: "Modèle OSI & TCP/IP", duration: "2h", icon: "📚", track: "réseau" },
        { id: "j02-ipv4-cidr", title: "IPv4 & CIDR", duration: "2h", icon: "🔢", track: "réseau" },
        { id: "j03-vlsm-ipv6", title: "VLSM & IPv6", duration: "2h", icon: "🧮", track: "réseau" },
        { id: "j04-switching-l2", title: "Switching L2 + EVE-NG", duration: "3h", icon: "🔀", track: "réseau" },
        { id: "j05-vlan-trunk", title: "VLAN & Trunk 802.1Q", duration: "2h", icon: "🏷️", track: "réseau" },
        { id: "j06-stp", title: "STP & RSTP", duration: "4h", icon: "🌳", track: "réseau" },
        { id: "j07-intervlan", title: "Inter-VLAN routing", duration: "4h", icon: "🔁", track: "réseau" }
      ]
    },
    {
      id: "s2",
      name: "Semaine 2",
      title: "Routage, DNS, DHCP, Linux base",
      dates: "8-14 juin",
      lessons: [
        { id: "j08-routage-statique", title: "Routage statique & AD", duration: "2h", icon: "🛣️", track: "réseau" },
        { id: "j09-ospf", title: "OSPF — areas, LSA, convergence", duration: "2h", icon: "🌐", track: "réseau" },
        { id: "j10-linux-base", title: "Linux base — Debian, systemd, users", duration: "2h", icon: "🐧", track: "linux" },
        { id: "j11-nat-pat", title: "NAT, PAT, port forwarding", duration: "2h", icon: "🔄", track: "réseau" },
        { id: "j12-dns-bind", title: "DNS & BIND9", duration: "2h", icon: "🌍", track: "réseau" },
        { id: "j13-dns-avance", title: "DNS avancé — reverse, AXFR, dig", duration: "4h", icon: "🔍", track: "réseau" },
        { id: "j14-dhcp", title: "DHCP complet & relay", duration: "4h", icon: "📡", track: "réseau" }
      ]
    },
    {
      id: "s3",
      name: "Semaine 3",
      title: "Firewall, VPN, Linux suite",
      dates: "15-21 juin",
      lessons: [
        { id: "j15-pfsense-intro", title: "pfSense — WAN/LAN/DMZ", duration: "2h", icon: "🛡️", track: "réseau" },
        { id: "j16-pfsense-avance", title: "pfSense avancé — NAT 1:1, aliases", duration: "2h", icon: "⚙️", track: "réseau" },
        { id: "j17-linux-ssh", title: "Linux — SSH hardening, fail2ban", duration: "2h", icon: "🔐", track: "linux" },
        { id: "j18-nftables", title: "nftables sur Debian", duration: "2h", icon: "🧱", track: "linux" },
        { id: "j19-ipsec", title: "IPsec site-to-site", duration: "2h", icon: "🔒", track: "réseau" },
        { id: "j20-wireguard", title: "WireGuard — site-to-site + road-warrior", duration: "4h", icon: "⚡", track: "réseau" },
        { id: "j21-openvpn-pki", title: "OpenVPN & PKI easy-rsa", duration: "4h", icon: "🗝️", track: "réseau" }
      ]
    },
    {
      id: "s4",
      name: "Semaine 4",
      title: "Linux services + Projet final multi-sites",
      dates: "22-28 juin",
      lessons: [
        { id: "j22-linux-lvm", title: "Linux — LVM, RAID, fstab", duration: "2h", icon: "💾", track: "linux" },
        { id: "j23-linux-cron", title: "Linux — cron, logrotate, bash", duration: "2h", icon: "⏰", track: "linux" },
        { id: "j24-projet-design", title: "Projet — design & plan d'adressage", duration: "2h", icon: "📐", track: "projet" },
        { id: "j25-projet-siteA", title: "Projet — Site A complet", duration: "2h", icon: "🏢", track: "projet" },
        { id: "j26-projet-siteB", title: "Projet — Site B + tunnel WireGuard", duration: "2h", icon: "🌉", track: "projet" },
        { id: "j27-projet-services", title: "Projet — OSPF + DNS maître/esclave + DMZ", duration: "4h", icon: "🎯", track: "projet" },
        { id: "j28-projet-doc", title: "Projet — Doc complète + pitch vidéo", duration: "4h", icon: "🎬", track: "projet" }
      ]
    }
  ]
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = LESSONS_MANIFEST;
}
