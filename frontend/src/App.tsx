import { useCallback, useEffect, useState } from 'react';
import { isAddress, type Address } from 'viem';
import { CONTRACT_ADDRESS, EXPLORER_ADDRESS, EXPLORER_TX, usdToMicro } from './config';
import History, { rememberNegotiation } from './History';
import { STRINGS, loadLang, saveLang, type Lang } from './i18n';
import NegotiationView, { type TxRecord } from './NegotiationView';
import Simulator from './Simulator';
import {
  connectWallet,
  createNegotiation,
  currentChainId,
  ensureChain97,
  hasInjectedWallet,
  readPairStatus,
} from './wallet';

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
// V2 proof negotiation #0 resolve (DEAL $118.81, bond + pair guard live).
const RESOLVE_TX =
  '0xac3a03444760f4df373c73aa661a9178d3b41ec2c87bb03dbbf76deb1c8da04f';

function idFromUrl(): bigint | null {
  const raw = new URLSearchParams(window.location.search).get('id');
  if (raw === null || !/^\d+$/.test(raw)) return null;
  return BigInt(raw);
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => loadLang());
  const t = STRINGS[lang];
  const [account, setAccount] = useState<Address | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [negId, setNegId] = useState<bigint | null>(() => idFromUrl());
  const [txs, setTxs] = useState<TxRecord[]>([]);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [historyKey, setHistoryKey] = useState('');

  // Create form
  const [buyer, setBuyer] = useState('');
  const [title, setTitle] = useState('');
  const [bond, setBond] = useState('10');
  const [expiryHours, setExpiryHours] = useState('24');
  const [pairWarn, setPairWarn] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: bigint; hash: string } | null>(null);

  // Open-by-id
  const [openId, setOpenId] = useState('');

  const addTx = useCallback((tx: TxRecord) => setTxs((prev) => [...prev, tx]), []);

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

  // Remember a negotiation opened via shared link.
  useEffect(() => {
    if (negId !== null) {
      rememberNegotiation(negId);
      setHistoryKey(negId.toString());
    }
  }, [negId]);

  // Anti-probing pair guard: warn before creating if this ordered pair
  // already has an open negotiation or is inside the 7-day cooldown.
  useEffect(() => {
    if (!account || !isAddress(buyer) || buyer.toLowerCase() === account.toLowerCase()) {
      setPairWarn(null);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      readPairStatus(account, buyer as Address)
        .then((s) => {
          if (!live) return;
          if (s.active) setPairWarn(t.pairBusy);
          else if (s.cooldownUntil > BigInt(Math.floor(Date.now() / 1000)))
            setPairWarn(
              t.pairCooldown.replace(
                '{date}',
                new Date(Number(s.cooldownUntil) * 1000).toLocaleString(),
              ),
            );
          else setPairWarn(null);
        })
        .catch(() => live && setPairWarn(null));
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [account, buyer, t]);

  // Tab title follows the chosen language.
  useEffect(() => {
    document.title = t.docTitle;
    document.documentElement.lang = lang;
  }, [t, lang]);

  function switchLang(next: Lang) {
    setLang(next);
    saveLang(next);
  }

  function openNegotiation(id: bigint) {
    rememberNegotiation(id);
    setHistoryKey(`${id}-${Date.now()}`);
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
    const bondMicro = usdToMicro(bond || '0');
    if (bondMicro <= 0n)
      return setCreateError('Set a seller bond above $0 — it is your skin in the game.');
    try {
      setCreating(true);
      const expiry = BigInt(Math.floor(Date.now() / 1000) + hours * 3600);
      const { id, hash } = await createNegotiation(
        account,
        buyer as Address,
        title.trim(),
        expiry,
        bondMicro,
      );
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
          <span className="lang-toggle" role="group" aria-label={t.langLabel}>
            <span className="lang-label">{t.langLabel}</span>
            <button
              className={lang === 'en' ? 'active' : ''}
              onClick={() => switchLang('en')}
            >
              EN
            </button>
            <button
              className={lang === 'id' ? 'active' : ''}
              onClick={() => switchLang('id')}
            >
              ID
            </button>
          </span>
          <span className="badge">BNB Chain Testnet</span>
          {wrongNetwork && (
            <button className="btn small" onClick={() => void ensureChain97().then(() => currentChainId().then(setChainId))}>
              {t.switchNetwork}
            </button>
          )}
          {account ? (
            <span className="badge ok" title={account}>{short(account)}</span>
          ) : (
            <button className="btn small" onClick={() => void connect()}>
              {t.connectWallet}
            </button>
          )}
        </div>
      </header>

      {!hasInjectedWallet() && <div className="notice">{t.noWallet}</div>}
      {walletError && <div className="notice error">{walletError}</div>}

      <section className="hero">
        <h1>
          {t.heroA}
          <em>{t.heroB}</em>.
        </h1>
        <p className="tagline">{t.tagline}</p>

        <div className="steps">
          <div className="step">
            <div className="n">01</div>
            <h3>{t.step1t}</h3>
            <p>{t.step1p}</p>
          </div>
          <div className="step">
            <div className="n">02</div>
            <h3>{t.step2t}</h3>
            <p>{t.step2p}</p>
          </div>
          <div className="step">
            <div className="n">03</div>
            <h3>{t.step3t}</h3>
            <p>{t.step3p}</p>
          </div>
        </div>
      </section>

      <Simulator t={t} />

      {negId !== null && (
        <NegotiationView
          lang={lang}
          id={negId}
          account={account}
          onConnect={() => void connect()}
          txs={txs}
          addTx={addTx}
          t={t}
        />
      )}

      <section className="panel">
        <h2>{t.startTitle}</h2>
        <p className="sub">{t.startSub}</p>
        <label className="field">
          <span>{t.startWhat}</span>
          <input
            type="text"
            placeholder={t.startWhatPh}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
          />
        </label>
        <div className="grid2">
          <label className="field">
            <span>{t.startBuyer}</span>
            <input
              type="text"
              className="mono"
              placeholder="0x…"
              value={buyer}
              onChange={(e) => setBuyer(e.target.value.trim())}
            />
          </label>
          <label className="field">
            <span>{t.startExpiry}</span>
            <select value={expiryHours} onChange={(e) => setExpiryHours(e.target.value)}>
              <option value="1">1 {t.hour}</option>
              <option value="6">6 {t.hours}</option>
              <option value="24">24 {t.hours}</option>
              <option value="72">3 {t.days}</option>
              <option value="168">7 {t.days}</option>
            </select>
          </label>
        </div>
        <label className="field">
          <span>{t.startBond}</span>
          <div className="price-input">
            <span className="prefix">$</span>
            <input
              type="text"
              inputMode="decimal"
              value={bond}
              onChange={(e) => setBond(e.target.value.replace(/[^0-9.]/g, ''))}
            />
          </div>
          <div className="hint">{t.startBondHint}</div>
        </label>
        {pairWarn && <div className="notice error">{pairWarn}</div>}
        <div className="row">
          {account ? (
            <button
              className="btn big"
              onClick={() => void create()}
              disabled={creating || pairWarn !== null}
            >
              {creating ? t.creating : t.create}
            </button>
          ) : (
            <button className="btn big" onClick={() => void connect()}>{t.connectToStart}</button>
          )}
        </div>
        {createError && <div className="notice error">{createError}</div>}
        {created && (
          <div className="notice good">
            Negotiation #{created.id.toString()}{' '}
            {t.createdNote.split('{link}')[0]}
            <a href={EXPLORER_TX(created.hash)} target="_blank" rel="noreferrer">{t.viewTx}</a>
            {t.createdNote.split('{link}')[1]}
          </div>
        )}
      </section>

      <section className="panel">
        <h2>{t.openTitle}</h2>
        <p className="sub">{t.openSub}</p>
        <div className="share-row" style={{ marginTop: 0 }}>
          <input
            type="text"
            inputMode="numeric"
            placeholder={t.openPh}
            value={openId}
            onChange={(e) => setOpenId(e.target.value.replace(/[^0-9]/g, ''))}
          />
          <button
            className="btn secondary"
            disabled={!openId}
            onClick={() => openNegotiation(BigInt(openId))}
          >
            {t.open}
          </button>
        </div>
      </section>

      <History t={t} refreshKey={historyKey} onOpen={openNegotiation} />

      <section className="panel fair">
        <h2>{t.fairTitle}</h2>
        <p className="sub" style={{ marginBottom: 14 }}>{t.fairBody}</p>
        <div className="row">
          <a className="btn secondary" href={EXPLORER_ADDRESS(CONTRACT_ADDRESS)} target="_blank" rel="noreferrer">
            {t.fairContract}
          </a>
          <a className="btn secondary" href={EXPLORER_TX(RESOLVE_TX)} target="_blank" rel="noreferrer">
            {t.fairResolve}
          </a>
          <button className="btn secondary" onClick={() => openNegotiation(0n)}>
            {t.fairProof}
          </button>
        </div>
      </section>

      <footer className="footer-notes">
        <h3>{t.whyTitle}</h3>
        <ul>
          <li><strong>{t.why1t}</strong> {t.why1p}</li>
          <li><strong>{t.why2t}</strong> {t.why2p}</li>
          <li><strong>{t.why3t}</strong> {t.why3p}</li>
          <li><strong>{t.why4t}</strong> {t.why4p}</li>
          <li><strong>{t.why5t}</strong> {t.why5p}</li>
          <li><strong>{t.why6t}</strong> {t.why6p}</li>
        </ul>
        <p>
          {t.footerBuilt}{' '}
          <a href={EXPLORER_ADDRESS(CONTRACT_ADDRESS)} target="_blank" rel="noreferrer" className="mono">
            {short(CONTRACT_ADDRESS)}
          </a>
          . {t.footerTestnet}
        </p>
      </footer>
    </div>
  );
}
