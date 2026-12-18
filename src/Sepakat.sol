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
    }

    mapping(uint256 id => Negotiation) private _negotiations;
    uint256 private _count;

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

    /// @param token_ ERC-7984 settlement token, or zero to disable escrow.
    constructor(address token_) {
        token = IERC7984(token_);
    }

    /// @notice Create a negotiation. The caller is the seller.
    /// @param buyer The only address allowed to commit a maximum budget.
    /// @param title Human-readable label (public, max 128 bytes).
    /// @param expiry Unix timestamp after which commits/resolve close and
    /// anyone may cancel (refunding escrow).
    /// @return id The new negotiation id (0-based, sequential).
    function createNegotiation(address buyer, string calldata title, uint64 expiry) external returns (uint256 id) {
        if (buyer == address(0) || buyer == msg.sender) revert InvalidBuyer();
        if (expiry <= block.timestamp) revert InvalidExpiry();
        if (bytes(title).length > 128) revert TitleTooLong();

        id = _count++;
        Negotiation storage n = _negotiations[id];
        n.seller = msg.sender;
        n.buyer = buyer;
        n.title = title;
        n.expiry = expiry;
        n.status = Status.Open;

        emit NegotiationCreated(id, msg.sender, buyer, title, expiry);
    }

    /// @notice Commit the seller's encrypted minimum price (one-shot).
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
            // Seller gets finalPrice (0 on no-deal); buyer gets the rest of
            // the escrow (full escrow on no-deal). Both amounts are <= the
            // escrowed balance this contract holds for this negotiation.
            euint64 refund = FHE.sub(n.escrowed, finalPrice);
            FHE.allowTransient(finalPrice, address(token));
            token.confidentialTransfer(n.seller, finalPrice);
            FHE.allowTransient(refund, address(token));
            token.confidentialTransfer(n.buyer, refund);
        }

        emit Resolved(id);
    }

    /// @notice Cancel an open negotiation and refund any escrow to the buyer.
    /// Rules: the seller may cancel only before the buyer has committed
    /// (once the buyer's escrow is locked, the seller cannot pull the rug);
    /// after expiry anyone may cancel an unresolved negotiation.
    /// @param id Negotiation id.
    function cancel(uint256 id) external {
        Negotiation storage n = _openNegotiation(id);
        bool expired = block.timestamp >= n.expiry;
        if (!expired && !(msg.sender == n.seller && !n.buyerCommitted)) {
            revert CancelNotAllowed();
        }

        n.status = Status.Cancelled;

        if (address(token) != address(0) && n.buyerCommitted) {
            FHE.allowTransient(n.escrowed, address(token));
            token.confidentialTransfer(n.buyer, n.escrowed);
        }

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
            bytes32 finalPriceHandle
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
            euint64.unwrap(n.finalPrice)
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
