import { useState } from 'react';
import { checkAnswers, type FieldValues } from '../../utils/catalog/fields';
import type { FieldDef, FieldValue } from '../../types/catalog/catalog';

export interface FieldSet {
  key: string;
  fields: FieldDef[];
}

/** Answers to several forms of admin-defined fields at once (one per booked service), each with its own error. */
export function useFieldSets() {
  const [values, setValues] = useState<Record<string, FieldValues>>({});
  const [errors, setErrors] = useState<Record<string, string | null>>({});

  const change = (key: string, next: FieldValues) => {
    setValues((prev) => ({ ...prev, [key]: next }));
    setErrors((prev) => ({ ...prev, [key]: null }));
  };

  /** Checks every set like the server does: the answers by set, or null (with the errors shown) if one is wrong. */
  const check = (sets: FieldSet[]): Record<string, Record<string, FieldValue>> | null => {
    const answers: Record<string, Record<string, FieldValue>> = {};
    const found: Record<string, string | null> = {};
    for (const set of sets) {
      const result = checkAnswers(set.fields, values[set.key] ?? {});
      answers[set.key] = result.answers;
      found[set.key] = result.error;
    }
    setErrors(found);
    return Object.values(found).some(Boolean) ? null : answers;
  };

  return { values, errors, change, check };
}
