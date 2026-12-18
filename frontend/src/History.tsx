import { useEffect, useState } from 'react';
import type { Strings } from './i18n';
import { readNegotiation } from './wallet';

const KEY = 'sepakat-history';

export function loadHistory(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list)
      ? list.filter((x): x is string => typeof x === 'string' && /^\d+$/.test(x))
      : [];
  } catch {
    return [];
  }
}

export function rememberNegotiation(id: bigint) {
  try {
    const list = loadHistory();
    const s = id.toString();
    if (!list.includes(s)) {
      localStorage.setItem(KEY, JSON.stringify([s, ...list].slice(0, 20)));
    }
  } catch {
    /* private mode — history just won't persist */
  }
}

interface Row {
  id: string;
  title: string;
  status: string;
  pill: string;
}

export default function History({
  t,
  refreshKey,
  onOpen,
}: {
  t: Strings;
  refreshKey: string;
  onOpen: (id: bigint) => void;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    const ids = loadHistory();
    if (ids.length === 0) {
      setRows([]);
      return;
    }
    let alive = true;
    void Promise.all(
      ids.map(async (id): Promise<Row> => {
        try {
          const n = await readNegotiation(BigInt(id));
          const expired = Number(n.expiry) * 1000 < Date.now();
          const status =
            n.status === 1
              ? t.statusResolvedPill
              : n.status === 2
                ? t.statusCancelledPill
                : expired
                  ? t.expiredAgo
                  : n.sellerCommitted && n.buyerCommitted
                    ? t.statusReady
                    : n.sellerCommitted
                      ? t.statusWaitingBuyer
                      : t.statusWaitingSeller;
          const pill =
            n.status === 1 ? 'resolved' : n.status === 2 ? 'cancelled' : 'open';
          return { id, title: n.title || `#${id}`, status, pill };
        } catch {
          return { id, title: `#${id}`, status: '—', pill: 'open' };
        }
      }),
    ).then((r) => {
      if (alive) setRows(r);
    });
    return () => {
      alive = false;
    };
  }, [refreshKey, t]);

  return (
    <section className="panel">
      <h2>{t.historyTitle}</h2>
      <p className="sub">{t.historySub}</p>
      {rows !== null && rows.length === 0 && (
        <>
          <p className="sub" style={{ marginBottom: 14 }}>{t.historyEmpty}</p>
          <button className="btn secondary" onClick={() => onOpen(0n)}>
            {t.historyOpenProof}
          </button>
        </>
      )}
      {rows !== null && rows.length > 0 && (
        <ul className="history-list">
          {rows.map((r) => (
            <li key={r.id}>
              <button className="history-row" onClick={() => onOpen(BigInt(r.id))}>
                <span className="history-main">
                  <strong>{r.title}</strong>
                  <span className="hint">#{r.id} · {r.status}</span>
                </span>
                <span className={`status-pill ${r.pill}`}>
                  {r.pill === 'resolved'
                    ? t.statusResolvedPill
                    : r.pill === 'cancelled'
                      ? t.statusCancelledPill
                      : t.statusOpen}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
