import crypto from 'node:crypto';

function getQuoteSigningSecret(): string {
  const secret =
    process.env.QUOTE_APPROVAL_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    'prado-quote-approval-fallback-secret';
  return secret;
}

/**
 * Generates an HMAC-SHA256 signature for a specific Quote (estimate) ID
 * so customers can approve or decline a Quote directly from email without logging in.
 */
export function signQuoteApprovalToken(estimateId: string): string {
  return crypto
    .createHmac('sha256', getQuoteSigningSecret())
    .update(`prado-quote-response:v1:${estimateId.trim()}`)
    .digest('base64url');
}

export function verifyQuoteApprovalToken(estimateId: string, token: string): boolean {
  if (!estimateId || !token) return false;
  const expected = signQuoteApprovalToken(estimateId);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(token.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function buildQuoteResponseUrl({
  estimateId,
  action,
  locale = 'en',
}: {
  estimateId: string;
  action?: 'approve' | 'decline';
  locale?: string;
}): string {
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://pradojob.com').replace(/\/+$/, '');
  const safeLocale = locale.toLowerCase().startsWith('es') ? 'es' : 'en';
  const token = signQuoteApprovalToken(estimateId);
  const params = new URLSearchParams({
    id: estimateId,
    token,
  });
  if (action) {
    params.set('action', action);
  }
  return `${baseUrl}/${safeLocale}/quote-response?${params.toString()}`;
}
