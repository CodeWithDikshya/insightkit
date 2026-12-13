const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const ALL = LOWER + UPPER + DIGITS;

/**
 * Generates a random password that meets the API's rules (10+ chars, upper, lower, digit).
 * Look-alike characters (0/O, 1/l/I) are left out so it can be read aloud or retyped.
 */
export function generatePassword(length = 14): string {
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  const pick = (set: string, n: number) => set[n % set.length]!;
  const chars = [pick(LOWER, bytes[0]!), pick(UPPER, bytes[1]!), pick(DIGITS, bytes[2]!)];
  for (let i = 3; i < length; i++) chars.push(pick(ALL, bytes[i]!));
  // Shuffle so the required classes are not always in the first three positions.
  const order = new Uint32Array(length);
  crypto.getRandomValues(order);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = order[i]! % (i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join('');
}
