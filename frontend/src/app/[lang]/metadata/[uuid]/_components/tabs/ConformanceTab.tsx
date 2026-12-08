"use client";

import { Divider, Heading } from "@kv-designsystem/react";
import { useDictionary } from "@/components/I18nProvider";
import type { ConformanceItem } from "@/lib/schemas/product";
import { TabPanel } from "../shared/TabPanel";

import styles from "./ConformanceTab.module.css";

export const ConformanceTab = ({
  conformance,
}: {
  conformance: ConformanceItem;
}) => {
  const { productPage } = useDictionary();
  return (
    <TabPanel value="conformance">
      <div className={styles.conformanceTabContainer}>
        <Heading data-size="xs">{productPage.tabs.conformance}</Heading>
        {conformance.qualitySpecifications.map((item) => (
          <ConformanceLine
            key={`qualitySpecifications-${crypto.randomUUID()}`}
            standard={item.title}
            date={item.date}
            explanation={item.explanation}
            status={
              item.pass === null
                ? null
                : item.pass
                  ? productPage.conformance.pass
                  : productPage.conformance.fail
            }
          />
        ))}
        {conformance.dataQualityMeasures.map((item) => (
          <ConformanceLine
            key={`dataQualityMeasures-${crypto.randomUUID()}`}
            standard={item.measureDescription}
            result={item.value == null ? null : String(item.value)}
            explanation={item.nameOfMeasure}
          />
        ))}
      </div>
    </TabPanel>
  );
};

interface ConformanceLineProps {
  standard?: string | null;
  date?: string | null;
  result?: string | null;
  explanation?: string | null;
  status?: string | null;
}

const ConformanceLine = ({
  standard,
  date,
  explanation,
  status,
  result,
}: ConformanceLineProps) => {
  const { productPage } = useDictionary();
  return (
    <>
      <div>
        {standard != null && (
          <p>
            <strong>{productPage.conformance.standard}: </strong> {standard}
          </p>
        )}
        <p>
          <strong>{productPage.conformance.standard}: </strong> {standard}
        </p>
        {date != null && (
          <p>
            <strong>{productPage.conformance.date}: </strong> {date}
          </p>
        )}
        {result != null && (
          <p>
            <strong>{productPage.conformance.result} :</strong> {result}
          </p>
        )}
        {explanation != null && (
          <p>
            <strong>{productPage.conformance.explanation}: </strong>
            {explanation}
          </p>
        )}
        {status != null && (
          <p>
            <strong>{productPage.conformance.status}: </strong> {status}
          </p>
        )}
      </div>
      <Divider />
    </>
  );
};
