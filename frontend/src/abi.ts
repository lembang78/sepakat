/**
 * Sepakat contract ABI — verified against the compiled artifact in
 * ../abi/Sepakat.json (deployed contract, BSC testnet chain 97).
 * The new negotiation id is read from a simulated createNegotiation call.
 */
export const sepakatAbi = [
  {
    type: 'function',
    name: 'createNegotiation',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'buyer', type: 'address' },
      { name: 'title', type: 'string' },
      { name: 'expiry', type: 'uint64' },
      { name: 'sellerBond', type: 'uint64' }, // public bond, micro-USD
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'commitSellerMin',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'id', type: 'uint256' },
      { name: 'encMin', type: 'bytes32' }, // externalEuint64 handle
      { name: 'inputProof', type: 'bytes' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'commitBuyerMax',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'id', type: 'uint256' },
      { name: 'encMax', type: 'bytes32' }, // externalEuint64 handle
      { name: 'inputProof', type: 'bytes' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'resolve',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'id', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'cancel',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'id', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'getNegotiation',
    stateMutability: 'view',
    inputs: [{ name: 'id', type: 'uint256' }],
    outputs: [
      { name: 'seller', type: 'address' },
      { name: 'buyer', type: 'address' },
      { name: 'title', type: 'string' },
      { name: 'expiry', type: 'uint64' },
      { name: 'status', type: 'uint8' }, // 0=Open 1=Resolved 2=Cancelled
      { name: 'sellerCommitted', type: 'bool' },
      { name: 'buyerCommitted', type: 'bool' },
      { name: 'dealHandle', type: 'bytes32' },
      { name: 'finalPriceHandle', type: 'bytes32' },
      { name: 'sellerBond', type: 'uint64' },
      { name: 'bondPostedHandle', type: 'bytes32' },
    ],
  },
  {
    // Anti-probing pair guard: one active negotiation per ordered
    // (seller, buyer) pair, then a 7-day cooldown after it closes.
    type: 'function',
    name: 'pairStatus',
    stateMutability: 'view',
    inputs: [
      { name: 'seller', type: 'address' },
      { name: 'buyer', type: 'address' },
    ],
    outputs: [
      { name: 'active', type: 'bool' },
      { name: 'cooldownUntil', type: 'uint64' },
    ],
  },
  {
    type: 'function',
    name: 'negotiationCount',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    // Settlement token (cUSDCMock) wired at deploy time.
    type: 'function',
    name: 'token',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    // Committed limits are clamped to this (1e15 micro-USD = $1B).
    type: 'function',
    name: 'MAX_PRICE',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint64' }],
  },
  {
    type: 'event',
    name: 'NegotiationCreated',
    inputs: [
      { name: 'id', type: 'uint256', indexed: true },
      { name: 'seller', type: 'address', indexed: true },
      { name: 'buyer', type: 'address', indexed: true },
      { name: 'title', type: 'string', indexed: false },
      { name: 'expiry', type: 'uint64', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'SellerCommitted',
    inputs: [{ name: 'id', type: 'uint256', indexed: true }],
  },
  {
    type: 'event',
    name: 'BuyerCommitted',
    inputs: [{ name: 'id', type: 'uint256', indexed: true }],
  },
  {
    type: 'event',
    name: 'Resolved',
    inputs: [{ name: 'id', type: 'uint256', indexed: true }],
  },
  {
    type: 'event',
    name: 'BondSlashed',
    inputs: [
      { name: 'id', type: 'uint256', indexed: true },
      { name: 'seller', type: 'address', indexed: true },
      { name: 'buyer', type: 'address', indexed: true },
      { name: 'bond', type: 'uint64', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'PairCooldownStarted',
    inputs: [
      { name: 'seller', type: 'address', indexed: true },
      { name: 'buyer', type: 'address', indexed: true },
      { name: 'cooldownUntil', type: 'uint64', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'Cancelled',
    inputs: [{ name: 'id', type: 'uint256', indexed: true }],
  },
] as const;

export type NegotiationStatus = 0 | 1 | 2; // Open | Resolved | Cancelled

export interface Negotiation {
  seller: `0x${string}`;
  buyer: `0x${string}`;
  title: string;
  expiry: bigint;
  status: NegotiationStatus;
  sellerCommitted: boolean;
  buyerCommitted: boolean;
  dealHandle: `0x${string}`;
  finalPriceHandle: `0x${string}`;
  /** Public seller bond amount, micro-USD. */
  sellerBond: bigint;
  /** Publicly decryptable "bond actually posted" flag handle (0 pre-commit). */
  bondPostedHandle: `0x${string}`;
}

/**
 * USDCMock — underlying testnet mock dollar (6 decimals, public mint).
 * Call shapes mirror scripts/deploy-and-run.mjs, which ran this exact
 * flow live against the deployed contracts.
 */
export const usdcMockAbi = [
  {
    type: 'function',
    name: 'mint',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'approve',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'balanceOf',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const;

/**
 * cUSDCMock — ERC-7984 confidential wrapper over USDCMock (rate 1).
 * `wrap(to, amount)` pulls approved USDCMock and mints confidential
 * balance. `setOperator(operator, until)` is ERC-7984's authorization
 * model: no amount allowance exists, so the operator gets all-or-nothing
 * access until the uint48 timestamp — the UI uses a 1-hour window and
 * warns about this explicitly.
 */
export const cusdcAbi = [
  {
    type: 'function',
    name: 'wrap',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'setOperator',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'operator', type: 'address' },
      { name: 'until', type: 'uint48' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'isOperator',
    stateMutability: 'view',
    inputs: [
      { name: 'holder', type: 'address' },
      { name: 'operator', type: 'address' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
] as const;
