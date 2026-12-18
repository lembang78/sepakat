# Sepakat — Negotiate without revealing your limit

**Deal price computed on encrypted numbers.**

Sepakat is a confidential 1v1 negotiation protocol on BNB Smart Chain
testnet, built with the Zama Protocol (FHE). The seller seals a secret
minimum price. The buyer seals a secret maximum budget and escrows it in a
confidential token. The contract — which cannot read either number —
decides whether a deal exists and at what price. Only two things are ever
revealed: **deal or no deal, and the final price.** Both limits stay
encrypted forever: the counterparty never learns them, the public never
learns them, and there is no key anyone can be forced to hand over.

Built for the BNB Chain Privacy Hackathon, Zama track (Confidential
Onchain Finance).

## The problem

Every negotiation leaks. Haggle in the open and the other side learns your
walk-away point, then uses it against you in this deal and the next one.
On-chain it is worse: offers, budgets and settlement amounts are public by
default, forever. Freelancers, creators, domain/NFT sellers and anyone
selling something unique faces the same trap — name your real limit and
lose margin; bluff and lose the deal.

Sepakat removes the bluffing game. Both sides commit their true limit as
ciphertext. If the limits overlap, there is a deal. If they don't, both
walk away having revealed nothing.

## How it works

1. **Seller creates a negotiation** for a named buyer, with a title, an
   expiry, and a public **bond** amount — then commits first: encrypted
   minimum price plus the bond escrowed in cUSDCMock (ERC-7984
   confidential token). The buyer never locks funds against a seller who
   has posted nothing, and a publicly decryptable `bondPosted` flag lets
   the buyer verify the bond actually moved before committing.
2. **Buyer commits an encrypted maximum budget.** The same transaction
   pulls that amount into escrow, so the money is locked before the
   outcome is known.
3. **Anyone resolves.** The contract compares the two ciphertexts
   (`buyerMax >= sellerMin`) and computes the final price homomorphically.
   Deal: seller is paid the final price from escrow and gets the bond
   back, buyer is refunded the difference. No deal: buyer is refunded in
   full and the bond returns to the seller — honest no-deal is never
   punished. Settlement amounts move as encrypted token transfers.
4. **Only the result is public.** `deal` and `finalPrice` are made
   publicly decryptable; anyone can verify them through the Zama relayer.
   The limits are never granted decrypt rights to anyone — not the
   counterparty, not the public, not us.

### Why the price is a randomized split, not the midpoint

If the final price were the exact midpoint, each side could compute the
other's limit from it (`buyerMax = 2 × midpoint − sellerMin`). So Sepakat
draws an **encrypted random split point in the 25–75% band** between the
two limits (`FHE.randEuint64`). The revealed price proves a deal existed
inside both limits, but neither side can back-compute the other's number.
Negotiations are also **one-shot**: each side commits exactly once and
resolve runs once, so nobody can binary-search the other's limit through
repeated deal/no-deal answers. On top of that, an **anti-probing pair
guard** allows only one open negotiation per ordered seller–buyer pair,
then enforces a **7-day cooldown** after it closes — probing a limit
across rounds becomes slow and publicly visible. (Honest limit: fresh
sybil wallets are fresh pairs; the guard raises the cost and visibility
of probing, it does not make it impossible. Identity/reputation binding
is the long-term answer.)

### Seller bond — skin in the game, one verifiable forfeit

The seller's bond returns on every honest outcome: deal, no-deal,
expiry, or cancelling before the buyer commits. It is forfeited to the
buyer in exactly one contract-verifiable case: **the seller cancels
after the buyer has locked escrow** — backing out once the counterparty
is committed. What the bond deliberately does not claim is delivery:
on-chain cannot judge whether an off-chain good arrived, and a
buyer-dispute slash would let a buyer take delivery *and* the bond.
Asset-side delivery escrow is What's Next, not a fake feature.

### Escrow that cannot fake a deal

ERC-7984 transfers do not revert on insufficient balance — they transfer
what is actually there. Sepakat therefore treats the **actually-escrowed
amount as the buyer's effective maximum**. A buyer who claims $160 but
escrows $0 gets no deal; the seller can never be owed more than the escrow
holds. This is covered by a dedicated test
(`under-funded escrow cannot fake a deal`).

## Live on BSC testnet (chain 97)

- **Sepakat contract (V2):** `0x0a967a6edaadaab12e612290b2b2d9c0f9b20c16`
  — escrow + seller bond + anti-probing pair guard, 25/25 tests.
- **Settlement token:** cUSDCMock `0xbD875FBC6048461f703691793049Da082CeF9e78`
- **Proof negotiation #0 (V2):** seller sealed $100 and posted a $10
  bond, buyer sealed $160 and escrowed it, resolve settled in one
  transaction, public decrypt: **deal = true, final price = $118.808593**
  — inside the 25–75% band [$115, $145], and not the midpoint ($130).
  A second concurrent negotiation for the same pair reverted live
  (pair guard), and `bondPosted` decrypted true before the buyer
  committed. Full transaction list in [DEPLOYMENTS.md](DEPLOYMENTS.md).
- **V1 (historical):** `0xbce31944fa0b262fbc70eb7deba21b6dfe48b8d6`,
  proof negotiation DEAL $137.734375 — kept as the first live proof;
  V2 replaced it in the app only after being proven better.

## Run it

Contracts (Foundry, solc 0.8.27, `@fhevm/solidity` pinned **0.14.9** —
the `latest` tag predates BSC config):

```bash
export PATH="$HOME/.foundry/bin:$PATH"
forge test        # 25/25 cleartext FHEVM tests
```

Frontend (Vite + React + TS, `@fhevm/sdk` 0.14.10):

```bash
cd frontend
npm install
npm run dev       # http://localhost:5173 — connect a BSC-testnet wallet
```

Open `?id=0` to see the resolved proof negotiation decrypt in your
browser. Encryption happens locally; your limit never leaves the browser
in plaintext. Note: hosting must send COOP `same-origin` + COEP
`require-corp` headers for multi-thread WASM encryption (the Vite config
already sets them for dev/preview).

Live app: https://sepakat-three.vercel.app/ (open `?id=0` for the
resolved proof negotiation). Code: https://github.com/lembang78/sepakat

## Confidentiality design

| Value | Seller | Buyer | Public |
|---|---|---|---|
| Seller minimum | — | never | never |
| Buyer maximum / escrowed | never | — | never |
| Seller bond amount / posted? | public | public | public |
| Deal result | after resolve | after resolve | after resolve |
| Final price | after resolve | after resolve | after resolve |

Limits are stored only as ciphertext handles with contract-only ACL
(`allowThis`); they are not even exposed as handles in `getNegotiation`.
Details, ACL table and escrow flow: [CONTRACT-NOTES.md](CONTRACT-NOTES.md).

## Honest limitations

- **Encryption is slow today.** Measured in a real browser on a modest VM:
  ~35 s cold, ~25 s warm (cached key material) to encrypt one limit +
  input proof; ~15 s public decrypt. The UI shows an honest timer and
  warms up in the background. This is the main UX cost of FHE right now.
- **Operator authorization:** ERC-7984 has no amount allowance, so both
  sides authorize Sepakat as operator for a short window (1 hour in the
  UI) to pull the bond / escrow at commit. The contract code only ever
  pulls the committed amounts, but the trust assumption is real and we
  say so in the UI.
- **Pair guard vs sybils:** the 7-day pair cooldown cannot stop fresh
  wallets. It makes probing slow, costly (new bond each round), and
  visible — not impossible.
- **Price reveals a band, not a point.** Any revealed price inside the
  interval constrains where the other limit could be; the randomized
  split keeps the exact value unrecoverable.
- **Testnet only.** Zama on BSC mainnet is planned for Q1 2027; Sepakat
  would need a fresh audit before handling real funds.
- Escrow is pooled in one contract balance with per-negotiation encrypted
  accounting; settlement/refund math guarantees no negotiation can draw
  more than it escrowed.

## What's Next

- **Mainnet readiness:** redeploy on BSC mainnet when Zama Protocol lands
  there (Q1 2027), with a real confidential stablecoin instead of the mock.
- **Faster sealing:** relayer/SDK improvements and key caching to cut
  encrypt latency toward a few seconds; pre-warming on page load.
- **More negotiation shapes:** multi-buyer sealed offers to one seller
  (still no limit leakage), salary-offer mode, and expiry reminders so
  escrow never sits locked.
- **Selective disclosure receipts:** let either side prove "a deal closed
  above $X" to a third party (auditor, marketplace reputation) without
  revealing the price or limits.
- **Audit + operator hardening:** external audit, and moving escrow to a
  per-negotiation vault to remove the pooled-balance assumption.
- **Delivery escrow:** release payment against on-chain asset delivery
  (NFT/token) or a buyer-confirm + timeout window with an arbitrator —
  the seller bond covers backing out, not off-chain delivery.
- **Identity/reputation binding:** make the pair guard sybil-resistant
  by binding negotiation history to a durable identity, not just a
  wallet address.
- **Contract source verification:** verify the Sepakat source on BscScan
  so anyone can read the exact deployed code from the explorer.
