import { useCallback, useEffect, useRef, useState } from 'react';
import type { Address, Hash } from 'viem';
import type { Negotiation } from './abi';
import { EXPLORER_ADDRESS, EXPLORER_TX, microToUsd, usdToMicro } from './config';
import { decryptResult, encryptLimit, warmUpFhe, type PublicResult } from './fhe';
import type { Strings } from './i18n';
import {
  cancelNegotiation,
  commitBuyerMax,
  commitSellerMin,
  prepareBuyerEscrow,
  readNegotiation,
  resolveNegotiation,
  type EscrowPrepStepId,
} from './wallet';

export interface TxRecord {
  label: string;
  hash: Hash;
}

interface Props {
  id: bigint;
  account: Address | null;
  onConnect: () => void;
  txs: TxRecord[];
  addTx: (t: TxRecord) => void;
  t: Strings;
}

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const same = (a?: string | null, b?: string | null) =>
  Boolean(a && b && a.toLowerCase() === b.toLowerCase());

function useElapsed(running: boolean): number {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!running) return;
    setSecs(0);
    const t0 = Date.now();
    const iv = setInterval(() => setSecs(Math.floor((Date.now() - t0) / 1000)), 500);
    return () => clearInterval(iv);
  }, [running]);
  return secs;
}

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, [active]);
  return now;
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return '0s';
  const total = Math.floor(ms / 1000);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${sec}s`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

export default function NegotiationView({ id, account, onConnect, txs, addTx, t }: Props) {
  const [neg, setNeg] = useState<Negotiation | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicResult | null>(null);
  const [decrypting, setDecrypting] = useState(false);
  const [price, setPrice] = useState('');
  const [phase, setPhase] = useState<
    'idle' | 'prepping' | 'encrypting' | 'sending' | 'resolving' | 'cancelling'
  >('idle');
  type PrepState = Partial<
    Record<EscrowPrepStepId, { status: 'pending' | 'running' | 'done' | 'failed'; hash?: Hash }>
  >;
  const [prep, setPrep] = useState<PrepState>({});
  // Amount (micro-USD) escrow prep already completed for, so a retry after
  // a failed encrypt/commit does not mint+wrap a second time.
  const prepDoneFor = useRef<bigint | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [encryptMs, setEncryptMs] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const decryptTriedFor = useRef<string>('');
  const elapsed = useElapsed(phase === 'encrypting');
  const now = useNow(true);

  const refresh = useCallback(async () => {
    try {
      const n = await readNegotiation(id);
      setNeg(n);
      setLoadError(null);
    } catch (e) {
      setLoadError(
        `Could not read negotiation #${id} from BSC testnet. ` +
          `It may not exist yet, or the RPC is unreachable. (${(e as Error).message.slice(0, 120)})`,
      );
    }
  }, [id]);

  useEffect(() => {
    void refresh();
    const iv = setInterval(() => void refresh(), 10_000);
    return () => clearInterval(iv);
  }, [refresh]);

  // Warm the FHE runtime in the background so committing feels faster.
  useEffect(() => {
    if (neg && neg.status === 0) warmUpFhe();
  }, [neg]);

  // Auto-decrypt the public result once resolved.
  useEffect(() => {
    if (!neg || neg.status !== 1 || result || decrypting) return;
    const key = `${neg.dealHandle}:${neg.finalPriceHandle}`;
    if (decryptTriedFor.current === key) return;
    decryptTriedFor.current = key;
    setDecrypting(true);
    decryptResult(neg.dealHandle, neg.finalPriceHandle)
      .then(setResult)
      .catch((e) => setActionError(`Public decrypt failed: ${(e as Error).message.slice(0, 200)}`))
      .finally(() => setDecrypting(false));
  }, [neg, result, decrypting]);

  if (!neg) {
    return (
      <section className="panel">
        <h2>Negotiation #{id.toString()}</h2>
        {loadError ? (
          <div className="notice error">{loadError}</div>
        ) : (
          <p className="sub"><span className="spinner" />Reading from BSC testnet…</p>
        )}
      </section>
    );
  }

  const isSeller = same(account, neg.seller);
  const isBuyer = same(account, neg.buyer);
  const expiryMs = Number(neg.expiry) * 1000;
  const expired = expiryMs < now;
  const expiryText = new Date(expiryMs).toLocaleString();
  const statusName =
    neg.status === 0 ? t.statusOpen : neg.status === 1 ? t.statusResolvedPill : t.statusCancelledPill;
  const statusLine =
    neg.status === 1
      ? t.statusResolved
      : neg.status === 2
        ? t.statusCancelled
        : expired
          ? t.statusExpired
          : neg.sellerCommitted && neg.buyerCommitted
            ? t.statusReady
            : neg.sellerCommitted
              ? t.statusWaitingBuyer
              : t.statusWaitingSeller;
  const shareUrl = `${window.location.origin}${window.location.pathname}?id=${id}`;

  const myTurn =
    neg.status === 0 &&
    !expired &&
    ((isSeller && !neg.sellerCommitted) || (isBuyer && !neg.buyerCommitted));
  const bothCommitted = neg.sellerCommitted && neg.buyerCommitted;

  async function commit() {
    if (!account) return;
    setActionError(null);
    const micro = usdToMicro(price);
    if (micro <= 0n) {
      setActionError('Enter a price above $0.');
      return;
    }
    try {
      if (isBuyer && prepDoneFor.current !== micro) {
        // Escrow prep MUST finish before committing: commitBuyerMax pulls
        // the maximum via ERC-7984 confidentialTransferFrom, which silently
        // moves 0 (no revert) if the buyer has no cUSDCMock balance or has
        // not authorized Sepakat as operator — burning this one-shot
        // negotiation as a no-deal. Any prep failure stops here.
        setPhase('prepping');
        setPrep({
          mint: { status: 'pending' },
          approve: { status: 'pending' },
          wrap: { status: 'pending' },
          setOperator: { status: 'pending' },
        });
        const stepLabels: Record<EscrowPrepStepId, string> = {
          mint: 'Minted testnet mock dollars (USDCMock)',
          approve: 'Approved cUSDCMock wrapper',
          wrap: 'Wrapped into confidential cUSDCMock',
          setOperator: 'Authorized Sepakat as operator (1 hour)',
        };
        let current: EscrowPrepStepId = 'mint';
        try {
          await prepareBuyerEscrow(account, micro, (e) => {
            current = e.step;
            setPrep((prev) => ({ ...prev, [e.step]: { status: e.status, hash: e.hash } }));
            if (e.status === 'done' && e.hash) addTx({ label: stepLabels[e.step], hash: e.hash });
          });
        } catch (e) {
          setPrep((prev) => ({ ...prev, [current]: { status: 'failed' } }));
          throw new Error(
            `Escrow preparation failed at the "${current}" step, so your maximum was NOT committed ` +
              `and the negotiation is untouched. Fix the issue and try again. (${(e as Error).message.slice(0, 180)})`,
          );
        }
        prepDoneFor.current = micro;
      }
      setPhase('encrypting');
      const enc = await encryptLimit(micro, account);
      setEncryptMs(enc.latencyMs);
      setPhase('sending');
      const hash = isSeller
        ? await commitSellerMin(account, id, enc.handle, enc.inputProof)
        : await commitBuyerMax(account, id, enc.handle, enc.inputProof);
      addTx({ label: isSeller ? 'Seller committed secret minimum' : 'Buyer committed secret maximum', hash });
      setPrice('');
      await refresh();
    } catch (e) {
      setActionError((e as Error).message.slice(0, 300));
    } finally {
      setPhase('idle');
    }
  }

  async function resolve() {
    if (!account) return;
    setActionError(null);
    try {
      setPhase('resolving');
      const hash = await resolveNegotiation(account, id);
      addTx({ label: 'Resolved on encrypted numbers', hash });
      decryptTriedFor.current = '';
      await refresh();
    } catch (e) {
      setActionError((e as Error).message.slice(0, 300));
    } finally {
      setPhase('idle');
    }
  }

  async function cancel() {
    if (!account) return;
    setActionError(null);
    try {
      setPhase('cancelling');
      const hash = await cancelNegotiation(account, id);
      addTx({ label: 'Cancelled negotiation', hash });
      await refresh();
    } catch (e) {
      setActionError((e as Error).message.slice(0, 300));
    } finally {
      setPhase('idle');
    }
  }

  const partyCard = (role: 'Seller' | 'Buyer', addr: Address, committed: boolean, you: boolean) => (
    <div className={`party${you ? ' you' : ''}`}>
      <div className="role">
        {role === 'Seller' ? t.seller : t.buyer}
        {you ? t.thatsYou : ''}
      </div>
      <div className="addr">
        <a href={EXPLORER_ADDRESS(addr)} target="_blank" rel="noreferrer">{short(addr)}</a>
      </div>
      <div className={`state ${committed ? 'done' : 'waiting'}`}>
        {committed
          ? role === 'Seller'
            ? t.sellerCommitted
            : t.buyerCommitted
          : role === 'Seller'
            ? t.sellerWaiting
            : t.buyerWaiting}
      </div>
      {committed && (
        <div className="locked-note">{t.lockedNote}</div>
      )}
    </div>
  );

  return (
    <section className="panel">
      <div className="neg-head">
        <div>
          <h2 className="neg-title">{neg.title || `Negotiation #${id}`}</h2>
          <p className="sub" style={{ marginBottom: 0 }}>
            Negotiation #{id.toString()} ·{' '}
            {neg.status === 0
              ? expired
                ? `${t.expiredAgo} (${expiryText})`
                : `${t.expiresIn} ${formatCountdown(expiryMs - now)} (${expiryText})`
              : expiryText}
            {account && !isSeller && !isBuyer ? ` · ${t.negObserver}` : ''}
          </p>
          <p className="status-line">{statusLine}</p>
        </div>
        <span className={`status-pill ${neg.status === 0 ? 'open' : neg.status === 1 ? 'resolved' : 'cancelled'}`}>{statusName}</span>
      </div>

      <div className="parties">
        {partyCard('Seller', neg.seller, neg.sellerCommitted, isSeller)}
        {partyCard('Buyer', neg.buyer, neg.buyerCommitted, isBuyer)}
      </div>

      {neg.status === 0 && (
        <>
          <div className="share-row">
            <input type="text" readOnly value={shareUrl} aria-label="Shareable link" />
            <button
              className="btn secondary"
              onClick={() => {
                void navigator.clipboard.writeText(shareUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? t.copied : t.copyLink}
            </button>
          </div>

          {!account && (
            <div className="notice">
              You are viewing read-only. Connect the seller or buyer wallet to
              commit a secret limit.{' '}
              <button className="btn small" onClick={onConnect} style={{ marginLeft: 8 }}>
                {t.connectWallet}
              </button>
            </div>
          )}

          {myTurn && (
            <div className="mt">
              <label className="field">
                <span>
                  {isSeller ? t.yourMin : t.yourMax}
                </span>
                <div className="price-input">
                  <span className="prefix">$</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={isSeller ? 'e.g. 120' : 'e.g. 150'}
                    value={price}
                    onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ''))}
                    disabled={phase !== 'idle'}
                  />
                </div>
                <div className="hint">
                  {isSeller
                    ? 'The lowest you will accept. Encrypted in your browser before anything is sent — the other side never sees it, even after the deal.'
                    : 'The most you will pay. Encrypted in your browser before anything is sent — the other side never sees it, even after the deal.'}{' '}
                  One shot: once committed, it cannot be changed.
                </div>
              </label>
              {isBuyer && (
                <div className="prep-box">
                  <h4>Before you commit: escrow preparation</h4>
                  <p>
                    Your maximum is locked in escrow when you commit, so the
                    seller knows the money is real. On deal, the seller is paid
                    the final price and you are refunded the rest; on no-deal
                    you are refunded in full. This uses{' '}
                    <strong>testnet mock dollars</strong> (USDCMock /
                    cUSDCMock) with no real value. Four wallet confirmations
                    run first, in order — if any fails, nothing is committed:
                  </p>
                  <ol className="prep-steps">
                    {(
                      [
                        ['mint', `Mint ${price ? `$${price}` : 'your maximum'} of mock dollars (USDCMock) to your wallet`],
                        ['approve', 'Approve the confidential wrapper to pull them'],
                        ['wrap', 'Wrap them into confidential cUSDCMock (balance stays encrypted)'],
                        ['setOperator', 'Authorize Sepakat to pull the escrow at commit'],
                      ] as [EscrowPrepStepId, string][]
                    ).map(([step, label]) => {
                      const st = prep[step];
                      return (
                        <li key={step} className={st?.status ?? 'pending'}>
                          <span className="prep-mark">
                            {st?.status === 'done'
                              ? '✓'
                              : st?.status === 'failed'
                                ? '✗'
                                : st?.status === 'running'
                                  ? '…'
                                  : '○'}
                          </span>{' '}
                          {label}
                          {st?.status === 'running' && ' — confirm in wallet…'}
                          {st?.hash && (
                            <>
                              {' '}
                              <a href={EXPLORER_TX(st.hash)} target="_blank" rel="noreferrer" className="mono">
                                {short(st.hash)}
                              </a>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                  <p className="prep-warn">
                    ⚠ Step 4 warning: ERC-7984 has no amount allowance, so
                    operator access is <strong>all-or-nothing</strong> — while
                    authorized, Sepakat could in principle move any of your
                    cUSDCMock, not just this escrow. The authorization is{' '}
                    <strong>time-bounded to 1 hour</strong> and then expires on
                    its own; the contract code only ever pulls your committed
                    maximum, at commit time. This is testnet mock money, but
                    understand the trust assumption before confirming.
                  </p>
                </div>
              )}
              <button className="btn big" onClick={() => void commit()} disabled={phase !== 'idle' || !price}>
                {phase === 'prepping'
                  ? 'Preparing escrow — confirm each step…'
                  : phase === 'encrypting'
                    ? 'Encrypting…'
                    : phase === 'sending'
                      ? 'Confirm in wallet…'
                      : isSeller
                        ? t.commitMin
                        : t.commitMax}
              </button>
              {phase === 'encrypting' && (
                <div className="busy-box">
                  <span className="spinner" />
                  Encrypting your limit — this never leaves your browser in
                  plaintext. <span className="elapsed">{elapsed}s</span>
                  <div className="hint" style={{ color: 'inherit' }}>
                    First time can take a while (FHE key material downloads once,
                    then it is cached in this browser).
                  </div>
                </div>
              )}
              {encryptMs !== null && phase === 'idle' && (
                <div className="hint mt">Last encryption took {(encryptMs / 1000).toFixed(1)}s in this browser.</div>
              )}
            </div>
          )}

          {account && (isSeller || isBuyer) && !myTurn && !bothCommitted && !expired && (
            <div className="notice good">
              Your limit is in. Share the link above — once the other side commits,
              anyone can resolve and only the deal price is revealed.
            </div>
          )}

          {bothCommitted && !expired && (
            <div className="mt">
              <p>
                Both limits are committed as ciphertext. Resolving computes the
                deal <strong>on the encrypted numbers</strong> and reveals only
                deal / no-deal and the final price.
              </p>
              {account ? (
                <button className="btn big" onClick={() => void resolve()} disabled={phase !== 'idle'}>
                  {phase === 'resolving' ? t.resolving : t.resolveBtn}
                </button>
              ) : (
                <button className="btn big" onClick={onConnect}>{t.connectToResolve}</button>
              )}
            </div>
          )}

          {expired && (
            <div className="notice">
              This negotiation has expired unresolved, so it can no longer be
              committed to or resolved. Anyone can cancel it now — cancelling
              refunds the buyer’s escrow in full. Until someone cancels, the
              escrow stays locked.
            </div>
          )}

          {((isSeller && !neg.buyerCommitted && !expired) || expired) && (
            <div className="mt">
              {account ? (
                <button className="btn danger small" onClick={() => void cancel()} disabled={phase !== 'idle'}>
                  {phase === 'cancelling'
                    ? 'Cancelling…'
                    : expired
                      ? t.cancelExpiredBtn
                      : t.cancelBtn}
                </button>
              ) : (
                <button className="btn danger small" onClick={onConnect}>
                  Connect wallet to cancel &amp; refund escrow
                </button>
              )}
              <div className="hint">
                {expired
                  ? 'After expiry the contract lets anyone cancel; the buyer gets the full escrow back.'
                  : 'As seller you can cancel only before the buyer commits. After expiry, anyone can cancel.'}
              </div>
            </div>
          )}
        </>
      )}

      {neg.status === 2 && (
        <div className="notice error">{t.statusCancelled}</div>
      )}

      {neg.status === 1 && (
        <div className="result">
          {decrypting && (
            <p><span className="spinner" />{t.decrypting}</p>
          )}
          {result && (
            <>
              <div className={`verdict ${result.deal ? 'deal' : 'nodeal'}`}>
                {result.deal ? 'DEAL' : 'NO DEAL'}
              </div>
              {result.deal ? (
                <div className="price">
                  <small>$</small>
                  {microToUsd(result.finalPriceMicro)}
                </div>
              ) : (
                <p>{t.noDealText}</p>
              )}
              <p>{t.resultNote}</p>
            </>
          )}
          {!result && !decrypting && (
            <button
              className="btn"
              onClick={() => {
                decryptTriedFor.current = '';
                setNeg({ ...neg });
              }}
            >
              {t.revealResult}
            </button>
          )}
        </div>
      )}

      {actionError && <div className="notice error">{actionError}</div>}

      {txs.length > 0 && (
        <div className="tx-list">
          <h4>Your transactions (BSC testnet)</h4>
          <ul>
            {txs.map((t) => (
              <li key={t.hash}>
                {t.label} —{' '}
                <a href={EXPLORER_TX(t.hash)} target="_blank" rel="noreferrer" className="mono">
                  {short(t.hash)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
