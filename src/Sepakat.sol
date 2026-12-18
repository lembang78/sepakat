// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "./IERC7984.sol";

/// @title Sepakat — confidential 1v1 negotiation
/// @notice A seller and a buyer negotiate a price without revealing their
/// limits. The seller commits an encrypted minimum price, the buyer commits
/// an encrypted maximum budget and escrows that amount in a confidential
/// ERC-7984 token (cUSDCMock on BSC testnet). On resolve, the contract
/// computes deal/no-deal homomorphically. If there is a deal, the final
/// price is an encrypted randomized split point in the 25%-75% band between
/// the two limits — deliberately NOT the midpoint, so neither side can
/// back-compute the other's limit from the revealed price.
/// @dev Privacy / ACL design:
/// - `sellerMin`, `buyerMax` and `escrowed` handles are granted ACL allowance
///   to this contract only (`FHE.allowThis`). They are never allowed to the
///   seller, the buyer, or the public, and are never made publicly
///   decryptable. The only transient allowances are to the token contract,
///   for the duration of a single transfer call.
/// - Only `deal` (ebool) and `finalPrice` (euint64, select-to-zero on
///   no-deal) become publicly decryptable, and only at resolve.
/// - One-shot: each side commits at most once and resolve runs at most once,
///   so deal/no-deal answers cannot be used to binary-search a limit.
/// @dev V2 product binding:
/// - Anti-probing pair guard: an ordered (seller, buyer) pair may have at
///   most one unresolved negotiation, and after one closes the same pair
///   must wait `PAIR_COOLDOWN` (7 days) before creating another. One-shot
///   per negotiation stops binary search inside a round; the pair guard
///   makes probing across rounds slow and publicly visible. It cannot stop
///   sybil wallets — a fresh address is a fresh pair — so it raises the
///   cost/visibility of probing, it does not make it impossible.
/// - Seller bond: the seller escrows a public `sellerBond` amount of the
///   settlement token when committing their minimum, and the seller must
///   commit (bond first) before the buyer may lock escrow. The bond returns
///   to the seller on every honest outcome (deal, no-deal, expiry, cancel
///   before the buyer commits). It is forfeited to the buyer in exactly one
///   contract-verifiable case: the seller cancels after the buyer has
///   locked escrow, i.e. backing out once the counterparty is committed.
///   Off-chain delivery cannot be judged on-chain, so no delivery slashing
///   is claimed; asset-side delivery escrow is future work.
/// - `bondPosted` (whether the full bond actually moved) is publicly
///   decryptable so the buyer/UI can verify the bond before committing;
///   ERC-7984 transfers do not revert on insufficient balance, so without
///   this flag a seller could fake a bond from an empty wallet.
/// @dev Escrow design (ERC-7984):
/// - At `commitBuyerMax` the contract pulls the buyer's encrypted maximum
///   into escrow via `confidentialTransferFrom`. The buyer must first call
///   `token.setOperator(address(this), until)` (time-bounded operator
///   authorization; ERC-7984 has no amount allowance).
/// - ERC-7984 transfers do not revert on insufficient balance; they return
///   the amount actually transferred (all-or-nothing in the reference
///   implementation). Sepakat therefore treats the *actually escrowed*
///   amount as the buyer's effective maximum: deal and price are computed
///   from `escrowed`, never from the requested `buyerMax`. A buyer who
///   escrows less than their stated maximum cannot fake a deal, and the
///   seller can never be owed more than the escrow holds.
/// - At resolve: on a deal the seller receives `finalPrice` and the buyer is
///   refunded `escrowed - finalPrice`; on no-deal the buyer is refunded the
///   full escrow. On cancel/expire the full escrow is refunded to the buyer.
/// @dev Prices are euint64 micro-USD (6 decimals, matching cUSDCMock).
/// Committed limits are clamped to `MAX_PRICE` (1e15 micro-USD = $1B, well
/// below 2^53) so `(max - min) * r` with r < 768 cannot overflow euint64.
contract Sepakat is ZamaBscConfig {
    /// @notice Negotiation lifecycle. 0 = Open, 1 = Resolved, 2 = Cancelled.
    enum Status {
        Open,
        Resolved,
        Cancelled
    }

    /// @notice Hard cap for committed limits, in micro-USD ($1B). Limits
    /// above this are clamped homomorphically at commit time.
    uint64 public constant MAX_PRICE = 1_000_000_000_000_000;

    /// @notice Cooldown before the same ordered (seller, buyer) pair may
    /// create another negotiation after one closes. 7 days: long enough
    /// that probing a limit across rounds takes weeks and is visible
    /// on-chain, short enough for honest repeat trading partners.
    uint64 public constant PAIR_COOLDOWN = 7 days;

    /// @notice The ERC-7984 settlement token (cUSDCMock on BSC testnet).
    /// Zero address disables escrow (negotiation-only mode): the buyer's
    /// committed maximum is then taken at face value with no funds locked.
    IERC7984 public immutable token;

    struct Negotiation {
        address seller;
        address buyer;
        string title;
        uint64 expiry;
        Status status;
        bool sellerCommitted;
        bool buyerCommitted;
        euint64 sellerMin; // encrypted, contract-only ACL
        euint64 buyerMax; // encrypted, contract-only ACL (requested maximum)
        euint64 escrowed; // encrypted, contract-only ACL (actually escrowed)
        ebool deal; // publicly decryptable after resolve
        euint64 finalPrice; // publicly decryptable after resolve, 0 on no-deal
        uint64 sellerBond; // public bond amount, micro-USD (0 = escrow off)
        euint64 bondEscrowed; // encrypted, contract-only ACL (actually posted)
        ebool bondPosted; // publicly decryptable after seller commit
    }

    mapping(uint256 id => Negotiation) private _negotiations;
    uint256 private _count;

    /// @dev Ordered pair registry: keccak256(seller, buyer) -> active
    /// negotiation id + 1 (0 = none active), and last close timestamp.
    mapping(bytes32 pairKey => uint256 activeIdPlusOne) private _pairActive;
    mapping(bytes32 pairKey => uint64 lastClosedAt) private _pairLastClosedAt;

    /// @notice A negotiation was created by `seller` for `buyer`.
    event NegotiationCreated(
        uint256 indexed id, address indexed seller, address indexed buyer, string title, uint64 expiry
    );
    /// @notice The seller committed their encrypted minimum price.
    event SellerCommitted(uint256 indexed id);
    /// @notice The buyer committed their encrypted maximum budget (and escrow).
    event BuyerCommitted(uint256 indexed id);
    /// @notice The negotiation was resolved; deal + final price are now
    /// publicly decryptable and escrow has been settled.
    event Resolved(uint256 indexed id);
    /// @notice The negotiation was cancelled; any escrow was refunded.
    event Cancelled(uint256 indexed id);
    /// @notice The seller backed out after the buyer locked escrow; the
    /// seller bond was forfeited to the buyer as compensation.
    event BondSlashed(uint256 indexed id, address indexed seller, address indexed buyer, uint64 bond);
    /// @notice A pair's negotiation closed; the pair cannot create another
    /// until `cooldownUntil` (anti-probing guard).
    event PairCooldownStarted(address indexed seller, address indexed buyer, uint64 cooldownUntil);

    error InvalidBuyer();
    error InvalidExpiry();
    error TitleTooLong();
    error NotFound();
    error NotOpen();
    error NotSeller();
    error NotBuyer();
    error AlreadyCommitted();
    error NotBothCommitted();
    error Expired();
    error CancelNotAllowed();
    error PairBusy();
    error PairCooldown(uint64 cooldownUntil);
    error InvalidBond();
    error SellerNotCommitted();

    /// @param token_ ERC-7984 settlement token, or zero to disable escrow.
    constructor(address token_) {
        token = IERC7984(token_);
    }

    /// @notice Create a negotiation. The caller is the seller.
    /// @param buyer The only address allowed to commit a maximum budget.
    /// @param title Human-readable label (public, max 128 bytes).
    /// @param expiry Unix timestamp after which commits/resolve close and
    /// anyone may cancel (refunding escrow and bond).
    /// @param sellerBond Public bond amount (micro-USD) the seller escrows
    /// when committing their minimum. Must be > 0 when escrow is enabled,
    /// so the buyer can see the seller's skin in the game before locking
    /// funds; ignored (must be 0) in escrow-disabled mode.
    /// @return id The new negotiation id (0-based, sequential).
    /// @dev Anti-probing: reverts if this ordered (seller, buyer) pair
    /// already has an unresolved negotiation, or is inside the cooldown
    /// after its last one closed.
    function createNegotiation(address buyer, string calldata title, uint64 expiry, uint64 sellerBond)
        external
        returns (uint256 id)
    {
        if (buyer == address(0) || buyer == msg.sender) revert InvalidBuyer();
        if (expiry <= block.timestamp) revert InvalidExpiry();
        if (bytes(title).length > 128) revert TitleTooLong();
        if (address(token) != address(0)) {
            if (sellerBond == 0 || sellerBond > MAX_PRICE) revert InvalidBond();
        } else if (sellerBond != 0) {
            revert InvalidBond();
        }

        bytes32 key = _pairKey(msg.sender, buyer);
        if (_pairActive[key] != 0) revert PairBusy();
        uint64 lastClosed = _pairLastClosedAt[key];
        if (lastClosed != 0 && block.timestamp < uint256(lastClosed) + PAIR_COOLDOWN) {
            revert PairCooldown(lastClosed + PAIR_COOLDOWN);
        }

        id = _count++;
        Negotiation storage n = _negotiations[id];
        n.seller = msg.sender;
        n.buyer = buyer;
        n.title = title;
        n.expiry = expiry;
        n.status = Status.Open;
        n.sellerBond = sellerBond;
        _pairActive[key] = id + 1;

        emit NegotiationCreated(id, msg.sender, buyer, title, expiry);
    }

    /// @notice Anti-probing registry state for an ordered (seller, buyer)
    /// pair: whether a negotiation is currently unresolved, and the
    /// timestamp until which creating another is blocked by cooldown
    /// (0 if no cooldown applies).
    function pairStatus(address seller, address buyer) external view returns (bool active, uint64 cooldownUntil) {
        bytes32 key = _pairKey(seller, buyer);
        active = _pairActive[key] != 0;
        uint64 lastClosed = _pairLastClosedAt[key];
        if (lastClosed != 0 && block.timestamp < uint256(lastClosed) + PAIR_COOLDOWN) {
            cooldownUntil = lastClosed + PAIR_COOLDOWN;
        }
    }

    function _pairKey(address seller, address buyer) private pure returns (bytes32) {
        return keccak256(abi.encode(seller, buyer));
    }

    /// @dev Close the pair registry entry for a finished negotiation and
    /// start the anti-probing cooldown. `closedAt` is the expiry time for
    /// expiry-cancels (the negotiation effectively ended then, and no
    /// deal information was revealed), otherwise the current time.
    function _closePair(Negotiation storage n, uint64 closedAt) private {
        bytes32 key = _pairKey(n.seller, n.buyer);
        _pairActive[key] = 0;
        _pairLastClosedAt[key] = closedAt;
        emit PairCooldownStarted(n.seller, n.buyer, closedAt + PAIR_COOLDOWN);
    }

    /// @notice Commit the seller's encrypted minimum price (one-shot) and
    /// escrow the seller bond. The seller commits first; the buyer may only
    /// commit after this, so the buyer never locks funds against a seller
    /// who has posted nothing.
    /// @param id Negotiation id.
    /// @param encMin External encrypted minimum, micro-USD, bound to this
    /// contract and the seller by the input proof.
    /// @param inputProof FHE input proof for `encMin`.
    function commitSellerMin(uint256 id, externalEuint64 encMin, bytes calldata inputProof) external {
        Negotiation storage n = _openNegotiation(id);
        if (msg.sender != n.seller) revert NotSeller();
        if (n.sellerCommitted) revert AlreadyCommitted();
        if (block.timestamp >= n.expiry) revert Expired();

        euint64 minPrice = FHE.min(FHE.fromExternal(encMin, inputProof), MAX_PRICE);
        FHE.allowThis(minPrice);
        n.sellerMin = minPrice;

        if (address(token) != address(0)) {
            // Escrow the seller bond. The amount is public, but the token
            // transfer is encrypted and does not revert on insufficient
            // balance, so publish whether the full bond actually moved —
            // the buyer verifies this before locking their own escrow.
            // Seller must have called token.setOperator(address(this), until).
            euint64 bondAmount = FHE.asEuint64(n.sellerBond);
            FHE.allowTransient(bondAmount, address(token));
            euint64 transferred = token.confidentialTransferFrom(msg.sender, address(this), bondAmount);
            FHE.allowThis(transferred);
            n.bondEscrowed = transferred;
            ebool posted = FHE.eq(transferred, bondAmount);
            FHE.allowThis(posted);
            FHE.makePubliclyDecryptable(posted);
            n.bondPosted = posted;
        }
        n.sellerCommitted = true;

        emit SellerCommitted(id);
    }

    /// @notice Commit the buyer's encrypted maximum budget (one-shot) and
    /// escrow that amount in the settlement token.
    /// @dev If escrow is enabled the buyer must have called
    /// `token.setOperator(address(this), until)` beforehand, with `until`
    /// covering this call. If the buyer's confidential balance is below the
    /// committed maximum, ERC-7984 transfers less (0 in the reference
    /// implementation); the actually-transferred amount becomes the
    /// effective maximum at resolve, so an under-funded escrow can never
    /// produce a deal the escrow cannot pay for.
    /// @param id Negotiation id.
    /// @param encMax External encrypted maximum, micro-USD, bound to this
    /// contract and the buyer by the input proof.
    /// @param inputProof FHE input proof for `encMax`.
    function commitBuyerMax(uint256 id, externalEuint64 encMax, bytes calldata inputProof) external {
        Negotiation storage n = _openNegotiation(id);
        if (msg.sender != n.buyer) revert NotBuyer();
        if (n.buyerCommitted) revert AlreadyCommitted();
        if (!n.sellerCommitted) revert SellerNotCommitted();
        if (block.timestamp >= n.expiry) revert Expired();

        euint64 maxPrice = FHE.min(FHE.fromExternal(encMax, inputProof), MAX_PRICE);
        FHE.allowThis(maxPrice);
        n.buyerMax = maxPrice;

        if (address(token) != address(0)) {
            // Pull the escrow. The token needs transient ACL allowance on
            // the amount handle; the returned handle is the amount that
            // actually moved.
            FHE.allowTransient(maxPrice, address(token));
            euint64 transferred = token.confidentialTransferFrom(msg.sender, address(this), maxPrice);
            FHE.allowThis(transferred);
            n.escrowed = transferred;
        } else {
            n.escrowed = maxPrice;
        }
        n.buyerCommitted = true;

        emit BuyerCommitted(id);
    }

    /// @notice Resolve a negotiation once both sides have committed.
    /// Computes deal = (effectiveMax >= sellerMin) where effectiveMax is the
    /// actually-escrowed amount. On a deal the final price is
    /// `sellerMin + (effectiveMax - sellerMin) * r / 1024` with encrypted
    /// r in [256, 768), i.e. a randomized point in the 25%-75% band. Only
    /// the deal flag and final price (0 on no-deal) become publicly
    /// decryptable. Escrow settles in the same transaction: seller receives
    /// the final price, buyer is refunded the remainder (full escrow on
    /// no-deal).
    /// @param id Negotiation id.
    function resolve(uint256 id) external {
        Negotiation storage n = _openNegotiation(id);
        if (!n.sellerCommitted || !n.buyerCommitted) revert NotBothCommitted();
        if (block.timestamp >= n.expiry) revert Expired();

        euint64 effectiveMax = n.escrowed;
        ebool deal = FHE.ge(effectiveMax, n.sellerMin);

        // Randomized split: r in [256, 768) => fraction r/1024 in [25%, 75%).
        euint64 r = FHE.add(FHE.randEuint64(uint64(512)), uint64(256));
        // Spread wraps on no-deal; the wrapped value is never revealed
        // because of the select-to-zero below, and settlement uses
        // finalPrice/refund which are exact in both branches.
        euint64 spread = FHE.sub(effectiveMax, n.sellerMin);
        euint64 offset = FHE.div(FHE.mul(spread, r), uint64(1024));
        euint64 price = FHE.add(n.sellerMin, offset);
        euint64 finalPrice = FHE.select(deal, price, FHE.asEuint64(uint64(0)));

        FHE.allowThis(deal);
        FHE.allowThis(finalPrice);
        FHE.makePubliclyDecryptable(deal);
        FHE.makePubliclyDecryptable(finalPrice);
        n.deal = deal;
        n.finalPrice = finalPrice;
        n.status = Status.Resolved;

        if (address(token) != address(0)) {
            // Seller gets finalPrice (0 on no-deal) plus their bond back —
            // deal and no-deal are both honest outcomes, never punished.
            // Buyer gets the rest of the escrow (full escrow on no-deal).
            euint64 refund = FHE.sub(n.escrowed, finalPrice);
            FHE.allowTransient(finalPrice, address(token));
            token.confidentialTransfer(n.seller, finalPrice);
            FHE.allowTransient(refund, address(token));
            token.confidentialTransfer(n.buyer, refund);
            FHE.allowTransient(n.bondEscrowed, address(token));
            token.confidentialTransfer(n.seller, n.bondEscrowed);
        }

        _closePair(n, uint64(block.timestamp));
        emit Resolved(id);
    }

    /// @notice Cancel an open negotiation.
    /// Rules:
    /// - Seller, before the buyer commits: free exit, bond returned.
    /// - Seller, after the buyer has locked escrow: allowed, but the bond
    ///   is forfeited to the buyer — backing out once the counterparty is
    ///   committed is the one verifiable breach the bond punishes. Buyer
    ///   escrow is refunded in full. (The seller cannot instead wait out
    ///   expiry to dodge this: anyone, including the buyer, may resolve
    ///   before expiry once both sides have committed.)
    /// - Anyone, after expiry: escrow refunded to buyer, bond returned to
    ///   seller (no deal information was revealed, nothing to punish).
    /// @param id Negotiation id.
    function cancel(uint256 id) external {
        Negotiation storage n = _openNegotiation(id);
        bool expired = block.timestamp >= n.expiry;
        bool sellerBackout = !expired && msg.sender == n.seller && n.buyerCommitted;
        if (!expired && msg.sender != n.seller) revert CancelNotAllowed();

        n.status = Status.Cancelled;

        if (address(token) != address(0)) {
            if (n.buyerCommitted) {
                FHE.allowTransient(n.escrowed, address(token));
                token.confidentialTransfer(n.buyer, n.escrowed);
            }
            if (n.sellerCommitted) {
                FHE.allowTransient(n.bondEscrowed, address(token));
                token.confidentialTransfer(sellerBackout ? n.buyer : n.seller, n.bondEscrowed);
            }
        }
        if (sellerBackout) emit BondSlashed(id, n.seller, n.buyer, n.sellerBond);

        _closePair(n, expired ? n.expiry : uint64(block.timestamp));
        emit Cancelled(id);
    }

    /// @notice Read a negotiation's public state.
    /// @dev `dealHandle` / `finalPriceHandle` are zero until resolve; after
    /// resolve they are publicly decryptable via the Zama relayer. The
    /// committed limits are never exposed, not even as handles.
    /// @param id Negotiation id.
    /// @return seller Seller address (creator).
    /// @return buyer Buyer address.
    /// @return title Human-readable label.
    /// @return expiry Unix expiry timestamp.
    /// @return status 0 = Open, 1 = Resolved, 2 = Cancelled.
    /// @return sellerCommitted Whether the seller has committed.
    /// @return buyerCommitted Whether the buyer has committed (and escrowed).
    /// @return dealHandle Encrypted deal flag handle (bytes32), 0 pre-resolve.
    /// @return finalPriceHandle Encrypted final price handle (bytes32), 0 pre-resolve.
    /// @return sellerBond Public bond amount in micro-USD.
    /// @return bondPostedHandle Publicly decryptable bond-posted flag
    /// handle, 0 until the seller commits.
    function getNegotiation(uint256 id)
        external
        view
        returns (
            address seller,
            address buyer,
            string memory title,
            uint64 expiry,
            uint8 status,
            bool sellerCommitted,
            bool buyerCommitted,
            bytes32 dealHandle,
            bytes32 finalPriceHandle,
            uint64 sellerBond,
            bytes32 bondPostedHandle
        )
    {
        if (id >= _count) revert NotFound();
        Negotiation storage n = _negotiations[id];
        return (
            n.seller,
            n.buyer,
            n.title,
            n.expiry,
            uint8(n.status),
            n.sellerCommitted,
            n.buyerCommitted,
            ebool.unwrap(n.deal),
            euint64.unwrap(n.finalPrice),
            n.sellerBond,
            ebool.unwrap(n.bondPosted)
        );
    }

    /// @notice Total number of negotiations ever created.
    function negotiationCount() external view returns (uint256) {
        return _count;
    }

    /// @dev Load a negotiation that exists and is still Open.
    function _openNegotiation(uint256 id) private view returns (Negotiation storage n) {
        if (id >= _count) revert NotFound();
        n = _negotiations[id];
        if (n.status != Status.Open) revert NotOpen();
    }
}
