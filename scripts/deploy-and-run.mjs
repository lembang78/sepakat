// Sepakat production deploy + one full live negotiation on BSC testnet (chain 97).
// Testnet only, $0 real. Deployer = spike wallet (key read from spike .env,
// never printed). Fresh seller/buyer test wallets: keys saved to ./.env
// (chmod 600, gitignored), never printed.
import { createPublicClient, createWalletClient, http, parseEther, formatEther } from 'viem';
import { bscTestnet as viemChain, sepolia } from 'viem/chains';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
import { createFhevmClient, initFhevmRuntime, setFhevmRuntimeConfig } from '@fhevm/sdk/viem';
import { bscTestnet, sepolia as fheSepolia } from '@fhevm/sdk/chains';
import fs from 'node:fs';

const RPC = 'https://bsc-testnet-rpc.publicnode.com';
const CUSDC = '0xbD875FBC6048461f703691793049Da082CeF9e78'; // cUSDCMock, ERC-7984, 6 dec
const USDC = '0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC'; // USDCMock underlying, public mint
const SELLER_MIN = 100_000000n; // $100
const BUYER_MAX = 160_000000n; // $160
const BUYER_FUNDS = 200_000000n; // mint+wrap $200 so escrow is fully funded

const readEnv = (p) => Object.fromEntries(fs.readFileSync(p, 'utf8').trim().split('\n').map((l) => {
  const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)];
}));

const deployer = privateKeyToAccount(readEnv('../bnb-privacy-zama-spike/.env').PRIVATE_KEY);

let sellerKey, buyerKey;
if (fs.existsSync('.env')) {
  const e = readEnv('.env');
  sellerKey = e.SELLER_PRIVATE_KEY; buyerKey = e.BUYER_PRIVATE_KEY;
  console.log('reusing test wallets from .env');
} else {
  sellerKey = generatePrivateKey(); buyerKey = generatePrivateKey();
  fs.writeFileSync('.env', `SELLER_PRIVATE_KEY=${sellerKey}\nBUYER_PRIVATE_KEY=${buyerKey}\n`, { mode: 0o600 });
  fs.chmodSync('.env', 0o600);
  console.log('generated fresh test wallets, keys in .env (chmod 600)');
}
const seller = privateKeyToAccount(sellerKey);
const buyer = privateKeyToAccount(buyerKey);

const publicClient = createPublicClient({ chain: viemChain, transport: http(RPC) });
const walletOf = (account) => createWalletClient({ account, chain: viemChain, transport: http(RPC) });
const log = { chainId: 97, deployer: deployer.address, seller: seller.address, buyer: buyer.address, txs: {} };

console.log('deployer', deployer.address, 'balance', formatEther(await publicClient.getBalance({ address: deployer.address })), 'tBNB');
console.log('seller', seller.address, '\nbuyer ', buyer.address);

async function send(label, account, params) {
  const hash = await walletOf(account).writeContract(params);
  const rcpt = await publicClient.waitForTransactionReceipt({ hash });
  console.log(label, 'tx', hash, 'status', rcpt.status, 'gas', rcpt.gasUsed.toString());
  if (rcpt.status !== 'success') throw new Error(`${label} reverted`);
  log.txs[label] = { hash, gasUsed: rcpt.gasUsed.toString(), block: rcpt.blockNumber.toString() };
  return rcpt;
}

// Fund test wallets with a little tBNB gas if needed.
for (const [name, acct] of [['seller', seller], ['buyer', buyer]]) {
  const bal = await publicClient.getBalance({ address: acct.address });
  if (bal < parseEther('0.001')) {
    const hash = await walletOf(deployer).sendTransaction({ to: acct.address, value: parseEther('0.002') });
    const rcpt = await publicClient.waitForTransactionReceipt({ hash });
    console.log(`fund ${name}`, hash, 'gas', rcpt.gasUsed.toString());
    log.txs[`fund_${name}`] = { hash, gasUsed: rcpt.gasUsed.toString() };
  }
}

// Deploy Sepakat with cUSDCMock escrow.
const artifact = JSON.parse(fs.readFileSync('out/Sepakat.sol/Sepakat.json', 'utf8'));
const deployHash = await walletOf(deployer).deployContract({
  abi: artifact.abi, bytecode: artifact.bytecode.object, args: [CUSDC],
});
const deployRcpt = await publicClient.waitForTransactionReceipt({ hash: deployHash });
const addr = deployRcpt.contractAddress;
console.log('Sepakat deployed', addr, 'tx', deployHash, 'gas', deployRcpt.gasUsed.toString());
log.contract = addr;
log.txs.deploy = { hash: deployHash, gasUsed: deployRcpt.gasUsed.toString(), block: deployRcpt.blockNumber.toString() };
const sepakat = { address: addr, abi: artifact.abi };

// Buyer: mint USDCMock, approve wrapper, wrap into cUSDCMock.
const erc20Abi = [
  { type: 'function', name: 'mint', inputs: [{ type: 'address' }, { type: 'uint256' }], outputs: [], stateMutability: 'nonpayable' },
  { type: 'function', name: 'approve', inputs: [{ type: 'address' }, { type: 'uint256' }], outputs: [{ type: 'bool' }], stateMutability: 'nonpayable' },
  { type: 'function', name: 'balanceOf', inputs: [{ type: 'address' }], outputs: [{ type: 'uint256' }], stateMutability: 'view' },
];
const cusdcAbi = [
  { type: 'function', name: 'wrap', inputs: [{ type: 'address' }, { type: 'uint256' }], outputs: [{ type: 'bytes32' }], stateMutability: 'nonpayable' },
  { type: 'function', name: 'setOperator', inputs: [{ type: 'address' }, { type: 'uint48' }], outputs: [], stateMutability: 'nonpayable' },
  { type: 'function', name: 'isOperator', inputs: [{ type: 'address' }, { type: 'address' }], outputs: [{ type: 'bool' }], stateMutability: 'view' },
  { type: 'function', name: 'confidentialBalanceOf', inputs: [{ type: 'address' }], outputs: [{ type: 'bytes32' }], stateMutability: 'view' },
];
await send('buyer_mint_usdcmock', buyer, { address: USDC, abi: erc20Abi, functionName: 'mint', args: [buyer.address, BUYER_FUNDS] });
await send('buyer_approve_wrapper', buyer, { address: USDC, abi: erc20Abi, functionName: 'approve', args: [CUSDC, BUYER_FUNDS] });
await send('buyer_wrap_cusdc', buyer, { address: CUSDC, abi: cusdcAbi, functionName: 'wrap', args: [buyer.address, BUYER_FUNDS] });

// Seller creates negotiation.
const expiry = BigInt(Math.floor(Date.now() / 1000) + 7 * 24 * 3600);
await send('create_negotiation', seller, { ...sepakat, functionName: 'createNegotiation', args: [buyer.address, 'Sepakat live demo deal', expiry] });
const id = (await publicClient.readContract({ ...sepakat, functionName: 'negotiationCount' })) - 1n;
console.log('negotiation id', id.toString());
log.negotiationId = id.toString();
log.expiry = expiry.toString();

// Encrypt limits (bound to contract + each party).
setFhevmRuntimeConfig({ singleThread: true });
await initFhevmRuntime();
const sepClient = createPublicClient({ chain: sepolia, transport: http('https://ethereum-sepolia-rpc.publicnode.com') });
const fhe = createFhevmClient({
  publicClient, chain: bscTestnet,
  options: { keyVerification: { chain: fheSepolia, client: sepClient } },
});
console.log('encrypting seller min $100 ...');
const encMin = await fhe.encryptValues({ contractAddress: addr, userAddress: seller.address, values: [{ type: 'uint64', value: SELLER_MIN }] });
console.log('encrypting buyer max $160 ...');
const encMax = await fhe.encryptValues({ contractAddress: addr, userAddress: buyer.address, values: [{ type: 'uint64', value: BUYER_MAX }] });

await send('commit_seller_min', seller, { ...sepakat, functionName: 'commitSellerMin', args: [id, encMin.encryptedValues[0], encMin.inputProof] });

// Buyer authorizes Sepakat as ERC-7984 operator, then commits (escrow pull).
const until = Math.floor(Date.now() / 1000) + 24 * 3600;
await send('buyer_set_operator', buyer, { address: CUSDC, abi: cusdcAbi, functionName: 'setOperator', args: [addr, until] });
console.log('isOperator(buyer, sepakat) =', await publicClient.readContract({ address: CUSDC, abi: cusdcAbi, functionName: 'isOperator', args: [buyer.address, addr] }));
await send('commit_buyer_max_escrow', buyer, { ...sepakat, functionName: 'commitBuyerMax', args: [id, encMax.encryptedValues[0], encMax.inputProof] });

// Resolve (anyone; deployer here) — settles escrow in same tx.
await send('resolve', deployer, { ...sepakat, functionName: 'resolve', args: [id] });

const n = await publicClient.readContract({ ...sepakat, functionName: 'getNegotiation', args: [id] });
console.log('getNegotiation:', n);
log.negotiation = {
  seller: n[0], buyer: n[1], title: n[2], expiry: n[3].toString(), status: n[4],
  sellerCommitted: n[5], buyerCommitted: n[6], dealHandle: n[7], finalPriceHandle: n[8],
};

const clear = await fhe.decryptPublicValues({ encryptedValues: [n[7], n[8]] });
const deal = clear[0].value;
const price = clear[1].value;
console.log('PUBLIC DECRYPT deal =', deal, 'finalPrice micro-USD =', price.toString(), '= $' + (Number(price) / 1e6).toFixed(6));
log.decrypted = { deal, finalPriceMicroUsd: price.toString(), finalPriceUsd: Number(price) / 1e6 };
log.sellerConfidentialBalanceHandle = await publicClient.readContract({ address: CUSDC, abi: cusdcAbi, functionName: 'confidentialBalanceOf', args: [seller.address] });
log.buyerConfidentialBalanceHandle = await publicClient.readContract({ address: CUSDC, abi: cusdcAbi, functionName: 'confidentialBalanceOf', args: [buyer.address] });
log.deployerBalanceAfter = formatEther(await publicClient.getBalance({ address: deployer.address }));

const inBand = price >= 115_000000n - 1n && price <= 145_000000n;
console.log(deal === true && inBand ? 'VERIFY OK: deal=true, price in [115,145] band' : 'VERIFY FAILED');
log.verified = deal === true && inBand;
fs.writeFileSync('scripts/last-run.json', JSON.stringify(log, null, 2));
console.log('wrote scripts/last-run.json');
if (!log.verified) process.exit(1);
