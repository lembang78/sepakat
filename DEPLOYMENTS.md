# Sepakat — Deployments

BSC testnet only (chain 97). $0 real spent. No registration/submission/posting.

## Production contract (19 Dec 2026 ~00:53 WIB)

- **Sepakat**: `0xbce31944fa0b262fbc70eb7deba21b6dfe48b8d6` (7,180 B on-chain code, verified via RPC)
- Constructor arg: settlement token = cUSDCMock `0xbD875FBC6048461f703691793049Da082CeF9e78`
  (ERC-7984, 6 decimals; underlying USDCMock `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`, rate 1)
- **Escrow status: LIVE** — full escrow + settlement ran in the live negotiation below.
- Deployer (spike wallet): `0x78622fe7916F74001cd4F5580041eFdCE65FcfE8`
  Balance after run: 0.015552204 tBNB (started 0.0198302748; includes 0.004 tBNB
  sent to the two test wallets, most of which is still sitting in them).
- Deploy tx: `0xdca1fcd8507efac3c2be394d2adc397765aa259040cc34f76960d566627a4e34`
  (block 149236933, gas 1,681,205)

## Live end-to-end negotiation #0 (seller min $100, buyer max $160)

Fresh test wallets (keys in gitignored `.env`, chmod 600, never printed):

- Seller: `0x8A66fF5b11222761a5F50B3622fdc1510AAdc81f`
- Buyer: `0x5096dAbc9Df560ecFD8F084Cd338192adD159965`

| Step | Tx hash | Gas | Block |
|---|---|---:|---:|
| Fund seller 0.002 tBNB | `0x346351f4022e23d5e0185dbac17b134f41a48b9a5ddd9501a1dc3d0b58a2a340` | 21,000 | 149236909 |
| Fund buyer 0.002 tBNB | `0x686204a3f5c8c142ce437531e5e306c7cddc72b311a92a28032a5dbd9f68f3e6` | 21,000 | 149236920 |
| Buyer mint 200 USDCMock | `0x70e262ea5470b9260dde1d2854e09151d72bdfb1365271b5ecadadc2e1c99618` | 52,575 | 149236943 |
| Buyer approve wrapper | `0x3bc35e86ffc54f5c65edd5a26955fd309474fe4601099d441d133d9217fd172b` | 46,892 | 149236945 |
| Buyer wrap → 200 cUSDCMock | `0x3360a77e1eb042c91b563602fb7946983683e57f90e29ee953b95d087cd47ed1` | 374,961 | 149236947 |
| createNegotiation (id 0) | `0xa84ece21b1278fc8ff274790c578f347504dbd5b7fca5384515a22a3397f6cf7` | 137,479 | 149236949 |
| commitSellerMin (enc $100) | `0x00b9d4ffc3c904146014b1a62b85f675f25aaea74c31b749f416c3d5fff5363a` | 320,522 | 149237120 |
| Buyer setOperator(Sepakat) | `0x7692ea979a6ad7a7ee79c8fe46ce2a5c9b81e14d197a251d3c282cf7e05e7b22` | 51,210 | 149237122 |
| commitBuyerMax (enc $160, escrow pull) | `0x1ec0c4e1680773fdd60c1b1613be6a98b2a51ca096c714220a55975ce49d6d96` | 707,606 | 149237124 |
| resolve (deal + settle escrow) | `0xf2871a416d2163524401060079085b338acb28aa09c928c4f458ba5c467b7195` | 1,057,503 | 149237126 |

All receipts re-verified independently via RPC: status success.

### Result (public decrypt via Zama relayer)

- dealHandle: `0x791cbaecb4759deec262c506ff0d95e950a24362c7ff00000000000000610000`
- finalPriceHandle: `0xbb0cd7c77bb4fed2a048cce7f3133e43024fd68d52ff00000000000000610500`
- **deal = true, finalPrice = 137,734,375 micro-USD = $137.734375**
- In the required 25–75% band [115, 145] of [100, 160]. ✅
- Status after resolve: 1 (Resolved), both committed flags true.
- Settlement executed inside resolve tx: seller receives finalPrice,
  buyer refunded escrow − finalPrice ($22.265625 of the $160 escrow;
  buyer keeps the un-escrowed $40 too). Post-settlement confidential
  balance handles exist for both parties; the live balance *amounts* were
  not user-decrypted (permit flow) — exact settlement amounts are proven
  in the cleartext test suite against the same code path
  (`test_deal_price_in_25_75_band_and_settles`).

Reproduce: `node scripts/deploy-and-run.mjs` (deploys a fresh contract +
negotiation each run; reuses `.env` test wallets if present).
Raw run log: `scripts/last-run.json`.

## Tests

`forge test` — **14/14 pass** (cleartext FHEVM, `@fhevm/forge`, mock ERC-7984
with reference all-or-nothing transfer semantics). See CONTRACT-NOTES.md.
