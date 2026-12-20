import { randomUUID } from 'expo-crypto';

/** Client-generated UUID used as expense id and idempotency key (D-005, C2). */
export function newId(): string {
  return randomUUID();
}
