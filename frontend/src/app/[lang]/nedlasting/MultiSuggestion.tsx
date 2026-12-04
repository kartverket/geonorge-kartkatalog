"use client";

import { Suggestion } from "@kv-designsystem/react";
import { useRef } from "react";
import { useDictionary } from "@/components/I18nProvider";
import styles from "./MultiSuggestion.module.css";

export type ChipSelectOption = {
  label: string;
  value: string;
};

type ChipSelectProps = {
  allSelectedLabel?: string;
  disabled?: boolean;
  isOrdering?: boolean;
  noOptionsLabel?: string;
  onChangeAction: (values: string[]) => void;
  options: ChipSelectOption[];
  placeholder?: string;
  selectedValues: string[];
};

export function MultiSuggestion({
  allSelectedLabel,
  disabled = false,
  isOrdering = false,
  noOptionsLabel,
  onChangeAction,
  options,
  placeholder,
  selectedValues,
}: ChipSelectProps) {
  const t = useDictionary().downloadPage.suggestion;
  const inputRef = useRef<HTMLInputElement>(null);
  const optionByValue = new Map(
    options.map((option) => [option.value, option]),
  );
  const selected = selectedValues.flatMap((value) => {
    const option = optionByValue.get(value);
    return option ? [option] : [];
  });
  const emptyLabel =
    options.length === 0
      ? (noOptionsLabel ?? t.noOptions)
      : selected.length === options.length
        ? (allSelectedLabel ?? t.allSelected)
        : t.noMatches;

  // Designsystemet regner ikke ut "Ingen treff" på nytt når alternativene endrer
  // seg inni listen, så listen lages på nytt når alternativene endrer seg
  const optionsKey = options.map((option) => option.value).join("\n");

  return (
    <Suggestion
      className={styles.suggestion}
      multiple
      selected={selected}
      onSelectedChange={(nextSelected) => {
        requestAnimationFrame(() => {
          const input = inputRef.current;
          if (!input) return;

          input.value = "";
          input.dispatchEvent(new Event("input", { bubbles: true }));
        });

        if (!isOrdering) {
          onChangeAction(nextSelected.map((option) => option.value));
        }
      }}
    >
      <Suggestion.Input
        ref={inputRef}
        placeholder={placeholder ?? t.placeholder}
        disabled={options.length === 0 || isOrdering || disabled}
      />
      <Suggestion.Clear aria-label={t.clear} />
      <Suggestion.List key={optionsKey}>
        <Suggestion.Empty>{emptyLabel}</Suggestion.Empty>
        {options.map((option) => (
          <Suggestion.Option
            key={option.value}
            label={option.label}
            value={option.value}
          >
            {option.label}
          </Suggestion.Option>
        ))}
      </Suggestion.List>
    </Suggestion>
  );
}
