"use client";

import { Suggestion } from "@kv-designsystem/react";
import { useRef } from "react";
import { useDictionary } from "@/components/I18nProvider";
import styles from "./SingleSuggestion.module.css";

export type SuggestionOption = {
  label: string;
  value: string;
};

type SingleSuggestionProps = {
  disabled?: boolean;
  isOrdering?: boolean;
  noOptionsLabel?: string;
  onChangeAction: (value: string | null) => void;
  options: SuggestionOption[];
  placeholder?: string;
  selectedValue: string | null;
};

export function SingleSuggestion({
  disabled = false,
  isOrdering = false,
  noOptionsLabel,
  onChangeAction,
  options,
  placeholder,
  selectedValue,
}: SingleSuggestionProps) {
  const t = useDictionary().downloadPage.suggestion;
  const inputRef = useRef<HTMLInputElement>(null);
  const optionByValue = new Map(
    options.map((option) => [option.value, option]),
  );
  const selected = selectedValue ? optionByValue.get(selectedValue) : undefined;
  const emptyLabel =
    options.length === 0 ? (noOptionsLabel ?? t.noOptions) : t.noMatches;

  // Designsystemet regner ikke ut "Ingen treff" på nytt når alternativene endrer
  // seg inni listen, så listen lages på nytt når alternativene endrer seg
  const optionsKey = options.map((option) => option.value).join("\n");

  return (
    <Suggestion
      className={styles.suggestion}
      selected={selected}
      onSelectedChange={(nextSelected) => {
        requestAnimationFrame(() => {
          const input = inputRef.current;
          if (!input) return;

          input.value = "";
          input.dispatchEvent(new Event("input", { bubbles: true }));
        });

        if (!isOrdering) {
          onChangeAction(nextSelected ? nextSelected.value : null);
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
