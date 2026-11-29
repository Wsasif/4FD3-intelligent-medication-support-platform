// Reusable checks for form input. Each function returns an error message,
// or an empty string when the value is fine. They live here (not in the page)
// so they can be unit tested and reused by other forms.

import type { KeyboardEvent } from 'react';

// Limits used by the Add Medication form. Agree on these with the backend team
// so both sides accept and reject the same values.
export const LIMITS = {
  textMin: 2,
  nameMax: 100,
  conditionMax: 100,
  notesMax: 500,
  quantityMax: 1000,
  tabletsPerIntakeMax: 20,
  maxTimesPerDay: 12,
  dosageAmountMax: 100000,
};

// Trims the text and collapses repeated spaces ("  Vitamin   D " becomes "Vitamin D").
export function cleanText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

// Checks a free-text field: required, sensible length, and must contain a letter
// (so "123" or "!!!" is rejected, while "Vitamin D3" is fine).
export function textError(value: string, label: string, max: number): string {
  const text = cleanText(value);
  if (!text) return `${label} is required.`;
  if (text.length < LIMITS.textMin) return `${label} is too short.`;
  if (text.length > max) return `${label} must be ${max} characters or fewer.`;
  if (!/\p{L}/u.test(text)) return `${label} must include letters.`;
  return '';
}

// Checks a dosage like "10 mg", "2.5 mL" or "10 mg/5 mL":
// it must start with a positive number and include a unit.
export function dosageError(value: string): string {
  const text = cleanText(value);
  if (!text) return 'Dosage is required (e.g. 10 mg).';
  if (text.startsWith('-')) return "Dosage can't be negative.";

  const match = text.match(/^(\d+(?:\.\d+)?)\s*([A-Za-z\u00B5%][A-Za-z\u00B50-9%/. ]{0,19})?$/);
  if (!match) return 'Enter a number followed by a unit, e.g. 10 mg or 2.5 mL.';

  const amount = Number(match[1]);
  if (amount <= 0) return 'Dosage must be greater than 0.';
  if (amount > LIMITS.dosageAmountMax) return 'This dosage looks too large. Please check the number.';
  if (!match[2]) return 'Add a unit after the number, e.g. 10 mg.';
  return '';
}

// Checks a whole-number field: required, no negatives, decimals or letters, and within a range.
export function wholeNumberError(value: string, label: string, min: number, max: number): string {
  const text = value.trim();
  if (text === '') return `${label} is required.`;
  if (text.startsWith('-')) return `${label} can't be negative.`;
  if (!/^\d+$/.test(text)) return `${label} must be a whole number.`;
  const n = Number(text);
  if (n < min) return `${label} must be at least ${min}.`;
  if (n > max) return `${label} can't be more than ${max}.`;
  return '';
}

// Stops the keys that number inputs normally allow but we don't want
// (minus, plus, decimal point, "e" for exponents) for whole-number fields.
export function blockNonDigitKeys(e: KeyboardEvent<HTMLInputElement>) {
  if (['-', '+', 'e', 'E', '.', ','].includes(e.key)) e.preventDefault();
}

// Gentle warnings shown on the review step. They never block saving.
export function supplyWarnings(info: { remaining: number; threshold: number; dosesPerDay: number }): string[] {
  const warnings: string[] = [];
  if (info.remaining === 0) {
    warnings.push('You entered 0 tablets remaining, so you will need a refill before your first dose.');
  } else if (info.remaining < info.threshold) {
    warnings.push(
      `You have ${info.remaining} tablets, which is below your alert threshold of ${info.threshold}. A low-quantity alert will appear right away.`
    );
  }
  if (info.remaining > 0 && info.dosesPerDay > 0 && info.remaining < info.dosesPerDay) {
    warnings.push("The quantity remaining is less than one day's worth of doses.");
  }
  return warnings;
}