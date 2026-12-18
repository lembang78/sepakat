import type { Strings } from './i18n';

/**
 * Map raw wallet/RPC errors to friendly localized messages.
 * Raw detail goes to the console for debugging, never to the user.
 */
export function friendlyError(e: unknown, t: Strings): string {
  const err = e as { code?: number; message?: string; shortMessage?: string };
  const msg = `${err?.shortMessage ?? ''} ${err?.message ?? String(e)}`;
  console.warn('[sepakat]', e);
  if (
    err?.code === 4001 ||
    /user rejected|user denied|rejected the request|denied transaction/i.test(msg)
  )
    return t.errRejected;
  if (/insufficient funds|exceeds the balance|not enough.*gas/i.test(msg))
    return t.errInsufficient;
  if (/network|fetch|timeout|timed out|unreachable|ECONN|socket/i.test(msg))
    return t.errNetwork;
  return t.errGeneric;
}
