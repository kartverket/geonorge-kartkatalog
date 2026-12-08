"use client";

import { Heading } from "@kv-designsystem/react";
import { useDictionary } from "@/components/I18nProvider";
import { format } from "@/lib/i18n/dictionary";
import type { DownloadOrderResult } from "@/lib/schemas/download";
import {
  filterProducts,
  groupOrderedProducts,
} from "../_utils/downloadOrderGrouping";
import type { DownloadCard } from "../_utils/downloadUtils";
import styles from "./DownloadOrderSummary.module.css";
import { ProductGroup } from "./ProductGroup";

export function DownloadOrderSummary({
  orderResult,
  cards,
}: {
  orderResult: DownloadOrderResult;
  cards: DownloadCard[];
}) {
  const t = useDictionary().downloadPage.summary;
  const products = groupOrderedProducts(orderResult, cards, t);
  const readyProducts = filterProducts(
    products,
    (format) => format.isReady && format.downloadUrl !== null,
  );
  const failedProducts = filterProducts(products, (format) => format.isFailed);
  const processingProducts = filterProducts(
    products,
    (format) => !format.isReady && !format.isFailed,
  );

  return (
    <div className={styles.summary}>
      {readyProducts.length > 0 ? (
        <section>
          <Heading level={2} data-size="sm">
            {format(t.ready, { count: readyProducts.length })}
          </Heading>
          <div className={styles.productList}>
            {readyProducts.map((product) => (
              <ProductGroup key={product.uuid} product={product} />
            ))}
          </div>
        </section>
      ) : null}

      {failedProducts.length > 0 ? (
        <section>
          <Heading level={2} data-size="sm">
            {format(t.unavailable, { count: failedProducts.length })}
          </Heading>
          <div className={styles.productList}>
            {failedProducts.map((product) => (
              <ProductGroup key={product.uuid} product={product} />
            ))}
          </div>
        </section>
      ) : null}

      {processingProducts.length > 0 ? (
        <section>
          <Heading level={2} data-size="sm">
            {format(t.processing, { count: processingProducts.length })}
          </Heading>
          <div className={styles.productList}>
            {processingProducts.map((product) => (
              <ProductGroup key={product.uuid} product={product} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
