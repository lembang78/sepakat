# Sepakat — Contract Notes (frontend integration)

Confidential 1v1 negotiation on BSC testnet (chain 97), Zama FHE.
Seller encrypts a minimum price, buyer encrypts a maximum budget and escrows
it in cUSDCMock (ERC-7984). Resolve reveals only deal/no-deal + final price.
Final price is a randomized split point in the 25–75% band between the
limits (encrypted randomness), **not** the midpoint — neither side can
back-compute the other's limit from the revealed price.

- Contract V2: `0x0a967a6edaadaab12e612290b2b2d9c0f9b20c16` (see DEPLOYMENTS.md;
  V1 `0xbce31944fa0b262fbc70eb7deba21b6dfe48b8d6` historical)
- ABI: `abi/Sepakat.json`
- Settlement token cUSDCMock: `0xbD875FBC6048461f703691793049Da082CeF9e78` (6 decimals)
- Prices: `euint64` micro-USD (6 decimals). $100 = `100_000000`.
- Stack pins: `@fhevm/solidity` **0.14.9** (latest lacks BSC config),
  `@fhevm/sdk` 0.14.10 `bscTestnet` preset, solc 0.8.27.

## Interface

```solidity
constructor(address token_)  // ERC-7984 token; address(0) = escrow disabled
createNegotiation(address buyer, string calldata title, uint64 expiry, uint64 sellerBond) returns (uint256 id) // seller = msg.sender, bond public micro-USD
pairStatus(address seller, address buyer) returns (bool active, uint64 cooldownUntil) // anti-probing guard
commitSellerMin(uint256 id, externalEuint64 encMin, bytes calldata inputProof)
commitBuyerMax(uint256 id, externalEuint64 encMax, bytes calldata inputProof)
resolve(uint256 id)
cancel(uint256 id)
getNegotiation(uint256 id) returns (address seller, address buyer, string title,
  uint64 expiry, uint8 status, bool sellerCommitted, bool buyerCommitted,
  bytes32 dealHandle, bytes32 finalPriceHandle)   // status 0=Open 1=Resolved 2=Cancelled
negotiationCount() returns (uint256)
```

Events: `NegotiationCreated(id, seller, buyer, title, expiry)`,
`SellerCommitted(id)`, `BuyerCommitted(id)`, `Resolved(id)`, `Cancelled(id)`,
`BondSlashed(id, seller, buyer, bond)`, `PairCooldownStarted(seller, buyer, cooldownUntil)`
(id/seller/buyer indexed on creation, id indexed on the rest).

Rules enforced on-chain:

- One-shot: each side commits at most once; resolve runs at most once.
  (Repeated rounds would let a party binary-search the other's limit.)
- Pair guard: one open negotiation per ordered (seller, buyer) pair, then
  a 7-day cooldown after close (`PairBusy` / `PairCooldown` reverts).
  Sybil wallets bypass it — cost/visibility raised, not impossible.
- Seller commits first (minimum + bond escrow); buyer commit reverts
  `SellerNotCommitted` before that. Buyer/UI must decrypt the public
  `bondPosted` flag and refuse to commit if false.
- Bond returns on deal/no-deal/expiry/cancel-before-buyer-commit;
  seller cancel after buyer commit slashes it to the buyer.
- Only the named seller/buyer can commit their side.
- Commits and resolve must happen before `expiry`.
- Cancel: seller may cancel only **before** the buyer commits; after
  `expiry` anyone may cancel an unresolved negotiation. Cancel refunds the
  full escrow to the buyer.
- Committed limits are clamped to `MAX_PRICE = 1e15` micro-USD ($1B) so
  `(max-min)*r` cannot overflow euint64.
- Title max 128 bytes, buyer != seller, expiry must be in the future.

## ACL design (what is decryptable by whom)

| Handle | Seller | Buyer | Public | Sepakat contract |
|---|---|---|---|---|
| sellerMin | ✗ | ✗ | ✗ | ✓ (`allowThis`) |
| buyerMax | ✗ | ✗ | ✗ | ✓ |
| escrowed | ✗ | ✗ | ✗ | ✓ |
| deal | after resolve: public | | ✓ | ✓ |
| finalPrice | after resolve: public (0 on no-deal) | | ✓ | ✓ |

Limits are never `FHE.allow`-ed to either party and never made publicly
decryptable; they are not even exposed as handles in `getNegotiation`.
The only transient allowances are to the token contract during a single
transfer call. Public decrypt of deal/finalPrice via the Zama relayer
(`decryptPublicValues`); note the SDK returns TypedValue objects — read
`.value`, not JSON.

Client encryption gotchas (from spike): call `setFhevmRuntimeConfig` first;
chain 97 has no KMSGeneration contract, so pass
`options.keyVerification` pointing at a Sepolia client. Encrypt with
`contractAddress` = Sepakat address and `userAddress` = the committing
party's address; the input proof binds both.

## Escrow flow (ERC-7984)

1. Buyer holds cUSDCMock. To get some on testnet: mint USDCMock
   (`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`, public
   `mint(address,uint256)`), `approve(cUSDCMock, amount)` on USDCMock, then
   `wrap(buyer, amount)` on cUSDCMock (rate 1, 6 decimals both sides).
2. **Buyer must authorize Sepakat as operator before committing** (ERC-7984
   has no amount allowance; operator = time-bounded full access — use a
   short window):
   `cUSDCMock.setOperator(sepakatAddress, uint48(now + 1 hours))`
3. `commitBuyerMax` pulls the encrypted maximum into escrow via
   `confidentialTransferFrom(buyer, sepakat, encMax)`.
4. `resolve` settles in the same tx: deal → seller gets `finalPrice`,
   buyer refunded `escrowed - finalPrice`; no-deal → buyer refunded full
   escrow. `cancel` refunds full escrow.

### Insufficient-balance semantics (important)

ERC-7984 transfers do **not** revert when the balance is too low — they
return the amount actually transferred (all-or-nothing in the reference
implementation: full amount or 0). Sepakat therefore uses the
**actually-escrowed amount as the buyer's effective maximum** for the deal
check and price computation. A buyer who states $160 but escrows $0 gets
no deal and a $0 refund; the seller can never be owed more than the escrow
holds. Frontend should still check the buyer's confidential balance before
committing, because an under-funded commit silently becomes a no-deal and
burns the one-shot negotiation.

## Limitations / honest notes

- Operator authorization is all-or-nothing for its time window: while
  authorized, Sepakat *could* move any of the buyer's cUSDCMock (the
  contract code only ever pulls the committed maximum at commit time, but
  the trust assumption is real). Frontend must use short windows and warn.
- Escrow is pooled in one contract balance across negotiations; accounting
  is per-negotiation via the encrypted `escrowed` handle. Correct as long
  as every settlement/refund is ≤ that negotiation's escrow, which the
  math guarantees.
- If nobody resolves before expiry, escrow sits locked until someone calls
  `cancel` (anyone can, after expiry). Frontend should surface this.
- Randomized split uses `FHE.randEuint64(512) + 256` → fraction in
  [25%, 75%). Price reveals a band constraint on the counterparty's limit
  (e.g. seller learns buyerMax ∈ [price/0.75-ish, ...]) but not the exact
  value; that is inherent to revealing any price inside the interval.
- `address(0)` token in constructor = negotiation-only mode with no funds
  locked (used in one test; the live deployment has escrow enabled).
- Testnet only. Zama on BSC mainnet is planned Q1 2027 per Zama; nothing
  here is mainnet-ready without re-audit.

## Tests

`forge test` — 14/14 pass (cleartext FHEVM via `@fhevm/forge`, mock ERC-7984
in `test/MockERC7984.sol` with reference transfer semantics):

deal in 25–75% band + exact settlement balances; no-deal price 0 + full
refund; equal limits; under-funded escrow cannot fake a deal; expiry cancel
by anyone refunds; seller cancel before buyer commit; cancel after buyer
commit reverts; double-resolve reverts; double-commit reverts (both sides);
resolve before both commits reverts; non-party commit reverts; commit after
expiry reverts; create validation + count; escrow-disabled mode resolves.
