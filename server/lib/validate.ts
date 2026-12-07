/**
 * Input validation helpers — no external library, Node.js only.
 */

/** Basic email format check */
export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/** Password must be at least 6 characters */
export function validatePassword(pwd: string): { ok: boolean; error?: string } {
  if (typeof pwd !== 'string' || pwd.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' };
  }
  return { ok: true };
}

/**
 * Check that all required fields are present and non-empty strings.
 * Returns an error message if any field is missing, or null if all good.
 */
export function validateRequired(
  obj: Record<string, unknown>,
  fields: string[]
): string | null {
  for (const f of fields) {
    const val = obj[f];
    if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) {
      return `Field "${f}" is required.`;
    }
  }
  return null;
}

/** Clamp a string to a min/max length. Returns error string or null. */
export function validateLength(
  value: string,
  fieldName: string,
  min: number,
  max: number
): string | null {
  const v = (value ?? '').trim();
  if (v.length < min) return `${fieldName} must be at least ${min} characters.`;
  if (v.length > max) return `${fieldName} must be at most ${max} characters.`;
  return null;
}

/** Ensure a numeric value is a positive number */
export function validatePositiveNumber(
  value: unknown,
  fieldName: string
): string | null {
  const n = Number(value);
  if (isNaN(n) || n <= 0) return `${fieldName} must be a positive number.`;
  return null;
}

/** Ensure a numeric value is a non-negative number */
export function validateNonNegativeNumber(
  value: unknown,
  fieldName: string
): string | null {
  const n = Number(value);
  if (isNaN(n) || n < 0) return `${fieldName} must be 0 or greater.`;
  return null;
}
