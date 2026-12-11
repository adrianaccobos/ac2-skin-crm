"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./crm.module.css";

const links = [
  { href: "/crm", label: "Contacts" },
  { href: "/crm/segments", label: "Segments" },
  { href: "/crm/quality", label: "Data quality" },
  { href: "/catalogue", label: "Product catalogue" },
];

export function CrmNavigation() {
  const path = usePathname();
  const active = path.startsWith("/crm/contacts/") ? "/crm" : path;
  return (
    <nav className={styles.navigation} aria-label="CRM navigation">
      {links.map(({ href, label }) => (
        <Link key={href} href={href} className={href === active ? styles.activeNav : undefined}
          aria-current={href === active ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
