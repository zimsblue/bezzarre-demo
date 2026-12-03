export const GOPAY_NUMBER_PATTERN = /^(\+62|62|0)8[0-9]{8,12}$/;

export function normalizeGoPayNumber(value: string) {
  return value.replace(/[\s-]/g, "");
}

export function isValidGoPayNumber(value: string) {
  return GOPAY_NUMBER_PATTERN.test(value);
}
