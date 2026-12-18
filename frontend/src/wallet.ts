/**
 * Wallet + chain access. Injected provider only (window.ethereum) — no
 * web3 modal libraries, no private keys ever touch this code.
 * BSC testnet (chain 97) is the only network Sepakat speaks to.
 */
import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  type Address,
  type EIP1193Provider,
  type Hash,
} from 'viem';
import { bscTestnet } from 'viem/chains';
import { cusdcAbi, sepakatAbi, usdcMockAbi, type Negotiation } from './abi';
import {
  BSC_TESTNET_RPC,
  CHAIN_ID,
  CONTRACT_ADDRESS,
  CUSDC_ADDRESS,
  USDC_MOCK_ADDRESS,
} from './config';

declare global {
  interface Window {
    ethereum?: EIP1193Provider;
  }
}

export const publicClient = createPublicClient({
  chain: bscTestnet,
  transport: http(BSC_TESTNET_RPC),
});

export function hasInjectedWallet(): boolean {
  return typeof window !== 'undefined' && Boolean(window.ethereum);
}

export async function connectWallet(): Promise<Address> {
  if (!window.ethereum) throw new Error('No wallet found. Install MetaMask or another injected wallet.');
  const accounts = (await window.ethereum.request({
    method: 'eth_requestAccounts',
  })) as Address[];
  if (!accounts[0]) throw new Error('Wallet returned no account.');
  await ensureChain97();
  return accounts[0];
}

export async function currentChainId(): Promise<number | null> {
  if (!window.ethereum) return null;
  const hex = (await window.ethereum.request({ method: 'eth_chainId' })) as string;
  return parseInt(hex, 16);
}

/** Switch to BSC testnet, adding it to the wallet if unknown (4902). */
export async function ensureChain97(): Promise<void> {
  if (!window.ethereum) return;
  if ((await currentChainId()) === CHAIN_ID) return;
  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: '0x61' }], // 97
    });
  } catch (err) {
    if ((err as { code?: number }).code !== 4902) throw err;
    await window.ethereum.request({
      method: 'wallet_addEthereumChain',
      params: [
        {
          chainId: '0x61',
          chainName: 'BNB Smart Chain Testnet',
          nativeCurrency: { name: 'Test BNB', symbol: 'tBNB', decimals: 18 },
          rpcUrls: [BSC_TESTNET_RPC],
          blockExplorerUrls: ['https://testnet.bscscan.com'],
        },
      ],
    });
  }
}

function walletClient() {
  if (!window.ethereum) throw new Error('No wallet connected.');
  return createWalletClient({ chain: bscTestnet, transport: custom(window.ethereum) });
}

type SepakatFn =
  | 'createNegotiation'
  | 'commitSellerMin'
  | 'commitBuyerMax'
  | 'resolve'
  | 'cancel';

/** Send one contract call and wait for its receipt; throws on revert. */
async function writeTo(
  account: Address,
  address: Address,
  abi: readonly unknown[],
  functionName: string,
  args: readonly unknown[],
): Promise<Hash> {
  await ensureChain97();
  const hash = await walletClient().writeContract({
    address,
    abi: abi as never,
    functionName,
    // viem infers per-function args; our generic wrapper casts once here.
    args: args as never,
    account,
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error(`Transaction reverted: ${hash}`);
  return hash;
}

const write = (account: Address, functionName: SepakatFn, args: readonly unknown[]) =>
  writeTo(account, CONTRACT_ADDRESS, sepakatAbi, functionName, args);

export async function readNegotiation(id: bigint): Promise<Negotiation> {
  const r = await publicClient.readContract({
    address: CONTRACT_ADDRESS,
    abi: sepakatAbi,
    functionName: 'getNegotiation',
    args: [id],
  });
  return {
    seller: r[0],
    buyer: r[1],
    title: r[2],
    expiry: r[3],
    status: r[4] as Negotiation['status'],
    sellerCommitted: r[5],
    buyerCommitted: r[6],
    dealHandle: r[7],
    finalPriceHandle: r[8],
    sellerBond: r[9],
    bondPostedHandle: r[10],
  };
}

export async function createNegotiation(
  account: Address,
  buyer: Address,
  title: string,
  expiryUnix: bigint,
  sellerBondMicro: bigint,
): Promise<{ id: bigint; hash: Hash }> {
  await ensureChain97();
  // Simulate first to learn the id the contract will assign. Simulation
  // also surfaces the pair guard (PairBusy / PairCooldown) before sending.
  const { result: id } = await publicClient.simulateContract({
    address: CONTRACT_ADDRESS,
    abi: sepakatAbi,
    functionName: 'createNegotiation',
    args: [buyer, title, expiryUnix, sellerBondMicro],
    account,
  });
  const hash = await write(account, 'createNegotiation', [
    buyer,
    title,
    expiryUnix,
    sellerBondMicro,
  ]);
  return { id, hash };
}

/** Anti-probing pair guard state for an ordered (seller, buyer) pair. */
export async function readPairStatus(
  seller: Address,
  buyer: Address,
): Promise<{ active: boolean; cooldownUntil: bigint }> {
  const r = await publicClient.readContract({
    address: CONTRACT_ADDRESS,
    abi: sepakatAbi,
    functionName: 'pairStatus',
    args: [seller, buyer],
  });
  return { active: r[0], cooldownUntil: r[1] };
}

export const commitSellerMin = (
  account: Address,
  id: bigint,
  handle: `0x${string}`,
  inputProof: `0x${string}`,
) => write(account, 'commitSellerMin', [id, handle, inputProof]);

export const commitBuyerMax = (
  account: Address,
  id: bigint,
  handle: `0x${string}`,
  inputProof: `0x${string}`,
) => write(account, 'commitBuyerMax', [id, handle, inputProof]);

export const resolveNegotiation = (account: Address, id: bigint) =>
  write(account, 'resolve', [id]);

export const cancelNegotiation = (account: Address, id: bigint) =>
  write(account, 'cancel', [id]);

export type EscrowPrepStepId = 'mint' | 'approve' | 'wrap' | 'setOperator';

export interface EscrowPrepStepEvent {
  step: EscrowPrepStepId;
  status: 'running' | 'done';
  hash?: Hash;
}

/**
 * Escrow preparation — MUST complete before committing, for both sides:
 * the buyer escrows their maximum at commitBuyerMax, the seller escrows
 * their public bond at commitSellerMin.
 *
 * Both commits pull funds via ERC-7984 confidentialTransferFrom. That
 * transfer does not revert on failure: if the committer holds no
 * cUSDCMock, or has not authorized Sepakat as operator, it silently
 * moves 0 — burning the buyer's one shot as a no-deal, or leaving the
 * seller's bondPosted flag false so the buyer rightly refuses to commit.
 * So before encrypting/committing we, in order, each waiting for receipt:
 *   1. mint USDCMock (testnet mock dollars) to the buyer,
 *   2. approve the cUSDCMock wrapper to pull it,
 *   3. wrap it 1:1 into confidential cUSDCMock balance,
 *   4. setOperator(Sepakat, now + 1h) — ERC-7984 has no amount allowance,
 *      so this is time-bounded, all-or-nothing access (UI warns).
 * Any failure throws and the caller must NOT commit.
 */
async function prepareEscrowFunds(
  account: Address,
  amountMicro: bigint,
  onStep: (e: EscrowPrepStepEvent) => void,
): Promise<void> {
  const run = async (
    step: EscrowPrepStepId,
    address: Address,
    abi: readonly unknown[],
    functionName: string,
    args: readonly unknown[],
  ) => {
    onStep({ step, status: 'running' });
    const hash = await writeTo(account, address, abi, functionName, args);
    onStep({ step, status: 'done', hash });
  };

  await run('mint', USDC_MOCK_ADDRESS, usdcMockAbi, 'mint', [account, amountMicro]);
  await run('approve', USDC_MOCK_ADDRESS, usdcMockAbi, 'approve', [
    CUSDC_ADDRESS,
    amountMicro,
  ]);
  await run('wrap', CUSDC_ADDRESS, cusdcAbi, 'wrap', [account, amountMicro]);
  const until = Math.floor(Date.now() / 1000) + 3600; // 1 hour, uint48
  await run('setOperator', CUSDC_ADDRESS, cusdcAbi, 'setOperator', [
    CONTRACT_ADDRESS,
    until,
  ]);
}

/** Buyer: fund the escrowed maximum before commitBuyerMax. */
export const prepareBuyerEscrow = prepareEscrowFunds;

/** Seller: fund the public bond before commitSellerMin. */
export const prepareSellerBond = prepareEscrowFunds;
