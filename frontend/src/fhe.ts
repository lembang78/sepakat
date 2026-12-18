/**
 * Zama FHE layer (@fhevm/sdk 0.14.10, official package only).
 *
 * Proven in the spike on BSC testnet (chain 97):
 *  - `setFhevmRuntimeConfig` MUST be called before anything else.
 *  - Chain 97 has no KMSGeneration contract, so `options.keyVerification`
 *    must point at a Sepolia client (read-only key check).
 *  - `decryptPublicValues` returns TypedValue objects; read `.value`.
 *  - Node single-thread encrypt took ~70–180 s including a ~4.6 MB CRS
 *    download, so we (a) lazy-load the SDK, (b) persist the FHE public
 *    key + CRS bytes in IndexedDB and hand them back via
 *    `options.fheEncryptionKey`, and (c) allow multi-thread WASM when the
 *    host sends COOP/COEP headers (SDK degrades to single-thread without).
 *
 * The plaintext limit never leaves this module except as ciphertext.
 */
import { createPublicClient, http, type Address } from 'viem';
import { bscTestnet as viemBscTestnet, sepolia as viemSepolia } from 'viem/chains';
import { BSC_TESTNET_RPC, CONTRACT_ADDRESS, SEPOLIA_RPC } from './config';

/**
 * Structural copy of the SDK's FheEncryptionKeyBytes (not exported from the
 * package root). Plain JSON-serializable, so it can live in IndexedDB.
 */
interface KeyBytes {
  publicKeyBytes: { id: string; bytes: `0x${string}` };
  crsBytes: { id: string; capacity: number; bytes: `0x${string}` };
  metadata: { relayerUrl: string; chainId: number };
}

type FheClient = Awaited<ReturnType<typeof buildClient>>;

const KEY_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // matches SDK cache default

// ---------------------------------------------------------------- IndexedDB
function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('sepakat', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  try {
    const db = await idb();
    return await new Promise((resolve, reject) => {
      const req = db.transaction('kv').objectStore('kv').get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined; // cache is best-effort, never a blocker
  }
}

async function idbSet(key: string, value: unknown): Promise<void> {
  try {
    const db = await idb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* best-effort */
  }
}

async function idbDelete(key: string): Promise<void> {
  try {
    const db = await idb();
    db.transaction('kv', 'readwrite').objectStore('kv').delete(key);
  } catch {
    /* best-effort */
  }
}

interface CachedKey {
  savedAt: number;
  keyBytes: KeyBytes;
}

// ------------------------------------------------------------------- client
let clientPromise: Promise<FheClient> | null = null;
let clientUsedCachedKey = false;

async function buildClient(fheEncryptionKey?: KeyBytes) {
  // Lazy import: the SDK embeds multi-MB WASM; keep it out of first paint.
  const sdk = await import('@fhevm/sdk/viem');
  const chains = await import('@fhevm/sdk/chains');

  // Must be first (spike gotcha). Multi-thread when cross-origin isolated;
  // the SDK falls back to single-thread on its own when SAB is unavailable.
  sdk.setFhevmRuntimeConfig({ singleThread: false });
  await sdk.initFhevmRuntime();

  const publicClient = createPublicClient({
    chain: viemBscTestnet,
    transport: http(BSC_TESTNET_RPC),
  });
  const sepoliaClient = createPublicClient({
    chain: viemSepolia,
    transport: http(SEPOLIA_RPC),
  });

  return sdk.createFhevmClient({
    publicClient,
    chain: chains.bscTestnet,
    options: {
      // Chain 97 has no KMSGeneration — verify key material via Sepolia.
      keyVerification: { chain: chains.sepolia, client: sepoliaClient },
      // Structural type matches the SDK's FheEncryptionKeyBytes.
      ...(fheEncryptionKey ? { fheEncryptionKey: fheEncryptionKey as never } : {}),
    },
  });
}

async function getClient(): Promise<FheClient> {
  if (!clientPromise) {
    clientPromise = (async () => {
      const cached = await idbGet<CachedKey>('fhe-key-material');
      if (cached && Date.now() - cached.savedAt < KEY_CACHE_TTL_MS) {
        clientUsedCachedKey = true;
        return buildClient(cached.keyBytes);
      }
      clientUsedCachedKey = false;
      const client = await buildClient();
      // Warm + persist key material so the next visit skips the CRS download.
      client
        .fetchFheEncryptionKeyBytes()
        .then((keyBytes) =>
          idbSet('fhe-key-material', {
            savedAt: Date.now(),
            keyBytes: keyBytes as unknown as KeyBytes,
          } satisfies CachedKey),
        )
        .catch(() => undefined);
      return client;
    })();
  }
  return clientPromise;
}

/** Start loading WASM + key material early (e.g. on hover / page open). */
export function warmUpFhe(): void {
  void getClient().catch(() => undefined);
}

export interface EncryptResult {
  handle: `0x${string}`;
  inputProof: `0x${string}`;
  /** Wall-clock ms for encrypt + input proof, shown honestly in the UI. */
  latencyMs: number;
  usedCachedKey: boolean;
  crossOriginIsolated: boolean;
}

/**
 * Encrypt a uint64 limit bound to the Sepakat contract + the user's address.
 * The plaintext exists only in this tab's memory.
 */
export async function encryptLimit(
  microUsd: bigint,
  userAddress: Address,
): Promise<EncryptResult> {
  const attempt = async (): Promise<EncryptResult> => {
    const client = await getClient();
    const t0 = performance.now();
    const enc = await client.encryptValues({
      contractAddress: CONTRACT_ADDRESS,
      userAddress,
      values: [{ type: 'uint64', value: microUsd }],
    });
    const latencyMs = Math.round(performance.now() - t0);
    console.info(
      `[sepakat] encrypt uint64 in ${latencyMs} ms ` +
        `(cachedKey=${clientUsedCachedKey}, crossOriginIsolated=${window.crossOriginIsolated})`,
    );
    return {
      handle: enc.encryptedValues[0] as `0x${string}`,
      inputProof: enc.inputProof as `0x${string}`,
      latencyMs,
      usedCachedKey: clientUsedCachedKey,
      crossOriginIsolated: window.crossOriginIsolated,
    };
  };

  try {
    return await attempt();
  } catch (err) {
    if (!clientUsedCachedKey) throw err;
    // Cached key material may be stale (key rotation). Drop it, rebuild
    // the client so the SDK fetches + verifies fresh material, retry once.
    console.warn('[sepakat] encrypt failed with cached key; refreshing', err);
    await idbDelete('fhe-key-material');
    clientPromise = null;
    clientUsedCachedKey = false;
    return attempt();
  }
}

export interface PublicResult {
  deal: boolean;
  finalPriceMicro: bigint;
}

/**
 * Public-decrypt the two handles the contract marked publicly decryptable
 * (deal flag + final price). The limits have no decrypt rights, ever.
 */
export async function decryptResult(
  dealHandle: `0x${string}`,
  finalPriceHandle: `0x${string}`,
): Promise<PublicResult> {
  const client = await getClient();
  const t0 = performance.now();
  const clear = await client.decryptPublicValues({
    encryptedValues: [dealHandle, finalPriceHandle],
  });
  console.info(
    `[sepakat] public decrypt in ${Math.round(performance.now() - t0)} ms`,
  );
  // TypedValue: value lives behind the `.value` getter (spike gotcha).
  const [deal, price] = clear;
  return {
    deal: Boolean(deal.value),
    finalPriceMicro: BigInt(price.value as bigint),
  };
}

/**
 * Public-decrypt the bondPosted flag: did the seller's full bond actually
 * move into escrow? The buyer checks this before locking their own funds
 * (ERC-7984 transfers silently move 0 on insufficient balance).
 */
export async function decryptBondPosted(
  bondPostedHandle: `0x${string}`,
): Promise<boolean> {
  const client = await getClient();
  const clear = await client.decryptPublicValues({
    encryptedValues: [bondPostedHandle],
  });
  return Boolean(clear[0].value);
}
