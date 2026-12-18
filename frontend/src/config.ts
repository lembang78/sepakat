import type { Address } from 'viem';

/**
 * Sepakat V2 contract on BSC testnet (chain 97), deployed 19 Dec 2026
 * with escrow, seller bond, and the anti-probing pair guard enabled.
 * Live proof negotiation #0 resolved DEAL at $118.808593 (seller min
 * $100 sealed, buyer max $160 escrowed, seller bond $10 posted).
 * V1 (0xbce31944fa0b262fbc70eb7deba21b6dfe48b8d6, DEAL $137.734375)
 * is kept as historical proof. See ../DEPLOYMENTS.md.
 */
export const CONTRACT_ADDRESS: Address =
  '0x0a967a6edaadaab12e612290b2b2d9c0f9b20c16';

/**
 * Settlement token: cUSDCMock, an ERC-7984 confidential token (6 decimals).
 * The buyer's maximum is escrowed in this token at commit time; resolve
 * pays the seller the final price and refunds the buyer the remainder.
 */
export const CUSDC_ADDRESS: Address =
  '0xbD875FBC6048461f703691793049Da082CeF9e78';

/**
 * Underlying USDCMock (6 decimals, public mint). Testnet mock money only:
 * the buyer mints it, approves the wrapper, and wraps it 1:1 into
 * cUSDCMock before committing. It has no real-world value.
 */
export const USDC_MOCK_ADDRESS: Address =
  '0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC';

/** BSC testnet only. Sepakat never touches mainnet. */
export const CHAIN_ID = 97;

export const BSC_TESTNET_RPC = 'https://bsc-testnet-rpc.publicnode.com';

/**
 * Chain 97 has no KMSGeneration contract, so @fhevm/sdk must verify the
 * FHE public key / CRS against Sepolia (proven in the spike). This is a
 * read-only key check — no Sepolia transaction is ever sent.
 */
export const SEPOLIA_RPC = 'https://ethereum-sepolia-rpc.publicnode.com';

export const EXPLORER_TX = (hash: string) =>
  `https://testnet.bscscan.com/tx/${hash}`;
export const EXPLORER_ADDRESS = (addr: string) =>
  `https://testnet.bscscan.com/address/${addr}`;

/** Prices are euint64 micro-USD on-chain (6 decimals). UI speaks USD. */
export const MICRO = 1_000_000n;

export function usdToMicro(usd: string): bigint {
  const [whole, frac = ''] = usd.trim().split('.');
  const fracPadded = (frac + '000000').slice(0, 6);
  return BigInt(whole || '0') * MICRO + BigInt(fracPadded || '0');
}

export function microToUsd(micro: bigint): string {
  // Display rounded to cents; settlement keeps full micro precision on-chain.
  const cents = (micro + 5_000n) / 10_000n;
  const whole = cents / 100n;
  const frac = (cents % 100n).toString().padStart(2, '0');
  return `${whole.toLocaleString('en-US')}.${frac}`;
}
