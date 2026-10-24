// What each kind of form field accepts, applied as the user types. Number fields also use
// inputMode="numeric" so phones show the number pad; NUMBER_FIELD has the shared attributes.

// Digits only (no "e", "-", "." that <input type="number"> lets through), cut to `max` characters.
export function onlyDigits(value: string, max = 20): string {
  return value.replace(/\D/g, "").slice(0, max);
}

// A whole-baht amount: digits only, no leading zeros.
export function amountInput(value: string, max = 6): string {
  return onlyDigits(value, max).replace(/^0+(?=\d)/, "");
}

// A person's name: anything but digits (Thai or Latin letters, spaces, dots, dashes).
export function nameInput(value: string, max = 100): string {
  return value.replace(/[0-9๐-๙]/g, "").slice(0, max);
}

// A parcel tracking number: capital letters and digits, e.g. "TH1234567890A".
export function trackingInput(value: string, max = 30): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, max);
}

// SWIFT/BIC code: 8 or 11 capital letters and digits.
export function swiftInput(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11);
}

// Spread on every number-only <input>: a text field with the number pad (avoids the quirks of type="number").
export const NUMBER_FIELD = { type: "text", inputMode: "numeric", pattern: "[0-9]*", autoComplete: "off" } as const;
