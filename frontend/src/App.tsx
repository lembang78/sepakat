import { useCallback, useEffect, useState } from 'react';
import { isAddress, type Address } from 'viem';
import { CONTRACT_ADDRESS, EXPLORER_ADDRESS, EXPLORER_TX } from './config';
import NegotiationView, { type TxRecord } from './NegotiationView';
import {
  connectWallet,
  createNegotiation,
  currentChainId,
  ensureChain97,
  hasInjectedWallet,
} from './wallet';

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

function idFromUrl(): bigint | null {
  const raw = new URLSearchParams(window.location.search).get('id');
  if (raw === null || !/^\d+$/.test(raw)) return null;
  return BigInt(raw);
}

export default function App() {
  const [account, setAccount] = useState<Address | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [negId, setNegId] = useState<bigint | null>(() => idFromUrl());
  const [txs, setTxs] = useState<TxRecord[]>([]);
  const [walletError, setWalletError] = useState<string | null>(null);

  // Create form
  const [buyer, setBuyer] = useState('');
  const [title, setTitle] = useState('');
  const [expiryHours, setExpiryHours] = useState('24');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: bigint; hash: string } | null>(null);

  // Open-by-id
  const [openId, setOpenId] = useState('');

  const addTx = useCallback((t: TxRecord) => setTxs((prev) => [...prev, t]), []);

  const connect = useCallback(async () => {
    setWalletError(null);
    try {
      const addr = await connectWallet();
      setAccount(addr);
      setChainId(await currentChainId());
    } catch (e) {
      setWalletError((e as Error).message.slice(0, 250));
    }
  }, []);

  // Track wallet account / network changes.
  useEffect(() => {
    if (!window.ethereum) return;
    const onAccounts = (accs: unknown) => {
      const list = accs as Address[];
      setAccount(list[0] ?? null);
    };
    const onChain = (hex: unknown) => setChainId(parseInt(hex as string, 16));
    window.ethereum.on?.('accountsChanged', onAccounts);
    window.ethereum.on?.('chainChanged', onChain);
    void currentChainId().then(setChainId);
    return () => {
      window.ethereum?.removeListener?.('accountsChanged', onAccounts);
      window.ethereum?.removeListener?.('chainChanged', onChain);
    };
  }, []);

  function openNegotiation(id: bigint) {
    setNegId(id);
    const url = new URL(window.location.href);
    url.searchParams.set('id', id.toString());
    window.history.pushState(null, '', url);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function create() {
    setCreateError(null);
    if (!account) return setCreateError('Connect your wallet first — you are the seller.');
    if (!isAddress(buyer)) return setCreateError('That buyer address does not look valid.');
    if (buyer.toLowerCase() === account.toLowerCase())
      return setCreateError('Buyer must be a different wallet than yours. Negotiation needs two sides.');
    if (!title.trim()) return setCreateError('Give the negotiation a title, e.g. “Used MacBook Pro 14”.');
    const hours = Number(expiryHours);
    if (!hours || hours <= 0) return setCreateError('Expiry must be at least 1 hour.');
    try {
      setCreating(true);
      const expiry = BigInt(Math.floor(Date.now() / 1000) + hours * 3600);
      const { id, hash } = await createNegotiation(account, buyer as Address, title.trim(), expiry);
      addTx({ label: 'Created negotiation', hash });
      setCreated({ id, hash });
      openNegotiation(id);
    } catch (e) {
      setCreateError((e as Error).message.slice(0, 300));
    } finally {
      setCreating(false);
    }
  }

  const wrongNetwork = account !== null && chainId !== null && chainId !== 97;

  return (
    <div className="wrap">
      <header className="topbar">
        <div className="wordmark">
          SEPAKAT<span>.</span>
        </div>
        <div className="topbar-right">
          <span className="badge">BSC Testnet · Chain 97</span>
          {wrongNetwork && (
            <button className="btn small" onClick={() => void ensureChain97().then(() => currentChainId().then(setChainId))}>
              Switch to BSC testnet
            </button>
          )}
          {account ? (
            <span className="badge ok" title={account}>{short(account)}</span>
          ) : (
            <button className="btn small" onClick={() => void connect()}>
              Connect wallet
            </button>
          )}
        </div>
      </header>

      {!hasInjectedWallet() && (
        <div className="notice">
          No injected wallet detected. You can still open any negotiation link
          read-only; to commit a limit you will need MetaMask (or similar) on
          BSC testnet with a little tBNB for gas.
        </div>
      )}
      {walletError && <div className="notice error">{walletError}</div>}

      <section className="hero">
        <h1>
          Negotiate without revealing <em>your limit</em>.
        </h1>
        <p className="tagline">
          Deal price computed on encrypted numbers. The seller’s minimum and the
          buyer’s maximum are encrypted in their own browsers, compared by the
          contract under fully homomorphic encryption — and never revealed to
          anyone. Only the answer comes out: deal, and at what price.
        </p>

        <div className="steps">
          <div className="step">
            <div className="n">01</div>
            <h3>Seller seals a minimum</h3>
            <p>The lowest acceptable price is encrypted in the seller’s browser and committed on-chain as ciphertext.</p>
          </div>
          <div className="step">
            <div className="n">02</div>
            <h3>Buyer seals a maximum</h3>
            <p>The buyer’s budget gets the same treatment, and that amount is escrowed in confidential testnet dollars. Neither side — nor anyone watching the chain — can read either number.</p>
          </div>
          <div className="step">
            <div className="n">03</div>
            <h3>Only the deal is revealed</h3>
            <p>The contract compares the ciphertexts and picks a randomized price inside the overlap. Limits stay encrypted forever.</p>
          </div>
        </div>
      </section>

      {negId !== null && (
        <NegotiationView id={negId} account={account} onConnect={() => void connect()} txs={txs} addTx={addTx} />
      )}

      <section className="panel">
        <h2>Start a negotiation</h2>
        <p className="sub">
          You are the seller. Name the buyer’s wallet, share the link, and each
          of you commits one secret number. One shot — no haggling rounds, so
          nobody can binary-search the other’s limit.
        </p>
        <label className="field">
          <span>What is being negotiated?</span>
          <input
            type="text"
            placeholder="e.g. Used MacBook Pro 14, 2023"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
          />
        </label>
        <div className="grid2">
          <label className="field">
            <span>Buyer wallet address</span>
            <input
              type="text"
              className="mono"
              placeholder="0x…"
              value={buyer}
              onChange={(e) => setBuyer(e.target.value.trim())}
            />
          </label>
          <label className="field">
            <span>Expires in</span>
            <select value={expiryHours} onChange={(e) => setExpiryHours(e.target.value)}>
              <option value="1">1 hour</option>
              <option value="6">6 hours</option>
              <option value="24">24 hours</option>
              <option value="72">3 days</option>
              <option value="168">7 days</option>
            </select>
          </label>
        </div>
        <div className="row">
          {account ? (
            <button className="btn big" onClick={() => void create()} disabled={creating}>
              {creating ? 'Creating…' : 'Create negotiation'}
            </button>
          ) : (
            <button className="btn big" onClick={() => void connect()}>Connect wallet to start</button>
          )}
        </div>
        {createError && <div className="notice error">{createError}</div>}
        {created && (
          <div className="notice good">
            Negotiation #{created.id.toString()} created —{' '}
            <a href={EXPLORER_TX(created.hash)} target="_blank" rel="noreferrer">view transaction</a>.
            Now commit your secret minimum above, then send the link to the buyer.
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Open a negotiation</h2>
        <p className="sub">Have an ID from the other side? Open it — viewing needs no wallet.</p>
        <div className="share-row" style={{ marginTop: 0 }}>
          <input
            type="text"
            inputMode="numeric"
            placeholder="Negotiation ID, e.g. 0"
            value={openId}
            onChange={(e) => setOpenId(e.target.value.replace(/[^0-9]/g, ''))}
          />
          <button
            className="btn secondary"
            disabled={!openId}
            onClick={() => openNegotiation(BigInt(openId))}
          >
            Open
          </button>
        </div>
      </section>

      <footer className="footer-notes">
        <h3>Why the limits really stay secret</h3>
        <ul>
          <li>
            <strong>Encrypted before sending.</strong> Your limit is encrypted
            in your browser with Zama’s FHE public key, bound to this contract
            and your wallet. The plaintext never leaves your device.
          </li>
          <li>
            <strong>Computed while encrypted.</strong> The contract compares
            ciphertexts (buyer max ≥ seller min?) and computes the price
            without ever decrypting either limit. No decrypt rights are granted
            on the limit handles — to anyone, ever.
          </li>
          <li>
            <strong>Randomized split, not midpoint.</strong> The price lands at
            a secret random point between 25% and 75% of the overlap, so
            neither side can back-compute the other’s limit from the result.
          </li>
          <li>
            <strong>One shot.</strong> Each side commits once and the
            negotiation resolves once — repeated rounds would let a party
            probe the other’s limit, so Sepakat does not allow them.
          </li>
        </ul>
        <p>
          Built on BNB Chain testnet (chain 97) with Zama Protocol FHE.
          {' '}Contract:{' '}
          <a href={EXPLORER_ADDRESS(CONTRACT_ADDRESS)} target="_blank" rel="noreferrer" className="mono">
            {short(CONTRACT_ADDRESS)}
          </a>
          .{' '}
          Testnet only — escrow uses mock dollars (cUSDCMock) with no real
          value; no real funds ever move.
        </p>
      </footer>
    </div>
  );
}
