export type Lang = 'en' | 'id';

const en = {
  connectWallet: 'Connect wallet',
  switchNetwork: 'Switch to BSC testnet',
  noWallet:
    'No injected wallet detected. You can still try the simulator below and open any negotiation link read-only; to commit a limit you will need MetaMask (or similar) on BSC testnet with a little tBNB for gas.',
  heroA: 'Negotiate without revealing ',
  heroB: 'your limit',
  tagline:
    'Deal price computed on encrypted numbers. The seller’s minimum and the buyer’s maximum are encrypted in their own browsers, compared by the contract under fully homomorphic encryption — and never revealed to anyone. Only the answer comes out: deal, and at what price.',
  step1t: 'Seller seals a minimum',
  step1p:
    'The lowest acceptable price is encrypted in the seller’s browser and committed on-chain as ciphertext.',
  step2t: 'Buyer seals a maximum',
  step2p:
    'The buyer’s budget gets the same treatment, and that amount is escrowed in confidential testnet dollars. Neither side — nor anyone watching the chain — can read either number.',
  step3t: 'Only the deal is revealed',
  step3p:
    'The contract compares the ciphertexts and picks a randomized price inside the overlap. Limits stay encrypted forever.',
  simTitle: 'Try it — no wallet needed',
  simSub:
    'Move both secret limits, then seal them. This is an in-browser simulation of the exact contract logic; the real flow encrypts both numbers on-chain with Zama FHE, so neither side ever sees the other’s limit.',
  simSeller: 'Seller’s secret minimum',
  simBuyer: 'Buyer’s secret maximum',
  simSeal: 'Seal both & resolve',
  simSealing: 'Sealing both limits…',
  simAgain: 'Try again',
  simDealNote:
    'The price is a randomized point between 25% and 75% of the overlap — not the midpoint — so neither side can work backwards to the other’s limit. In this simulation the numbers stayed in your browser; on-chain they are ciphertext from the start.',
  simNoDealNote:
    'The buyer’s maximum was below the seller’s minimum. In the real flow neither number would be revealed — not even now. No awkward haggling, no leaked budget.',
  simSealedSeller: 'Seller limit: sealed 🔒',
  simSealedBuyer: 'Buyer limit: sealed 🔒',
  startTitle: 'Start a negotiation',
  startSub:
    'You are the seller. Name the buyer’s wallet, share the link, and each of you commits one secret number. One shot — no haggling rounds, so nobody can binary-search the other’s limit.',
  startWhat: 'What is being negotiated?',
  startWhatPh: 'e.g. Used MacBook Pro 14, 2023',
  startBuyer: 'Buyer wallet address',
  startExpiry: 'Expires in',
  hour: 'hour',
  hours: 'hours',
  days: 'days',
  create: 'Create negotiation',
  creating: 'Creating…',
  connectToStart: 'Connect wallet to start',
  openTitle: 'Open a negotiation',
  openSub: 'Have an ID from the other side? Open it — viewing needs no wallet.',
  openPh: 'Negotiation ID, e.g. 0',
  open: 'Open',
  historyTitle: 'Your negotiations in this browser',
  historySub:
    'Negotiations you created or opened here, remembered on this device only. Status is read live from BSC testnet; viewing needs no wallet.',
  historyEmpty: 'None yet — create one above, or open negotiation #0 to see the live proof deal.',
  historyOpenProof: 'Open proof negotiation #0',
  fairTitle: 'Why the random price is fair',
  fairBody:
    'The split point is drawn with FHE.rand inside the contract, under encryption — neither side, nor Sepakat, nor a validator can see it in advance or steer it. The price always lands between 25% and 75% of the overlap, and the two limits are never granted decrypt rights to anyone. Don’t take our word for it: check the live contract and the proof negotiation’s resolve transaction yourself.',
  fairContract: 'Live contract on BscScan',
  fairResolve: 'Proof negotiation #0 — resolve transaction',
  fairProof: 'Open proof negotiation #0 in the app',
  whyTitle: 'Why the limits really stay secret',
  // Negotiation view
  negObserver: 'you are viewing as an observer',
  expiresIn: 'expires in',
  expiredAgo: 'expired',
  statusWaitingSeller: 'Waiting for the seller to seal a secret minimum.',
  statusWaitingBuyer: 'Seller is in. Waiting for the buyer to seal a secret maximum and lock escrow.',
  statusReady: 'Both limits are sealed. Anyone can resolve — only the deal and price will be revealed.',
  statusResolved: 'Resolved. Only the deal result and final price were ever revealed.',
  statusExpired: 'Expired unresolved. Anyone can cancel to refund the buyer’s escrow in full.',
  statusCancelled: 'Cancelled. The committed limits stay encrypted forever.',
  statusOpen: 'Open',
  statusResolvedPill: 'Resolved',
  statusCancelledPill: 'Cancelled',
  seller: 'Seller',
  buyer: 'Buyer',
  thatsYou: ' — that’s you',
  sellerCommitted: '✓ Secret minimum committed',
  buyerCommitted: '✓ Secret maximum committed — escrow locked',
  sellerWaiting: 'Waiting for secret minimum…',
  buyerWaiting: 'Waiting for secret maximum…',
  lockedNote:
    'Stored on-chain as ciphertext. Nobody — not the other side, not us, not a validator — can read it.',
  copyLink: 'Copy link for the other side',
  copied: 'Copied ✓',
  connectToResolve: 'Connect wallet to resolve',
  resolveBtn: 'Resolve — reveal deal & price only',
  resolving: 'Resolving…',
  yourMin: 'Your secret minimum price (USD)',
  yourMax: 'Your secret maximum budget (USD)',
  commitMin: 'Encrypt & commit my minimum',
  commitMax: 'Prepare escrow, encrypt & commit my maximum',
  cancelBtn: 'Cancel negotiation',
  cancelExpiredBtn: 'Cancel expired negotiation (refund buyer escrow)',
  revealResult: 'Reveal result',
  decrypting: 'Decrypting the public result via the Zama relayer…',
  noDealText:
    'The buyer’s maximum was below the seller’s minimum. Neither number was revealed — not even now.',
  resultNote:
    'The final price is a randomized point between the two secret limits (25–75% of the gap), computed on encrypted numbers. Because the split is random, neither side can work backwards to the other’s limit. Both limits stay encrypted forever — only this result was ever decryptable.',
};

export type Strings = typeof en;

const id: Strings = {
  connectWallet: 'Hubungkan wallet',
  switchNetwork: 'Pindah ke BSC testnet',
  noWallet:
    'Wallet tidak terdeteksi. Kamu tetap bisa coba simulator di bawah dan membuka link negosiasi mana pun; untuk mengunci batas harga, kamu butuh MetaMask (atau sejenisnya) di BSC testnet dengan sedikit tBNB untuk gas.',
  heroA: 'Nego tanpa membuka ',
  heroB: 'batas hargamu',
  tagline:
    'Harga deal dihitung dari angka terenkripsi. Harga terendah penjual dan budget tertinggi pembeli dienkripsi di browser masing-masing, dibandingkan kontrak dengan enkripsi homomorfik penuh — dan tidak pernah dibuka ke siapa pun. Yang keluar cuma jawabannya: deal, dan di harga berapa.',
  step1t: 'Penjual menyegel harga terendah',
  step1p:
    'Harga terendah yang masih diterima dienkripsi di browser penjual dan dikunci on-chain sebagai ciphertext.',
  step2t: 'Pembeli menyegel budget tertinggi',
  step2p:
    'Budget pembeli diperlakukan sama, dan jumlah itu dikunci di escrow dollar testnet rahasia. Tidak ada pihak — termasuk yang memantau chain — yang bisa membaca kedua angka itu.',
  step3t: 'Cuma hasil deal yang dibuka',
  step3p:
    'Kontrak membandingkan ciphertext dan memilih harga acak di dalam irisan keduanya. Batas harga tetap terenkripsi selamanya.',
  simTitle: 'Coba dulu — tanpa wallet',
  simSub:
    'Geser kedua batas rahasia, lalu segel. Ini simulasi di browser dari logika kontrak yang persis sama; alur aslinya mengenkripsi kedua angka on-chain dengan Zama FHE, jadi tidak ada pihak yang melihat batas lawannya.',
  simSeller: 'Harga terendah rahasia penjual',
  simBuyer: 'Budget tertinggi rahasia pembeli',
  simSeal: 'Segel keduanya & putuskan',
  simSealing: 'Menyegel kedua batas…',
  simAgain: 'Coba lagi',
  simDealNote:
    'Harganya titik acak antara 25% dan 75% dari irisan — bukan titik tengah — jadi tidak ada pihak yang bisa menghitung balik batas lawannya. Di simulasi ini angkanya tetap di browser kamu; on-chain angkanya ciphertext sejak awal.',
  simNoDealNote:
    'Budget tertinggi pembeli di bawah harga terendah penjual. Di alur asli kedua angka itu tidak akan dibuka — bahkan sekarang pun tidak. Tidak ada tawar-menawar canggung, tidak ada budget yang bocor.',
  simSealedSeller: 'Batas penjual: tersegel 🔒',
  simSealedBuyer: 'Batas pembeli: tersegel 🔒',
  startTitle: 'Mulai negosiasi',
  startSub:
    'Kamu penjualnya. Isi wallet pembeli, bagikan link-nya, dan masing-masing mengunci satu angka rahasia. Sekali tembak — tidak ada ronde tawar-menawar, jadi tidak ada yang bisa menebak batas lawan lewat percobaan berulang.',
  startWhat: 'Apa yang dinegosiasikan?',
  startWhatPh: 'mis. MacBook Pro 14 bekas, 2023',
  startBuyer: 'Alamat wallet pembeli',
  startExpiry: 'Kedaluwarsa dalam',
  hour: 'jam',
  hours: 'jam',
  days: 'hari',
  create: 'Buat negosiasi',
  creating: 'Membuat…',
  connectToStart: 'Hubungkan wallet untuk mulai',
  openTitle: 'Buka negosiasi',
  openSub: 'Punya ID dari pihak lawan? Buka di sini — melihat tidak butuh wallet.',
  openPh: 'ID negosiasi, mis. 0',
  open: 'Buka',
  historyTitle: 'Negosiasimu di browser ini',
  historySub:
    'Negosiasi yang kamu buat atau buka di sini, diingat hanya di perangkat ini. Status dibaca langsung dari BSC testnet; melihat tidak butuh wallet.',
  historyEmpty: 'Belum ada — buat satu di atas, atau buka negosiasi #0 untuk melihat deal bukti yang live.',
  historyOpenProof: 'Buka negosiasi bukti #0',
  fairTitle: 'Kenapa harga acaknya adil',
  fairBody:
    'Titik split-nya diundi dengan FHE.rand di dalam kontrak, dalam keadaan terenkripsi — tidak ada pihak, termasuk Sepakat dan validator, yang bisa melihatnya duluan atau mengarahkannya. Harganya selalu mendarat antara 25% dan 75% dari irisan, dan kedua batas tidak pernah diberi hak dekripsi ke siapa pun. Jangan percaya kata kami: cek sendiri kontrak live dan transaksi resolve negosiasi buktinya.',
  fairContract: 'Kontrak live di BscScan',
  fairResolve: 'Negosiasi bukti #0 — transaksi resolve',
  fairProof: 'Buka negosiasi bukti #0 di aplikasi',
  whyTitle: 'Kenapa batasnya benar-benar rahasia',
  negObserver: 'kamu melihat sebagai pengamat',
  expiresIn: 'kedaluwarsa dalam',
  expiredAgo: 'sudah kedaluwarsa',
  statusWaitingSeller: 'Menunggu penjual menyegel harga terendah rahasia.',
  statusWaitingBuyer: 'Penjual sudah masuk. Menunggu pembeli menyegel budget tertinggi rahasia dan mengunci escrow.',
  statusReady: 'Kedua batas sudah tersegel. Siapa pun bisa memutuskan — yang dibuka cuma hasil deal dan harganya.',
  statusResolved: 'Sudah diputuskan. Yang pernah dibuka cuma hasil deal dan harga final.',
  statusExpired: 'Kedaluwarsa tanpa keputusan. Siapa pun bisa membatalkan untuk mengembalikan escrow pembeli penuh.',
  statusCancelled: 'Dibatalkan. Batas yang sudah dikunci tetap terenkripsi selamanya.',
  statusOpen: 'Terbuka',
  statusResolvedPill: 'Diputuskan',
  statusCancelledPill: 'Dibatalkan',
  seller: 'Penjual',
  buyer: 'Pembeli',
  thatsYou: ' — ini kamu',
  sellerCommitted: '✓ Harga terendah rahasia terkunci',
  buyerCommitted: '✓ Budget tertinggi rahasia terkunci — escrow terkunci',
  sellerWaiting: 'Menunggu harga terendah rahasia…',
  buyerWaiting: 'Menunggu budget tertinggi rahasia…',
  lockedNote:
    'Tersimpan on-chain sebagai ciphertext. Tidak ada yang bisa membacanya — bukan pihak lawan, bukan kami, bukan validator.',
  copyLink: 'Salin link untuk pihak lawan',
  copied: 'Tersalin ✓',
  connectToResolve: 'Hubungkan wallet untuk memutuskan',
  resolveBtn: 'Putuskan — buka deal & harga saja',
  resolving: 'Memutuskan…',
  yourMin: 'Harga terendah rahasiamu (USD)',
  yourMax: 'Budget tertinggi rahasiamu (USD)',
  commitMin: 'Enkripsi & kunci harga terendahku',
  commitMax: 'Siapkan escrow, enkripsi & kunci budget tertinggiku',
  cancelBtn: 'Batalkan negosiasi',
  cancelExpiredBtn: 'Batalkan negosiasi kedaluwarsa (kembalikan escrow pembeli)',
  revealResult: 'Buka hasil',
  decrypting: 'Mendekripsi hasil publik lewat relayer Zama…',
  noDealText:
    'Budget tertinggi pembeli di bawah harga terendah penjual. Kedua angka tidak dibuka — bahkan sekarang pun tidak.',
  resultNote:
    'Harga finalnya titik acak antara kedua batas rahasia (25–75% dari selisih), dihitung dari angka terenkripsi. Karena split-nya acak, tidak ada pihak yang bisa menghitung balik batas lawannya. Kedua batas tetap terenkripsi selamanya — cuma hasil ini yang pernah bisa didekripsi.',
};

export const STRINGS: Record<Lang, Strings> = { en, id };

export function loadLang(): Lang {
  try {
    return localStorage.getItem('sepakat-lang') === 'id' ? 'id' : 'en';
  } catch {
    return 'en';
  }
}

export function saveLang(lang: Lang) {
  try {
    localStorage.setItem('sepakat-lang', lang);
  } catch {
    /* private mode — toggle just won't persist */
  }
}
