const MASSAR_PATTERN = /^[A-Za-z0-9]{5,16}$/;

export function normalizeMassarCode(value: string) {
  return value.trim().toUpperCase();
}

export function isValidMassarCode(value: string) {
  return MASSAR_PATTERN.test(normalizeMassarCode(value));
}
