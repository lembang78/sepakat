import { useEffect, useRef, useState } from 'react';
import type { Strings } from './i18n';

/**
 * Wallet-free simulator of the exact Sepakat contract logic:
 * deal iff buyerMax >= sellerMin; price = min + r * (max - min)
 * with r uniform in [25%, 75%] (contract: FHE.rand split band).
 * Nothing leaves the browser; the real flow encrypts on-chain.
 */

const MIN = 10;
const MAX = 500;
const clamp = (v: number) => Math.min(MAX, Math.max(MIN, Math.round(v) || MIN));

/**
 * Number box + slider for one secret limit.
 * While typing we keep the raw text and never clamp mid-keystroke
 * (clamping "1" to 10 made typing 120 end at 500). The slider syncs
 * whenever the typed value is a valid in-range number; clamping to
 * $10-$500 happens only on blur / Enter.
 */
function AmountField({
  value,
  onChange,
  sealed,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  sealed: boolean;
  label: string;
}) {
  const [raw, setRaw] = useState<string | null>(null);

  function commit() {
    if (raw === null) return;
    onChange(clamp(Number(raw)));
    setRaw(null);
  }

  return (
    <>
      <div className="sim-amount">
        {sealed ? (
          '🔒'
        ) : (
          <span className="sim-num">
            $
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={raw ?? String(value)}
              onChange={(e) => {
                const text = e.target.value.replace(/[^0-9]/g, '');
                setRaw(text);
                const n = Number(text);
                if (text !== '' && n >= MIN && n <= MAX) onChange(n);
              }}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              }}
              aria-label={label}
            />
          </span>
        )}
      </div>
      <input
        type="range"
        min={MIN}
        max={MAX}
        step={1}
        value={value}
        disabled={sealed}
        onChange={(e) => {
          setRaw(null);
          onChange(Number(e.target.value));
        }}
        aria-label={label}
      />
      <div className="sim-range-labels">
        <span>${MIN}</span>
        <span>${MAX}</span>
      </div>
    </>
  );
}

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
          <AmountField value={sellerMin} onChange={setSellerMin} sealed={sealed} label={t.simSeller} />
          <div className="hint">{sealed ? t.simSealedSeller : ''}</div>
        </div>

        <div className="sim-side">
          <label className="field">
            <span>{t.simBuyer}</span>
          </label>
          <AmountField value={buyerMax} onChange={setBuyerMax} sealed={sealed} label={t.simBuyer} />
          <div className="hint">{sealed ? t.simSealedBuyer : ''}</div>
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
            {result.deal ? t.dealVerdict : t.noDealVerdict}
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
