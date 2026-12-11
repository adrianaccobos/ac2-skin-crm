"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./crm.module.css";

export function CrmNavigation() {
  const path = usePathname();
  const segments = path.startsWith("/crm/segments");
  return (
    <nav className={styles.navigation} aria-label="CRM navigation">
      <Link href="/crm" className={!segments ? styles.activeNav : undefined} aria-current={!segments ? "page" : undefined}>Contacts</Link>
      <Link href="/crm/segments" className={segments ? styles.activeNav : undefined} aria-current={segments ? "page" : undefined}>Segments</Link>
      <Link href="/catalogue">Product catalogue</Link>
    </nav>
  );
}
