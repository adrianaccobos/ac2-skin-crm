import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./crm.module.css";

export const metadata: Metadata = {
  title: { default: "Contacts | AC² Skin CRM", template: "%s | AC² Skin CRM" },
  description: "Explore AC² Skin's fictional customer profiles and activity.",
};

export default function CrmLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Link href="/crm" className={styles.brand}>
          <span className={styles.mark} aria-hidden="true">ac²</span>
          <span>AC² Skin CRM</span>
        </Link>
        <nav className={styles.navigation} aria-label="CRM navigation">
          <Link className={styles.activeNav} href="/crm">Contacts</Link>
          <Link href="/catalogue">Product catalogue</Link>
        </nav>
        <p className={styles.demoNote}>Fictional data · Academic demo</p>
      </aside>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
