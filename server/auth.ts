import crypto from 'node:crypto';

function getRuntimeSecret(): string | null {
  return process.env.ADMIN_SESSION_SECRET?.trim() || null;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export interface AdminTokenPayload {
  sub: string;
  email: string;
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function verifyPlainEnvPassword(input: string, envPass: string): boolean {
  const inputBuf = crypto.createHash('sha256').update(input).digest();
  const envBuf = crypto.createHash('sha256').update(envPass).digest();
  return crypto.timingSafeEqual(inputBuf, envBuf);
}

export function createSessionToken(email: string): string {
  const runtimeSecret = getRuntimeSecret();
  if (!runtimeSecret) {
    throw new Error('ADMIN_SESSION_SECRET must be configured before issuing admin sessions.');
  }

  const payload: AdminTokenPayload = {
    sub: 'admin',
    email,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', runtimeSecret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): AdminTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const runtimeSecret = getRuntimeSecret();
  if (!runtimeSecret) return null;

  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', runtimeSecret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminTokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
