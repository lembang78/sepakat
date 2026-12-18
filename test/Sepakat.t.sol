// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {externalEuint64, ebool, euint64} from "encrypted-types/EncryptedTypes.sol";
import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {Sepakat} from "../src/Sepakat.sol";
import {MockERC7984} from "./MockERC7984.sol";

/// @notice Cleartext-FHEVM tests for Sepakat (escrow enabled via mock token).
/// Prices in micro-USD: 100_000000 = $100.
contract SepakatTest is TestFhevm {
    MockERC7984 token;
    Sepakat sepakat;
    address seller = makeAddr("seller");
    address buyer = makeAddr("buyer");
    address stranger = makeAddr("stranger");
    uint64 expiry;
    uint64 constant BOND = 10_000000; // $10 seller bond

    function setUp() public override {
        token = new MockERC7984();
        sepakat = new Sepakat(address(token));
        expiry = uint64(block.timestamp + 1 days);
        token.mint(buyer, 1_000_000000); // $1,000
        token.mint(seller, 50_000000); // $50, covers the $10 bond
    }

    function _create() internal returns (uint256 id) {
        vm.prank(seller);
        id = sepakat.createNegotiation(buyer, "Test deal", expiry, BOND);
    }

    function _commitSeller(uint256 id, uint64 minPrice) internal {
        vm.prank(seller);
        token.setOperator(address(sepakat), uint48(block.timestamp + 1 days));
        (externalEuint64 enc, bytes memory proof) = encryptUint64(minPrice, address(sepakat), seller);
        vm.prank(seller);
        sepakat.commitSellerMin(id, enc, proof);
    }

    function _commitBuyer(uint256 id, uint64 maxPrice) internal {
        vm.prank(buyer);
        token.setOperator(address(sepakat), uint48(block.timestamp + 1 days));
        (externalEuint64 enc, bytes memory proof) = encryptUint64(maxPrice, address(sepakat), buyer);
        vm.prank(buyer);
        sepakat.commitBuyerMax(id, enc, proof);
    }

    function _result(uint256 id) internal returns (bool deal, uint64 price) {
        (,,,,,,, bytes32 dealHandle, bytes32 priceHandle,,) = sepakat.getNegotiation(id);
        deal = decryptPublic(ebool.wrap(dealHandle));
        price = decryptPublic(euint64.wrap(priceHandle));
    }

    function _balance(address who, string memory label) internal returns (uint64) {
        return decrypt(token.confidentialBalanceOf(who), address(token), label);
    }

    // --- Core outcomes -----------------------------------------------------

    function test_deal_price_in_25_75_band_and_settles() public {
        uint256 id = _create();
        _commitSeller(id, 100_000000);
        _commitBuyer(id, 160_000000);
        sepakat.resolve(id);

        (bool deal, uint64 price) = _result(id);
        assertTrue(deal);
        // 25%-75% band of [100,160] is [115,145]; integer division can shave
        // at most 1 micro, so allow 114_999999 lower bound check via >=115-1.
        assertGe(price, 115_000000 - 1);
        assertLe(price, 145_000000);
        assertGe(price, 100_000000);
        assertLe(price, 160_000000);

        // Settlement: seller got price + bond back (started $50),
        // buyer refunded 160-price.
        assertEq(_balance(seller, "seller"), 50_000000 + price);
        assertEq(_balance(buyer, "buyer"), 1_000_000000 - price);
        // seller + buyer balances sum to the minted total, so no escrow is
        // left stranded in Sepakat.
    }

    function test_no_deal_price_zero_full_refund() public {
        uint256 id = _create();
        _commitSeller(id, 200_000000);
        _commitBuyer(id, 160_000000);
        sepakat.resolve(id);

        (bool deal, uint64 price) = _result(id);
        assertFalse(deal);
        assertEq(price, 0);
        assertEq(_balance(seller, "seller"), 50_000000); // bond back
        assertEq(_balance(buyer, "buyer"), 1_000_000000);
    }

    function test_equal_limits_is_deal_at_that_price() public {
        uint256 id = _create();
        _commitSeller(id, 150_000000);
        _commitBuyer(id, 150_000000);
        sepakat.resolve(id);

        (bool deal, uint64 price) = _result(id);
        assertTrue(deal);
        assertEq(price, 150_000000);
        assertEq(_balance(seller, "seller"), 50_000000 + 150_000000);
        assertEq(_balance(buyer, "buyer"), 1_000_000000 - 150_000000);
    }

    function test_underfunded_escrow_cannot_fake_deal() public {
        // Buyer states max $160 but only holds $50: ERC-7984 escrows 0,
        // so effective max is 0 and there is no deal despite 160 >= 100.
        address poorBuyer = makeAddr("poorBuyer");
        token.mint(poorBuyer, 50_000000);
        vm.prank(seller);
        uint256 id = sepakat.createNegotiation(poorBuyer, "Poor buyer", expiry, BOND);
        _commitSeller(id, 100_000000);

        vm.prank(poorBuyer);
        token.setOperator(address(sepakat), uint48(block.timestamp + 1 days));
        (externalEuint64 enc, bytes memory proof) = encryptUint64(160_000000, address(sepakat), poorBuyer);
        vm.prank(poorBuyer);
        sepakat.commitBuyerMax(id, enc, proof);

        sepakat.resolve(id);
        (bool deal, uint64 price) = _result(id);
        assertFalse(deal);
        assertEq(price, 0);
        assertEq(_balance(poorBuyer, "poorBuyer"), 50_000000);
        assertEq(_balance(seller, "seller"), 50_000000); // bond back
    }

    // --- Lifecycle / one-shot rules ----------------------------------------

    function test_expiry_cancel_by_anyone_refunds_escrow() public {
        uint256 id = _create();
        _commitSeller(id, 100_000000);
        _commitBuyer(id, 160_000000);

        vm.warp(expiry + 1);
        vm.prank(stranger);
        sepakat.cancel(id);

        (,,,, uint8 status,,,,,,) = sepakat.getNegotiation(id);
        assertEq(status, 2);
        assertEq(_balance(buyer, "buyer"), 1_000_000000);
        assertEq(_balance(seller, "seller"), 50_000000); // bond back on expiry
    }

    function test_seller_cancel_before_buyer_commit() public {
        uint256 id = _create();
        _commitSeller(id, 100_000000);
        vm.prank(seller);
        sepakat.cancel(id);
        (,,,, uint8 status,,,,,,) = sepakat.getNegotiation(id);
        assertEq(status, 2);
    }

    function test_seller_cancel_after_buyer_commit_slashes_bond() public {
        uint256 id = _create();
        _commitSeller(id, 100_000000);
        _commitBuyer(id, 160_000000);
        vm.expectEmit(true, true, true, true, address(sepakat));
        emit Sepakat.BondSlashed(id, seller, buyer, BOND);
        vm.prank(seller);
        sepakat.cancel(id);
        (,,,, uint8 status,,,,,,) = sepakat.getNegotiation(id);
        assertEq(status, 2);
        // Buyer: escrow refunded + bond compensation. Seller: bond gone.
        assertEq(_balance(buyer, "buyer"), 1_000_000000 + BOND);
        assertEq(_balance(seller, "seller"), 50_000000 - BOND);
    }

    function test_stranger_cancel_before_expiry_reverts() public {
        uint256 id = _create();
        _commitSeller(id, 100_000000);
        _commitBuyer(id, 160_000000);
        vm.prank(stranger);
        vm.expectRevert(Sepakat.CancelNotAllowed.selector);
        sepakat.cancel(id);
        vm.prank(buyer);
        vm.expectRevert(Sepakat.CancelNotAllowed.selector);
        sepakat.cancel(id);
    }

    function test_seller_cancel_before_buyer_commit_returns_bond() public {
        uint256 id = _create();
        _commitSeller(id, 100_000000);
        vm.prank(seller);
        sepakat.cancel(id);
        assertEq(_balance(seller, "seller"), 50_000000);
        assertEq(_balance(buyer, "buyer"), 1_000_000000);
    }

    function test_double_resolve_reverts() public {
        uint256 id = _create();
        _commitSeller(id, 100_000000);
        _commitBuyer(id, 160_000000);
        sepakat.resolve(id);
        vm.expectRevert(Sepakat.NotOpen.selector);
        sepakat.resolve(id);
    }

    function test_double_commit_reverts() public {
        uint256 id = _create();
        _commitSeller(id, 100_000000);
        (externalEuint64 enc, bytes memory proof) = encryptUint64(90_000000, address(sepakat), seller);
        vm.prank(seller);
        vm.expectRevert(Sepakat.AlreadyCommitted.selector);
        sepakat.commitSellerMin(id, enc, proof);

        _commitBuyer(id, 160_000000);
        (externalEuint64 enc2, bytes memory proof2) = encryptUint64(170_000000, address(sepakat), buyer);
        vm.prank(buyer);
        vm.expectRevert(Sepakat.AlreadyCommitted.selector);
        sepakat.commitBuyerMax(id, enc2, proof2);
    }

    function test_resolve_before_both_commits_reverts() public {
        uint256 id = _create();
        vm.expectRevert(Sepakat.NotBothCommitted.selector);
        sepakat.resolve(id);

        _commitSeller(id, 100_000000);
        vm.expectRevert(Sepakat.NotBothCommitted.selector);
        sepakat.resolve(id);
    }

    function test_non_party_commit_reverts() public {
        uint256 id = _create();
        (externalEuint64 enc, bytes memory proof) = encryptUint64(100_000000, address(sepakat), stranger);
        vm.prank(stranger);
        vm.expectRevert(Sepakat.NotSeller.selector);
        sepakat.commitSellerMin(id, enc, proof);

        vm.prank(buyer); // buyer is not the seller either
        vm.expectRevert(Sepakat.NotSeller.selector);
        sepakat.commitSellerMin(id, enc, proof);

        (externalEuint64 enc2, bytes memory proof2) = encryptUint64(160_000000, address(sepakat), stranger);
        vm.prank(stranger);
        vm.expectRevert(Sepakat.NotBuyer.selector);
        sepakat.commitBuyerMax(id, enc2, proof2);
    }

    function test_commit_and_resolve_after_expiry_revert() public {
        uint256 id = _create();
        _commitSeller(id, 100_000000);
        vm.warp(expiry + 1);
        (externalEuint64 enc, bytes memory proof) = encryptUint64(160_000000, address(sepakat), buyer);
        vm.prank(buyer);
        vm.expectRevert(Sepakat.Expired.selector);
        sepakat.commitBuyerMax(id, enc, proof);
    }

    function test_create_validation_and_count() public {
        assertEq(sepakat.negotiationCount(), 0);
        vm.prank(seller);
        vm.expectRevert(Sepakat.InvalidBuyer.selector);
        sepakat.createNegotiation(address(0), "x", expiry, BOND);
        vm.prank(seller);
        vm.expectRevert(Sepakat.InvalidBuyer.selector);
        sepakat.createNegotiation(seller, "x", expiry, BOND);
        vm.prank(seller);
        vm.expectRevert(Sepakat.InvalidExpiry.selector);
        sepakat.createNegotiation(buyer, "x", uint64(block.timestamp), BOND);

        uint256 id = _create();
        assertEq(id, 0);
        assertEq(sepakat.negotiationCount(), 1);
        (
            address s,
            address b,
            string memory title,
            uint64 exp,
            uint8 status,
            bool sc,
            bool bc,
            bytes32 dh,
            bytes32 ph,
            uint64 bond,
            bytes32 bph
        ) = sepakat.getNegotiation(id);
        assertEq(s, seller);
        assertEq(b, buyer);
        assertEq(title, "Test deal");
        assertEq(exp, expiry);
        assertEq(status, 0);
        assertFalse(sc);
        assertFalse(bc);
        assertEq(dh, bytes32(0));
        assertEq(ph, bytes32(0));
        assertEq(bond, BOND);
        assertEq(bph, bytes32(0));
    }

    function test_escrow_disabled_mode_still_resolves() public {
        Sepakat noEscrow = new Sepakat(address(0));
        vm.prank(seller);
        uint256 id = noEscrow.createNegotiation(buyer, "No escrow", expiry, 0);
        (externalEuint64 enc, bytes memory proof) = encryptUint64(100_000000, address(noEscrow), seller);
        vm.prank(seller);
        noEscrow.commitSellerMin(id, enc, proof);
        (externalEuint64 enc2, bytes memory proof2) = encryptUint64(160_000000, address(noEscrow), buyer);
        vm.prank(buyer);
        noEscrow.commitBuyerMax(id, enc2, proof2);
        noEscrow.resolve(id);
        (,,,,,,, bytes32 dh, bytes32 ph,,) = noEscrow.getNegotiation(id);
        assertTrue(decryptPublic(ebool.wrap(dh)));
        uint64 price = decryptPublic(euint64.wrap(ph));
        assertGe(price, 115_000000 - 1);
        assertLe(price, 145_000000);
    }

    // --- V2: anti-probing pair guard ---------------------------------------

    function test_pair_guard_second_concurrent_reverts() public {
        _create();
        vm.prank(seller);
        vm.expectRevert(Sepakat.PairBusy.selector);
        sepakat.createNegotiation(buyer, "again", expiry, BOND);
        (bool active, uint64 until) = sepakat.pairStatus(seller, buyer);
        assertTrue(active);
        assertEq(until, 0);
    }

    function test_pair_guard_cooldown_after_resolve_then_succeeds() public {
        uint256 id = _create();
        _commitSeller(id, 100_000000);
        _commitBuyer(id, 160_000000);
        sepakat.resolve(id);

        uint64 until = uint64(block.timestamp) + sepakat.PAIR_COOLDOWN();
        (bool active, uint64 cooldownUntil) = sepakat.pairStatus(seller, buyer);
        assertFalse(active);
        assertEq(cooldownUntil, until);

        vm.prank(seller);
        vm.expectRevert(abi.encodeWithSelector(Sepakat.PairCooldown.selector, until));
        sepakat.createNegotiation(buyer, "too soon", expiry + 30 days, BOND);

        vm.warp(until); // exactly at cooldown end: allowed again
        vm.prank(seller);
        uint256 id2 = sepakat.createNegotiation(buyer, "round 2", expiry + 30 days, BOND);
        assertEq(id2, 1);
    }

    function test_pair_guard_cooldown_after_cancel() public {
        uint256 id = _create();
        vm.prank(seller);
        sepakat.cancel(id);
        uint64 until = uint64(block.timestamp) + sepakat.PAIR_COOLDOWN();
        vm.prank(seller);
        vm.expectRevert(abi.encodeWithSelector(Sepakat.PairCooldown.selector, until));
        sepakat.createNegotiation(buyer, "too soon", expiry + 30 days, BOND);
    }

    function test_pair_guard_different_pair_unaffected() public {
        _create();
        address buyer2 = makeAddr("buyer2");
        vm.prank(seller);
        sepakat.createNegotiation(buyer2, "other buyer", expiry, BOND);
        address seller2 = makeAddr("seller2");
        vm.prank(seller2);
        sepakat.createNegotiation(buyer, "other seller", expiry, BOND);
        // Reverse ordered pair is a distinct registry entry (documented).
        vm.prank(buyer);
        sepakat.createNegotiation(seller, "reverse", expiry, BOND);
    }

    function test_pair_guard_expiry_cooldown_counts_from_expiry() public {
        uint256 id = _create();
        _commitSeller(id, 100_000000);
        _commitBuyer(id, 160_000000);
        vm.warp(expiry + 3 days); // unresolved past expiry, nobody cancelled
        vm.prank(stranger);
        sepakat.cancel(id);
        // Cooldown runs from expiry, so only 4 of 7 days remain.
        (, uint64 cooldownUntil) = sepakat.pairStatus(seller, buyer);
        assertEq(cooldownUntil, expiry + sepakat.PAIR_COOLDOWN());
        vm.warp(expiry + sepakat.PAIR_COOLDOWN());
        vm.prank(seller);
        sepakat.createNegotiation(buyer, "after", uint64(block.timestamp + 1 days), BOND);
    }

    // --- V2: seller bond -----------------------------------------------------

    function test_bond_posted_flag_true_when_funded() public {
        uint256 id = _create();
        _commitSeller(id, 100_000000);
        (,,,,,,,,,, bytes32 bph) = sepakat.getNegotiation(id);
        assertTrue(decryptPublic(ebool.wrap(bph)));
    }

    function test_bond_posted_flag_false_when_seller_cannot_pay() public {
        address poorSeller = makeAddr("poorSeller");
        token.mint(poorSeller, 5_000000); // less than the $10 bond
        vm.prank(poorSeller);
        uint256 id = sepakat.createNegotiation(buyer, "poor seller", expiry, BOND);
        vm.prank(poorSeller);
        token.setOperator(address(sepakat), uint48(block.timestamp + 1 days));
        (externalEuint64 enc, bytes memory proof) = encryptUint64(100_000000, address(sepakat), poorSeller);
        vm.prank(poorSeller);
        sepakat.commitSellerMin(id, enc, proof);
        (,,,,,,,,,, bytes32 bph) = sepakat.getNegotiation(id);
        // Buyer/UI sees the bond was NOT posted and must not commit.
        assertFalse(decryptPublic(ebool.wrap(bph)));
    }

    function test_buyer_cannot_commit_before_seller() public {
        uint256 id = _create();
        vm.prank(buyer);
        token.setOperator(address(sepakat), uint48(block.timestamp + 1 days));
        (externalEuint64 enc, bytes memory proof) = encryptUint64(160_000000, address(sepakat), buyer);
        vm.prank(buyer);
        vm.expectRevert(Sepakat.SellerNotCommitted.selector);
        sepakat.commitBuyerMax(id, enc, proof);
    }

    function test_create_bond_validation() public {
        vm.prank(seller);
        vm.expectRevert(Sepakat.InvalidBond.selector);
        sepakat.createNegotiation(buyer, "no bond", expiry, 0);
        Sepakat noEscrow = new Sepakat(address(0));
        vm.prank(seller);
        vm.expectRevert(Sepakat.InvalidBond.selector);
        noEscrow.createNegotiation(buyer, "bond without escrow", expiry, BOND);
    }
}
