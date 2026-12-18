import { z } from 'zod';
import type { EncryptedServerFile, FirebaseClientConfig } from '../types';

const MAX_CONFIG_BYTES = 100 * 1024;
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function assertSafeObject(value: unknown): void {
  if (Array.isArray(value)) {
    for (const item of value) assertSafeObject(item);
    return;
  }
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value as Record<string, unknown>)) {
      if (DANGEROUS_KEYS.has(key)) {
        throw new Error('Estrutura de arquivo rejeitada pelo protocolo de segurança.');
      }
      assertSafeObject((value as Record<string, unknown>)[key]);
    }
  }
}

export function safeJsonParse<T = unknown>(raw: string, maxBytes = 512 * 1024): T {
  const byteSize = new Blob([raw]).size;
  if (byteSize > maxBytes) {
    throw new Error(`Arquivo excede o limite operacional (${Math.round(maxBytes / 1024)} KB).`);
  }
  const parsed = JSON.parse(raw);
  assertSafeObject(parsed);
  return parsed as T;
}

export const firebaseConfigSchema = z.object({
  apiKey: z.string().min(10, 'Chave de acesso inválida'),
  authDomain: z.string().min(4, 'Domínio de autenticação inválido'),
  projectId: z.string().min(2, 'Identificador de servidor inválido'),
  storageBucket: z.string().min(4, 'Repositório de armazenamento inválido'),
  messagingSenderId: z.string().min(4, 'Remetente inválido'),
  appId: z.string().min(6, 'Identificador de terminal inválido'),
  measurementId: z.string().optional(),
  recaptchaSiteKey: z.string().optional(),
});

export const encryptedFileSchema = z.object({
  format: z.literal('agente-encrypted-v1'),
  salt: z.string().min(8),
  iv: z.string().min(8),
  ciphertext: z.string().min(16),
});

export function parseServerConfigText(
  rawText: string
):
  | { kind: 'plain'; config: FirebaseClientConfig }
  | { kind: 'encrypted'; envelope: EncryptedServerFile } {
  const parsed = safeJsonParse<unknown>(rawText, MAX_CONFIG_BYTES);

  const encCheck = encryptedFileSchema.safeParse(parsed);
  if (encCheck.success) {
    return { kind: 'encrypted', envelope: encCheck.data };
  }

  const plainCheck = firebaseConfigSchema.safeParse(parsed);
  if (plainCheck.success) {
    return { kind: 'plain', config: plainCheck.data };
  }

  const firstErr = plainCheck.error.issues[0];
  throw new Error(
    `Credencial de servidor inválida: ${firstErr?.message || 'formato não reconhecido'}`
  );
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
