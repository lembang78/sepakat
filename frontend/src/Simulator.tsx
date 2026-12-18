import { useEffect, useRef, useState } from 'react';
import type { Strings } from './i18n';

/**
 * Wallet-free simulator of the exact Sepakat contract logic:
 * deal iff buyerMax >= sellerMin; price = min + r * (max - min)
 * with r uniform in [25%, 75%] (contract: FHE.rand split band).
 * Nothing leaves the browser; the real flow encrypts on-chain.
 */
export default function Simulator({ t }: { t: Strings }) {
  const [sellerMin, setSellerMin] = useState(100);
  const [buyerMax, setBuyerMax] = useState(160);
  const [phase, setPhase] = useState<'idle' | 'sealing' | 'done'>('idle');
  const [result, setResult] = useState<{ deal: boolean; price: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function seal() {
    setPhase('sealing');
    setResult(null);
    timer.current = setTimeout(() => {
      if (buyerMax >= sellerMin) {
        const r = 0.25 + Math.random() * 0.5;
        const price = sellerMin + r * (buyerMax - sellerMin);
        setResult({ deal: true, price });
      } else {
        setResult({ deal: false, price: 0 });
      }
      setPhase('done');
    }, 1100);
  }

  function reset() {
    setPhase('idle');
    setResult(null);
  }

  const sealed = phase !== 'idle';

  return (
    <section className="panel sim">
      <h2>{t.simTitle}</h2>
      <p className="sub">{t.simSub}</p>

      <div className="sim-grid">
        <div className="sim-side">
          <label className="field">
            <span>{t.simSeller}</span>
          </label>
          <div className="sim-amount">{sealed ? '🔒' : `$${sellerMin}`}</div>
          <input
            type="range"
            min={10}
            max={500}
            step={5}
            value={sellerMin}
            disabled={sealed}
            onChange={(e) => setSellerMin(Number(e.target.value))}
            aria-label={t.simSeller}
          />
          <div className="hint">{sealed ? t.simSealedSeller : '$10 – $500'}</div>
        </div>

        <div className="sim-side">
          <label className="field">
            <span>{t.simBuyer}</span>
          </label>
          <div className="sim-amount">{sealed ? '🔒' : `$${buyerMax}`}</div>
          <input
            type="range"
            min={10}
            max={500}
            step={5}
            value={buyerMax}
            disabled={sealed}
            onChange={(e) => setBuyerMax(Number(e.target.value))}
            aria-label={t.simBuyer}
          />
          <div className="hint">{sealed ? t.simSealedBuyer : '$10 – $500'}</div>
        </div>
      </div>

      {phase === 'idle' && (
        <button className="btn big" onClick={seal}>
          {t.simSeal}
        </button>
      )}
      {phase === 'sealing' && (
        <div className="busy-box">
          <span className="spinner" />
          {t.simSealing}
        </div>
      )}
      {phase === 'done' && result && (
        <div className="result sim-result">
          <div className={`verdict ${result.deal ? 'deal' : 'nodeal'}`}>
            {result.deal ? 'DEAL' : 'NO DEAL'}
          </div>
          {result.deal && (
            <div className="price">
              <small>$</small>
              {result.price.toFixed(2)}
            </div>
          )}
          <p>{result.deal ? t.simDealNote : t.simNoDealNote}</p>
          <button className="btn secondary mt" onClick={reset}>
            {t.simAgain}
          </button>
        </div>
      )}
    </section>
  );
}
