export type Lang = 'en' | 'id';

const en = {
  connectWallet: 'Connect wallet',
  switchNetwork: 'Switch to BSC testnet',
  noWallet:
    'Just looking? No wallet needed — try the simulator below, or open any negotiation link to watch. A wallet is only needed when you want to seal a limit yourself.',
  heroA: 'Negotiate without revealing ',
  heroB: 'your limit',
  tagline:
    'Both sides seal their secret limit. Sepakat works out whether a deal exists and picks a fair price — without either side ever seeing the other’s number. Only the answer comes out: deal, and at what price.',
  step1t: 'Seller seals a minimum',
  step1p:
    'The lowest acceptable price is sealed in the seller’s browser and locked in — together with a public bond the seller posts as skin in the game.',
  step2t: 'Buyer seals a maximum',
  step2p:
    'The buyer’s budget gets the same treatment, and that amount is locked safely until the result. Neither side — nor anyone watching — can read either number.',
  step3t: 'Only the deal is revealed',
  step3p:
    'Sepakat compares the sealed numbers and picks a randomized price inside the overlap. Limits stay sealed forever.',
  simTitle: 'Try it — no wallet needed',
  simSub:
    'Move both secret limits, then seal them. This quick simulation uses the exact same logic as the real thing — where both numbers stay sealed, so neither side ever sees the other’s limit.',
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
    'You are the seller. Name the buyer’s wallet, set your bond, share the link, and each of you commits one secret number. One shot, and the same pair must wait 7 days after a negotiation closes — so nobody can binary-search the other’s limit across rounds.',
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
    'Sealed and locked in. Nobody — not the other side, not us — can read it.',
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
  decrypting: 'Revealing the public result…',
  noDealText:
    'The buyer’s maximum was below the seller’s minimum. Neither number was revealed — not even now.',
  resultNote:
    'The final price is a randomized point between the two secret limits (25–75% of the gap), computed on encrypted numbers. Because the split is random, neither side can work backwards to the other’s limit. Both limits stay encrypted forever — only this result was ever decryptable.',
  startBond: 'Your seller bond (USD, public)',
  startBondHint:
    'Locked in escrow when you commit your minimum, returned on every honest outcome (deal, no-deal, expiry). You forfeit it to the buyer only if you cancel after the buyer has locked their escrow. The amount is public so the buyer can judge your skin in the game before committing.',
  pairBusy:
    'You already have an open negotiation with this buyer. One negotiation per pair at a time — finish or cancel that one first.',
  pairCooldown:
    'Anti-probing guard: you negotiated with this buyer recently, so this pair can negotiate again on {date}. The 7-day wait stops limit-probing across rounds.',
  bondLabel: 'Seller bond',
  bondPostedYes: '✓ Bond posted — the full amount is locked in escrow.',
  bondPostedNo:
    '✗ Bond NOT posted — the seller’s bond did not actually move. Do not commit your maximum against this negotiation.',
  bondChecking: 'Checking on-chain whether the seller’s bond really posted…',
  bondWaitingSeller:
    'The seller commits first — secret minimum plus bond. You can commit your maximum once their bond is verified on-chain, so you never lock funds against a seller who posted nothing.',
  cancelForfeit:
    'Warning: the buyer has already locked their escrow. Cancelling now forfeits your ${bond} bond to the buyer, and their escrow is refunded in full.',

  docTitle: 'Sepakat — Negotiate without revealing your limit',
  langLabel: 'Language',
  dealVerdict: 'DEAL',
  noDealVerdict: 'NO DEAL',
  expiryLabel: 'Expiry',
  readOnlyNote:
    'You are viewing read-only. Connect the seller or buyer wallet to seal a secret limit.',
  minHint:
    'The lowest you will accept. Sealed in your browser before anything is sent — the other side never sees it, even after the deal. One shot: once committed, it cannot be changed.',
  maxHint:
    'The most you will pay. Sealed in your browser before anything is sent — the other side never sees it, even after the deal. One shot: once committed, it cannot be changed.',
  prepTitle: 'Before you commit: locking funds safely',
  prepSeller:
    'Your ${bond} bond is locked safely when you commit your minimum. It returns to you on deal, no-deal, or expiry — you forfeit it to the buyer only if you cancel after the buyer has locked their funds.',
  prepBuyer:
    'Your maximum is locked safely when you commit, so the seller knows the money is real. On deal, the seller is paid the final price and you are refunded the rest; on no-deal you are refunded in full.',
  prepUses:
    'This uses testnet mock dollars with no real value. Four wallet confirmations run first, in order — if any fails, nothing is committed:',
  prepMintSeller: 'Mint ${bond} of mock dollars to your wallet',
  prepMintBuyer: 'Mint {amount} of mock dollars to your wallet',
  prepApprove: 'Approve the confidential wrapper to pull them',
  prepWrap: 'Wrap them into confidential mock dollars (balance stays sealed)',
  prepOperatorSeller: 'Authorize Sepakat to pull the bond at commit',
  prepOperatorBuyer: 'Authorize Sepakat to pull the locked funds at commit',
  prepConfirm: ' — confirm in wallet…',
  prepWarn:
    '⚠ One honest warning: the authorization in step 4 is all-or-nothing while it lasts, because this token type has no amount allowance. It is time-bounded to 1 hour and then expires on its own; Sepakat only ever pulls the amount you commit, at commit time. This is testnet mock money, but understand the trust assumption before confirming.',
  sealingBusy:
    'Sealing your limit — it never leaves your browser in plain form.',
  sealingHint:
    'First time can take a while (sealing material downloads once, then it is cached in this browser).',
  lastSeal: 'Last sealing took {secs}s in this browser.',
  preparing: 'Preparing — confirm each step…',
  encryptingBtn: 'Sealing…',
  confirmWallet: 'Confirm in wallet…',
  cancelling: 'Cancelling…',
  limitIn:
    'Your limit is in. Share the link above — once the other side commits, anyone can resolve and only the deal price is revealed.',
  bothIn:
    'Both limits are sealed. Resolving works out the deal on the sealed numbers and reveals only deal / no-deal and the final price.',
  expiredText:
    'This negotiation has expired unresolved, so it can no longer be committed to or resolved. Anyone can cancel it now — cancelling refunds the buyer’s locked funds and returns the seller’s bond in full. Until someone cancels, the funds stay locked.',
  cancelExpiredHint:
    'After expiry anyone can cancel; the buyer gets their funds back in full and the seller’s bond returns.',
  cancelHint:
    'Cancelling before the buyer commits returns your bond in full. After expiry, anyone can cancel.',
  connectToCancel: 'Connect wallet to cancel & refund',
  txTitle: 'Your transactions (BSC testnet)',
  createdNote:
    'created — {link}. Now commit your secret minimum and bond above, then send the link to the buyer.',
  viewTx: 'view transaction',
  why1t: 'Sealed before sending.',
  why1p:
    'Your limit is sealed in your browser, bound to this negotiation and your wallet. The plain number never leaves your device. (Under the hood: Zama FHE encryption.)',
  why2t: 'Computed while sealed.',
  why2p:
    'Sepakat compares the sealed numbers — is the buyer’s maximum at least the seller’s minimum? — and computes the price without ever unsealing either limit. Nobody is granted the right to unseal them, ever.',
  why3t: 'Randomized split, not midpoint.',
  why3p:
    'The price lands at a secret random point between 25% and 75% of the overlap, so neither side can back-compute the other’s limit from the result.',
  why4t: 'One shot.',
  why4p:
    'Each side commits once and the negotiation resolves once — repeated rounds would let a party probe the other’s limit, so Sepakat does not allow them.',
  why5t: 'Anti-probing pair guard.',
  why5p:
    'The same seller–buyer pair can run only one negotiation at a time, then must wait 7 days after it closes. Probing a limit across rounds becomes slow and publicly visible. (Honest limit: fresh sybil wallets are fresh pairs — the guard raises the cost, it does not make probing impossible.)',
  why6t: 'Seller bond.',
  why6p:
    'The seller locks a public bond with their minimum, before the buyer locks anything. It returns on every honest outcome and is forfeited to the buyer only if the seller cancels after the buyer has locked their funds.',
  footerBuilt:
    'Built on BNB Chain testnet with Zama Protocol FHE. Contract:',
  footerTestnet:
    'Testnet only — locked funds use mock dollars with no real value; no real funds ever move.',
  negLabel: 'Negotiation',
  proofTitle: 'Sepakat live proof deal',
  readingChain: 'Reading from BSC testnet…',
  loadError:
    'Could not read negotiation #{id} from BSC testnet. It may not exist yet, or the network is unreachable. Try refreshing in a moment.',
  decryptError:
    'The public result could not be revealed just now. Nothing is lost — press Reveal result to try again.',
  prepError:
    'Locking funds stopped at the “{step}” step, so nothing was committed and the negotiation is untouched. Fix the issue and try again.',
  priceAboveZero: 'Enter a price above $0.',
  errRejected: 'Request cancelled in your wallet. Nothing was sent.',
  errInsufficient:
    'Not enough testnet funds for gas. Top up the wallet with testnet BNB, then try again.',
  errNetwork: 'Network hiccup reaching BSC testnet. Check your connection and try again.',
  errGeneric: 'Something went wrong and nothing was sent. Please try again.',
  escrowExplain:
    'Escrow, in plain words: the buyer’s money is held by the contract — not by the seller, not by us — and only moves when the deal is decided.',
  bondExplain:
    'Bond, in plain words: the seller’s good-faith deposit, locked by the contract and returned on every honest outcome.',
  validConnectFirst: 'Connect your wallet first — you are the seller.',
  validBuyerAddr: 'That buyer address does not look valid.',
  validBuyerDiff:
    'Buyer must be a different wallet than yours. Negotiation needs two sides.',
  validTitle: 'Give the negotiation a title, e.g. “Used MacBook Pro 14”.',
  validExpiry: 'Expiry must be at least 1 hour.',
  validBond: 'Set a seller bond above $0 — it is your skin in the game.',
  txCreated: 'Created negotiation',
  txMinted: 'Minted testnet mock dollars',
  txApproved: 'Approved the confidential wrapper',
  txWrapped: 'Wrapped into confidential mock dollars',
  txOperator: 'Authorized Sepakat to lock funds (1 hour)',
  txSellerCommit: 'Seller committed secret minimum',
  txBuyerCommit: 'Buyer committed secret maximum',
  txResolved: 'Resolved on sealed numbers',
  shareLinkLabel: 'Shareable link',
};

export type Strings = typeof en;

const id: Strings = {
  connectWallet: 'Hubungkan wallet',
  switchNetwork: 'Pindah ke BSC testnet',
  noWallet:
    'Cuma lihat-lihat? Tidak perlu wallet — coba simulator di bawah, atau buka link negosiasi mana pun untuk menonton. Wallet hanya dibutuhkan saat kamu mau menyegel batas hargamu sendiri.',
  heroA: 'Nego tanpa membuka ',
  heroB: 'batas hargamu',
  tagline:
    'Kedua pihak menyegel batas rahasia masing-masing. Sepakat menentukan apakah deal ada dan memilih harga yang adil — tanpa ada pihak yang melihat angka lawannya. Yang keluar cuma jawabannya: deal, dan di harga berapa.',
  step1t: 'Penjual menyegel harga terendah',
  step1p:
    'Harga terendah yang masih diterima disegel di browser penjual dan dikunci — bersama jaminan publik yang dipasang penjual sebagai bukti keseriusan.',
  step2t: 'Pembeli menyegel budget tertinggi',
  step2p:
    'Budget pembeli diperlakukan sama, dan jumlah itu dikunci dengan aman sampai hasil keluar. Tidak ada pihak — termasuk yang memantau — yang bisa membaca kedua angka itu.',
  step3t: 'Cuma hasil deal yang dibuka',
  step3p:
    'Sepakat membandingkan angka yang tersegel dan memilih harga acak di dalam irisan keduanya. Batas harga tetap tersegel selamanya.',
  simTitle: 'Coba dulu — tanpa wallet',
  simSub:
    'Geser kedua batas rahasia, lalu segel. Simulasi cepat ini memakai logika yang persis sama dengan aslinya — di mana kedua angka tetap tersegel, jadi tidak ada pihak yang melihat batas lawannya.',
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
    'Kamu penjualnya. Isi wallet pembeli, tentukan jaminanmu, bagikan link-nya, dan masing-masing mengunci satu angka rahasia. Sekali tembak, dan pasangan yang sama harus menunggu 7 hari setelah negosiasi selesai — jadi tidak ada yang bisa menebak batas lawan lewat ronde berulang.',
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
    'Tersegel dan terkunci. Tidak ada yang bisa membacanya — bukan pihak lawan, bukan kami.',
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
  decrypting: 'Membuka hasil publik…',
  noDealText:
    'Budget tertinggi pembeli di bawah harga terendah penjual. Kedua angka tidak dibuka — bahkan sekarang pun tidak.',
  resultNote:
    'Harga finalnya titik acak antara kedua batas rahasia (25–75% dari selisih), dihitung dari angka terenkripsi. Karena split-nya acak, tidak ada pihak yang bisa menghitung balik batas lawannya. Kedua batas tetap terenkripsi selamanya — cuma hasil ini yang pernah bisa didekripsi.',
  startBond: 'Jaminan penjualmu (USD, publik)',
  startBondHint:
    'Dikunci di escrow saat kamu mengunci harga terendahmu, dan kembali pada setiap hasil yang jujur (deal, tidak deal, kedaluwarsa). Jaminan hangus ke pembeli hanya jika kamu membatalkan setelah pembeli mengunci escrow-nya. Jumlahnya publik supaya pembeli bisa menilai keseriusanmu sebelum ikut mengunci dana.',
  pairBusy:
    'Kamu sudah punya negosiasi terbuka dengan pembeli ini. Satu negosiasi per pasangan dalam satu waktu — selesaikan atau batalkan yang itu dulu.',
  pairCooldown:
    'Penjaga anti-pancingan: kamu baru saja bernegosiasi dengan pembeli ini, jadi pasangan ini bisa bernegosiasi lagi pada {date}. Jeda 7 hari menghentikan penebakan batas harga lewat ronde berulang.',
  bondLabel: 'Jaminan penjual',
  bondPostedYes: '✓ Jaminan terpasang — jumlah penuhnya terkunci di escrow.',
  bondPostedNo:
    '✗ Jaminan TIDAK terpasang — jaminan penjual sebenarnya tidak berpindah. Jangan kunci budget tertinggimu di negosiasi ini.',
  bondChecking: 'Mengecek on-chain apakah jaminan penjual benar-benar terpasang…',
  bondWaitingSeller:
    'Penjual mengunci duluan — harga terendah rahasia plus jaminan. Kamu bisa mengunci budget tertinggimu setelah jaminannya terverifikasi on-chain, jadi kamu tidak pernah mengunci dana melawan penjual yang tidak memasang apa-apa.',
  cancelForfeit:
    'Peringatan: pembeli sudah mengunci escrow-nya. Membatalkan sekarang membuat jaminanmu sebesar ${bond} hangus ke pembeli, dan escrow mereka dikembalikan penuh.',

  docTitle: 'Sepakat — Nego tanpa membuka batas hargamu',
  langLabel: 'Bahasa',
  dealVerdict: 'DEAL',
  noDealVerdict: 'TIDAK DEAL',
  expiryLabel: 'Kedaluwarsa',
  readOnlyNote:
    'Kamu melihat saja. Hubungkan wallet penjual atau pembeli untuk menyegel batas rahasia.',
  minHint:
    'Harga terendah yang masih kamu terima. Disegel di browser kamu sebelum apa pun terkirim — pihak lawan tidak pernah melihatnya, bahkan setelah deal. Sekali tembak: setelah dikunci, tidak bisa diubah.',
  maxHint:
    'Budget tertinggi yang mau kamu bayar. Disegel di browser kamu sebelum apa pun terkirim — pihak lawan tidak pernah melihatnya, bahkan setelah deal. Sekali tembak: setelah dikunci, tidak bisa diubah.',
  prepTitle: 'Sebelum mengunci: mengunci dana dengan aman',
  prepSeller:
    'Jaminanmu sebesar ${bond} dikunci dengan aman saat kamu mengunci harga terendahmu. Jaminan kembali padamu saat deal, tidak deal, atau kedaluwarsa — hangus ke pembeli hanya jika kamu membatalkan setelah pembeli mengunci dananya.',
  prepBuyer:
    'Budget tertinggimu dikunci dengan aman saat kamu mengunci, jadi penjual tahu uangnya nyata. Saat deal, penjual dibayar harga final dan sisanya kembali padamu; saat tidak deal, semuanya kembali penuh.',
  prepUses:
    'Ini memakai dollar mock testnet tanpa nilai nyata. Empat konfirmasi wallet berjalan duluan, berurutan — kalau ada yang gagal, tidak ada yang terkunci:',
  prepMintSeller: 'Cetak dollar mock sebesar ${bond} ke wallet kamu',
  prepMintBuyer: 'Cetak dollar mock sebesar {amount} ke wallet kamu',
  prepApprove: 'Setujui pembungkus rahasia untuk menariknya',
  prepWrap: 'Bungkus menjadi dollar mock rahasia (saldo tetap tersegel)',
  prepOperatorSeller: 'Izinkan Sepakat menarik jaminan saat penguncian',
  prepOperatorBuyer: 'Izinkan Sepakat menarik dana terkunci saat penguncian',
  prepConfirm: ' — konfirmasi di wallet…',
  prepWarn:
    '⚠ Satu peringatan jujur: izin di langkah 4 berlaku menyeluruh selama masa berlakunya, karena jenis token ini tidak punya batas jumlah. Izinnya dibatasi 1 jam lalu kedaluwarsa sendiri; Sepakat hanya menarik jumlah yang kamu kunci, pada saat penguncian. Ini uang mock testnet, tapi pahami asumsi kepercayaannya sebelum konfirmasi.',
  sealingBusy:
    'Menyegel batasmu — angka aslinya tidak pernah keluar dari browser kamu.',
  sealingHint:
    'Pertama kali bisa agak lama (bahan penyegelan diunduh sekali, lalu tersimpan di browser ini).',
  lastSeal: 'Penyegelan terakhir butuh {secs} detik di browser ini.',
  preparing: 'Menyiapkan — konfirmasi setiap langkah…',
  encryptingBtn: 'Menyegel…',
  confirmWallet: 'Konfirmasi di wallet…',
  cancelling: 'Membatalkan…',
  limitIn:
    'Batasmu sudah masuk. Bagikan link di atas — setelah pihak lawan mengunci, siapa pun bisa memutuskan dan yang dibuka cuma harga deal-nya.',
  bothIn:
    'Kedua batas sudah tersegel. Memutuskan akan menghitung deal dari angka yang tersegel dan membuka cuma hasil deal / tidak deal dan harga finalnya.',
  expiredText:
    'Negosiasi ini kedaluwarsa tanpa keputusan, jadi tidak bisa lagi dikunci atau diputuskan. Siapa pun bisa membatalkannya sekarang — pembatalan mengembalikan dana terkunci pembeli dan jaminan penjual secara penuh. Sampai ada yang membatalkan, dananya tetap terkunci.',
  cancelExpiredHint:
    'Setelah kedaluwarsa siapa pun bisa membatalkan; pembeli menerima dananya kembali penuh dan jaminan penjual kembali.',
  cancelHint:
    'Membatalkan sebelum pembeli mengunci akan mengembalikan jaminanmu penuh. Setelah kedaluwarsa, siapa pun bisa membatalkan.',
  connectToCancel: 'Hubungkan wallet untuk membatalkan & mengembalikan dana',
  txTitle: 'Transaksimu (BSC testnet)',
  createdNote:
    'dibuat — {link}. Sekarang kunci harga terendah rahasia dan jaminanmu di atas, lalu kirim link-nya ke pembeli.',
  viewTx: 'lihat transaksi',
  why1t: 'Disegel sebelum terkirim.',
  why1p:
    'Batasmu disegel di browser kamu, terikat ke negosiasi ini dan wallet kamu. Angka aslinya tidak pernah keluar dari perangkatmu. (Di balik layar: enkripsi Zama FHE.)',
  why2t: 'Dihitung dalam keadaan tersegel.',
  why2p:
    'Sepakat membandingkan angka yang tersegel — apakah budget tertinggi pembeli mencapai harga terendah penjual? — dan menghitung harganya tanpa pernah membuka kedua batas itu. Tidak ada yang diberi hak membukanya, selamanya.',
  why3t: 'Split acak, bukan titik tengah.',
  why3p:
    'Harganya mendarat di titik acak rahasia antara 25% dan 75% dari irisan, jadi tidak ada pihak yang bisa menghitung balik batas lawannya dari hasil.',
  why4t: 'Sekali tembak.',
  why4p:
    'Setiap pihak mengunci sekali dan negosiasi diputuskan sekali — ronde berulang akan membiarkan satu pihak menebak batas lawannya, jadi Sepakat tidak mengizinkannya.',
  why5t: 'Penjaga anti-pancingan pasangan.',
  why5p:
    'Pasangan penjual–pembeli yang sama hanya bisa menjalankan satu negosiasi dalam satu waktu, lalu harus menunggu 7 hari setelah selesai. Menebak batas lewat ronde berulang jadi lambat dan terlihat publik. (Batas jujurnya: wallet sybil baru adalah pasangan baru — penjaga ini menaikkan biayanya, bukan membuat penebakan mustahil.)',
  why6t: 'Jaminan penjual.',
  why6p:
    'Penjual mengunci jaminan publik bersama harga terendahnya, sebelum pembeli mengunci apa pun. Jaminan kembali pada setiap hasil yang jujur dan hangus ke pembeli hanya jika penjual membatalkan setelah pembeli mengunci dananya.',
  footerBuilt:
    'Dibangun di BNB Chain testnet dengan Zama Protocol FHE. Kontrak:',
  footerTestnet:
    'Khusus testnet — dana terkunci memakai dollar mock tanpa nilai nyata; tidak ada dana asli yang bergerak.',
  negLabel: 'Negosiasi',
  proofTitle: 'Bukti deal live Sepakat',
  readingChain: 'Membaca dari BSC testnet…',
  loadError:
    'Negosiasi #{id} tidak bisa dibaca dari BSC testnet. Mungkin belum ada, atau jaringannya tidak terjangkau. Coba refresh sebentar lagi.',
  decryptError:
    'Hasil publiknya belum bisa dibuka sekarang. Tidak ada yang hilang — tekan Buka hasil untuk mencoba lagi.',
  prepError:
    'Penguncian dana berhenti di langkah “{step}”, jadi tidak ada yang terkunci dan negosiasinya tidak tersentuh. Perbaiki masalahnya lalu coba lagi.',
  priceAboveZero: 'Masukkan harga di atas $0.',
  errRejected: 'Permintaan dibatalkan di wallet. Tidak ada yang terkirim.',
  errInsufficient:
    'Dana testnet untuk gas tidak cukup. Isi wallet dengan BNB testnet, lalu coba lagi.',
  errNetwork: 'Jaringan ke BSC testnet tersendat. Periksa koneksimu lalu coba lagi.',
  errGeneric: 'Ada yang salah dan tidak ada yang terkirim. Silakan coba lagi.',
  escrowExplain:
    'Escrow, bahasa awamnya: uang pembeli dipegang kontrak — bukan penjual, bukan kami — dan hanya bergerak saat deal diputuskan.',
  bondExplain:
    'Bond (jaminan), bahasa awamnya: deposit keseriusan penjual, dikunci kontrak dan kembali pada setiap hasil yang jujur.',
  validConnectFirst: 'Hubungkan wallet kamu dulu — kamu penjualnya.',
  validBuyerAddr: 'Alamat pembeli itu kelihatannya tidak valid.',
  validBuyerDiff:
    'Pembeli harus wallet yang berbeda dari wallet kamu. Negosiasi butuh dua pihak.',
  validTitle: 'Beri judul negosiasinya, mis. “MacBook Pro 14 bekas”.',
  validExpiry: 'Kedaluwarsa minimal 1 jam.',
  validBond: 'Tentukan jaminan penjual di atas $0 — itu bukti keseriusanmu.',
  txCreated: 'Negosiasi dibuat',
  txMinted: 'Dollar mock testnet dicetak',
  txApproved: 'Pembungkus rahasia disetujui',
  txWrapped: 'Dibungkus menjadi dollar mock rahasia',
  txOperator: 'Sepakat diizinkan mengunci dana (1 jam)',
  txSellerCommit: 'Penjual mengunci harga terendah rahasia',
  txBuyerCommit: 'Pembeli mengunci budget tertinggi rahasia',
  txResolved: 'Diputuskan dari angka tersegel',
  shareLinkLabel: 'Link yang bisa dibagikan',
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
