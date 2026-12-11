import type { Metadata } from "next";
import Image from "next/image";
import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@supabase/supabase-js";
import styles from "./catalogue.module.css";

export const metadata: Metadata = {
  title: "Product catalogue | AC² Skin",
  description: "Explore the AC² Skin product catalogue.",
};

const euro = new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR",
});

async function ProductList() {
  await connection();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !key.startsWith("sb_publishable_")) {
    return <p className={styles.notice}>The catalogue connection needs to be configured.</p>;
  }

  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: products, error } = await supabase
    .from("product")
    .select("sku, name, size_ml, category, price_eur")
    .order("sku");

  if (error) {
    console.error("Could not load the product catalogue:", error.code, error.message);
    return <p className={styles.notice}>The catalogue is temporarily unavailable. Please try again.</p>;
  }

  if (products.length === 0) {
    return <p className={styles.notice}>There are no products in the catalogue yet.</p>;
  }

  return (
    <>
      <p className={styles.count}>{products.length} {products.length === 1 ? "product" : "products"}</p>
      <ul className={styles.grid} aria-label="Products">
        {products.map((product) => (
          <li className={styles.card} key={product.sku}>
            <p className={styles.category}>{product.category} · {product.size_ml} ml</p>
            <h2>{product.name}</h2>
            <div className={styles.cardFooter}>
              <span>{product.sku}</span>
              <strong>{euro.format(product.price_eur)}</strong>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function CataloguePage() {
  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <header className={styles.header}>
          <span className={styles.wordmark} aria-label="AC squared Skin">ac²</span>
          <span>AC² Skin CRM</span>
        </header>
        <section className={styles.hero} aria-labelledby="catalogue-title">
          <div className={styles.intro}>
            <p>Skin prep</p>
            <h1 id="catalogue-title">Product catalogue</h1>
            <span>Your skin, before everything.</span>
          </div>
          <Image
            src="/ac2-skin-range.webp"
            alt="The eight AC² Skin products in blush and warm nude packaging"
            width={1536}
            height={1024}
            sizes="(max-width: 720px) 100vw, (max-width: 1240px) 60vw, 710px"
            preload
            className={styles.photo}
          />
        </section>
        <Suspense fallback={<p className={styles.notice} role="status">Loading products…</p>}>
          <ProductList />
        </Suspense>
      </div>
    </main>
  );
}
