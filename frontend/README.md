# Sepakat — frontend

Confidential 1v1 negotiation on BNB Chain testnet (chain 97) with Zama
Protocol FHE. The seller encrypts a minimum price, the buyer encrypts a
maximum budget; the contract computes deal / no-deal and a randomized
final price (25–75% split of the overlap) on the encrypted numbers.
Only the result is ever revealed.

**Tagline:** Negotiate without revealing your limit. Deal price computed
on encrypted numbers.

Testnet only. No mainnet, no real funds, no private keys in this code —
wallet access is the injected provider (`window.ethereum`) via viem.

## Run

```bash
npm install
npm run dev       # http://localhost:5173 (COOP/COEP headers included)
npm run build     # tsc + vite build -> dist/
npm run preview   # serve dist/ on http://localhost:4173
```

You need an injected wallet (e.g. MetaMask) with a little tBNB on BSC
testnet to create/commit/resolve. Viewing a negotiation (`?id=N`) works
read-only with no wallet.

## Configuration — deployed contract

`src/config.ts` holds the live addresses (BSC testnet, chain 97):

- Sepakat V2: `0x0a967a6edaadaab12e612290b2b2d9c0f9b20c16`
  (V1 historical: `0xbce31944fa0b262fbc70eb7deba21b6dfe48b8d6`)
- cUSDCMock (ERC-7984 settlement token, 6 decimals):
  `0xbD875FBC6048461f703691793049Da082CeF9e78`
- USDCMock (underlying, public mint, 6 decimals):
  `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`

Negotiation #0 is already resolved on-chain: DEAL at $118.808593
(seller min $100 + $10 bond, buyer max $160) — open `?id=0` to see it
auto-decrypt.
See `../DEPLOYMENTS.md` for tx hashes. `src/abi.ts` is verified against
the compiled artifact `../abi/Sepakat.json`:

```
createNegotiation(address buyer, string title, uint64 expiry, uint64 sellerBond) returns (uint256)
pairStatus(address seller, address buyer) returns (bool active, uint64 cooldownUntil)
commitSellerMin(uint256 id, externalEuint64 encMin, bytes inputProof)
commitBuyerMax(uint256 id, externalEuint64 encMax, bytes inputProof)
resolve(uint256 id)
cancel(uint256 id)
getNegotiation(uint256 id) returns (seller, buyer, title, expiry, status,
  sellerCommitted, buyerCommitted, dealHandle, finalPriceHandle,
  sellerBond, bondPostedHandle)
negotiationCount() returns (uint256)
token() returns (address)        // cUSDCMock
MAX_PRICE() returns (uint64)     // limit clamp, 1e15 micro-USD
```

Events: `NegotiationCreated(id, seller, buyer indexed, title, expiry)`,
`SellerCommitted(id)`, `BuyerCommitted(id)`, `Resolved(id)`,
`Cancelled(id)`, `BondSlashed(id, seller, buyer indexed, bond)`,
`PairCooldownStarted(seller, buyer indexed, cooldownUntil)`.

Prices are `euint64` micro-USD (6 decimals); the UI speaks USD.
The new negotiation id comes from simulating `createNegotiation`.

## Escrow preparation (critical, both sides)

The seller commits first (minimum + bond); the buyer may commit only
after the publicly decryptable `bondPosted` flag verifies true — the UI
decrypts it and blocks the buyer commit otherwise. Both commits pull
funds via ERC-7984 `confidentialTransferFrom` (buyer maximum / seller
bond), so both flows run the same explained prep first.

`commitBuyerMax` pulls the buyer's encrypted maximum into escrow via
ERC-7984 `confidentialTransferFrom`. That transfer **does not revert**
on failure: with no cUSDCMock balance, or without operator
authorization, it silently moves 0 — and the one-shot negotiation is
burned as a no-deal. So the buyer commit flow first runs a clearly
explained sequential prep (per-step status + explorer links, each step
waits for its receipt; any failure stops before committing):

1. `mint(buyer, amount)` on USDCMock — testnet mock dollars, no value.
2. `approve(cUSDCMock, amount)` on USDCMock.
3. `wrap(buyer, amount)` on cUSDCMock — 1:1 into confidential balance.
4. `setOperator(Sepakat, now + 1h)` on cUSDCMock. ERC-7984 has no
   amount allowance, so operator access is **all-or-nothing**; the UI
   warns about this in plain English and uses a 1-hour window that
   expires on its own.

Only then does it encrypt the maximum and call `commitBuyerMax`.
On resolve: deal pays the seller the final price and refunds the buyer
the remainder; no-deal refunds the full escrow. Cancel also refunds in
full — the seller may cancel before the buyer commits (bond returned),
or after (bond forfeited to the buyer, UI warns explicitly), and
**anyone** may cancel after expiry (the UI surfaces this; until someone
does, an expired negotiation's funds stay locked).

RPCs (public, in `src/config.ts`): BSC testnet
`https://bsc-testnet-rpc.publicnode.com`, plus Sepolia
`https://ethereum-sepolia-rpc.publicnode.com` for one reason only —
chain 97 has no KMSGeneration contract, so `@fhevm/sdk` must verify the
FHE public key / CRS against Sepolia (`options.keyVerification`,
read-only; no Sepolia transaction is ever sent).

## Hosting requirements (important)

Multi-threaded TFHE WASM needs `SharedArrayBuffer`, which browsers only
allow on cross-origin-isolated pages. Any host **must** send:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

`vite.config.ts` already sets these for `dev` and `preview`. Without
them the SDK silently degrades to single-thread encryption (much
slower) — it still works, but the demo suffers. Note COEP
`require-corp` also means any cross-origin subresource (fonts, images)
needs CORP/CORS headers; this app loads none.

Bundle: app shell ~238 kB (74 kB gzip) + viem ~321 kB (103 kB gzip),
loaded up front; the `@fhevm/sdk` chunk is ~5.7 MB (3.5 MB gzip,
embedded base64 TFHE/TKMS WASM) and is **lazy-loaded** only when a user
commits or a result decrypts. Serve with gzip/brotli and long cache
headers on `/assets/*`.

## Encryption latency — measured

Measured 19 Dec 2026 in headless Chromium on the build VM
(4 reported cores, ~1.5 shared CPU — a real laptop should be faster),
cross-origin isolated, encrypting one `uint64` bound to contract+user
including relayer input proof:

| Run | Time |
|---|---|
| Cold (FHE key + CRS download, WASM init) | **35.3 s** |
| Warm (key material from IndexedDB cache, after reload) | **24.8 s** |
| Public decrypt of deal+price (spike contract, cold TKMS) | **15.0 s** |

For comparison, the Node spike measured ~70 s for two encryptions and
180 s cold single-thread. The frontend mitigations: lazy SDK load,
background warm-up when a negotiation is open, IndexedDB persistence of
the FHE public key + CRS (24 h TTL, auto-dropped and re-fetched if
encryption fails with a stale key), multi-thread WASM when COOP/COEP
are present, and honest UI copy with a live elapsed timer
("Encrypting your limit — this never leaves your browser in plaintext").
Every encrypt/decrypt also logs its latency to the console
(`[sepakat] encrypt uint64 in … ms`) and the commit card shows the last
measured time.

Even warm, ~25 s on this VM is the demo's main UX cost. Budget for it
in the 60-second flow: warm up on page open (already done), and let the
seller commit before the live segment if needed.

## How the privacy works (UI copy source)

- Limits are encrypted in each party's browser (`@fhevm/sdk` 0.14.10,
  official Zama package, `bscTestnet` preset,
  relayer `https://relayer.testnet.zama.org`), bound to contract + user.
- The contract compares ciphertexts and computes the price without
  decrypting either limit; no decrypt rights exist on the limit handles.
- Randomized 25–75% split (not midpoint) so neither side can
  back-compute the other's limit from the revealed price.
- One-shot: one commit per side, one resolve — no probing rounds.
- Only `deal` + `finalPrice` handles are publicly decryptable; the UI
  decrypts them via the relayer after resolve.

## Known limitations

- Escrow prep always mints+wraps the full entered maximum (it does not
  check/reuse an existing cUSDCMock balance first — the confidential
  balance is encrypted, so the UI cannot read it without a user-decrypt
  permit flow). Leftover mock balance simply stays in the buyer's wallet.
  A retry after a failed encrypt/commit for the same amount skips prep.
- Operator authorization is all-or-nothing for its 1-hour window (see
  above); that trust assumption is inherent to ERC-7984.
- Expiry is enforced by the contract; the UI hides commit/resolve after
  expiry and surfaces cancel-after-expiry (anyone, refunds escrow).
- Encrypt latency (above) and the 5.7 MB lazy SDK chunk are inherent to
  browser FHE today.
- Public RPCs are rate-limited; swap in `src/config.ts` if needed.

## Files

```
src/config.ts           deployed addresses (Sepakat/cUSDCMock/USDCMock), RPCs, USD<->micro
src/abi.ts              Sepakat + token ABIs (verified vs artifact), Negotiation type
src/fhe.ts              @fhevm/sdk layer: runtime config, IndexedDB key
                        cache, encryptLimit (timed), decryptResult
src/wallet.ts           injected wallet, chain-97 switch/add, reads/writes, buyer escrow prep
src/App.tsx             hero, 3 steps, create form, open-by-id
src/NegotiationView.tsx role detection, commit/resolve/cancel, result
src/styles.css          editorial design system (off-white, ink, deep green)
```
