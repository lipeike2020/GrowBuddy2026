import { pbkdf2Async } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha2';

// Existing profiles use the UTF-8 text of the hex salt, not decoded bytes.
export function portableDigest(pin: string, salt: string) {
  return pbkdf2Async(sha256, pin, salt, { c: 100_000, dkLen: 32, asyncTick: 8 });
}
