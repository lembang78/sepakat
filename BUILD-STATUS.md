# Sepakat — Build Status (phase 1, 19 Dec 2026)

Roby approved full build 19 Dec 2026, then approved publish + hosting.
Deadline: HackQuest submit 16 Jan 2027 06:59 WIB, Zama track. Internal
target: judge-ready before 4 Jan 2027. Repo is PUBLIC:
https://github.com/lembang78/sepakat (secret scan clean, `.env` absent
from pushed tree, verified via GitHub API 19 Dec). Hosting is NOT live
yet — no Vercel/Netlify/Cloudflare account is connected on the VM;
deploy configs are in the repo (`frontend/vercel.json`,
`frontend/netlify.toml`, `frontend/public/_headers`, all COOP/COEP +
SPA fallback). Roby's one step: import the repo on Vercel with root
directory `frontend`. Nothing registered or posted yet.

## Done, with evidence

### 1. Production contract — DONE
- `src/Sepakat.sol`: create / commitSellerMin / commitBuyerMax (escrow
  pull) / resolve (randomized 25–75% split, settle in same tx) / cancel
  (seller pre-buyer-commit; anyone after expiry, full refund) /
  getNegotiation / negotiationCount. Events + NatSpec. One-shot enforced.
- ACL: limits + escrowed are contract-only, never exposed as handles;
  only deal + finalPrice become publicly decryptable at resolve.
- Escrow LIVE in cUSDCMock (ERC-7984): actually-escrowed amount is the
  buyer's effective maximum, so under-funded escrow cannot fake a deal.
- Tests: **14/14 pass** (`forge test`, cleartext FHEVM + mock ERC-7984):
  deal in band + exact settlement, no-deal refund, equal limits,
  under-funded escrow, expiry, double-resolve/commit reverts, non-party
  reverts, escrow-disabled mode, etc.

### 2. Live deploy + end-to-end negotiation — DONE
- Contract `0xbce31944fa0b262fbc70eb7deba21b6dfe48b8d6` (BSC testnet),
  deploy tx `0xdca1fcd8…a4e34`.
- Negotiation #0 with two fresh wallets: seller sealed $100, buyer sealed
  $160 + escrowed, resolve settled escrow. Public decrypt:
  **deal = true, final price $137.734375** (band [$115, $145] ✓, not the
  $130 midpoint ✓). All tx hashes in DEPLOYMENTS.md.
- Deployer balance left: ~0.0156 tBNB (enough for more testnet runs).

### 3. Frontend — DONE (local only, not hosted)
- Vite + React + TS, injected wallet, chain-97 switch, create/share
  `?id=N`, role detection, seller/buyer commit flows, buyer escrow prep
  (mint → approve → wrap → setOperator 1h, per-step status + warnings),
  resolve, cancel paths, big DEAL/NO DEAL result, explorer links.
- Browser FHE encryption measured (headless Chromium, this VM):
  **35.3 s cold, 24.8 s warm** (IndexedDB-cached keys), public decrypt
  ~15 s. Honest elapsed timer + background warm-up in UI.
- `npm run build` passes; vite preview smoke: `/` and `/?id=0` 200,
  COOP/COEP present; screenshot `frontend/smoke-id0.png` shows
  **DEAL $137.734375** rendered after auto-decrypt (~19 s).
- Design: editorial fintech, off-white/ink/deep-green, no AI gradients.

### 4. README — DONE
Judge-facing root README: problem, how it works, randomized-split +
one-shot rationale, live addresses, run instructions, confidentiality
table, honest limitations, What's Next.

## Not done — needs Roby (approval / his accounts)

1. ~~Publish public GitHub repo~~ DONE 19 Dec:
   https://github.com/lembang78/sepakat
2. **Host the frontend** (submission requires app website). Configs
   ready in repo; Roby imports on Vercel, root directory `frontend`
   (build `npm run build`, output `dist` auto-detected). COOP/COEP
   headers come from `frontend/vercel.json`.
3. **HackQuest registration** + track selection (Zama). Solo/fee/KYC
   terms still not stated on the HackQuest page — unverified.
4. **X post** introducing Sepakat from @rusmana62 (required link).
5. **Video pitch** (≤3 min): script around the 60-second flow; seller
   commit can be pre-sealed before the live segment given encrypt
   latency; show explorer ciphertext + DEAL screen.
6. Optional: attend Zama workshop 22 Dec 2026 17:00 WIB.

## Risks / honest gaps

- Encrypt latency (25–35 s) is the biggest demo risk; mitigations in UI,
  but judges on slow machines will feel it. Pre-seal one side in video.
- Frontend write path (MetaMask create/commit/resolve) not yet exercised
  in a real browser wallet; call shapes are proven live by script +
  eth_call simulation, read/decrypt path proven by screenshot. Needs one
  manual run-through with Roby's MetaMask on testnet before submit.
- Buyer escrow prep always mints+wraps the full maximum (confidential
  balance not readable without permit flow); harmless with mock money.
- Post-settlement confidential balance amounts not user-decrypted live;
  exact settlement proven in tests on the same code path.
- Operator authorization is all-or-nothing for its 1-hour window
  (ERC-7984 design); warned in UI, documented in README.
- Field: 479+ participants at 19 Dec and growing; at least 2 competitor
  Zama entries (confidential payroll) already live. Sepakat's negotiation
  angle was unoccupied at last check — re-check before submit.
- Collision: Bittensor build window 4–11 Jan; Sepakat should be
  submission-ready (repo + hosting + video) before then.
