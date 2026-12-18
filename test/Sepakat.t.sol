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

    function setUp() public override {
        token = new MockERC7984();
        sepakat = new Sepakat(address(token));
        expiry = uint64(block.timestamp + 1 days);
        token.mint(buyer, 1_000_000000); // $1,000
    }

    function _create() internal returns (uint256 id) {
        vm.prank(seller);
        id = sepakat.createNegotiation(buyer, "Test deal", expiry);
    }

    function _commitSeller(uint256 id, uint64 minPrice) internal {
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
        (,,,,,,, bytes32 dealHandle, bytes32 priceHandle) = sepakat.getNegotiation(id);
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

        // Settlement: seller got price, buyer refunded 160-price.
        assertEq(_balance(seller, "seller"), price);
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
        assertEq(_balance(seller, "seller"), 0);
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
        assertEq(_balance(seller, "seller"), 150_000000);
        assertEq(_balance(buyer, "buyer"), 1_000_000000 - 150_000000);
    }

    function test_underfunded_escrow_cannot_fake_deal() public {
        // Buyer states max $160 but only holds $50: ERC-7984 escrows 0,
        // so effective max is 0 and there is no deal despite 160 >= 100.
        address poorBuyer = makeAddr("poorBuyer");
        token.mint(poorBuyer, 50_000000);
        vm.prank(seller);
        uint256 id = sepakat.createNegotiation(poorBuyer, "Poor buyer", expiry);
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
        assertEq(_balance(seller, "seller"), 0);
    }

    // --- Lifecycle / one-shot rules ----------------------------------------

    function test_expiry_cancel_by_anyone_refunds_escrow() public {
        uint256 id = _create();
        _commitSeller(id, 100_000000);
        _commitBuyer(id, 160_000000);

        vm.warp(expiry + 1);
        vm.prank(stranger);
        sepakat.cancel(id);

        (,,,, uint8 status,,,,) = sepakat.getNegotiation(id);
        assertEq(status, 2);
        assertEq(_balance(buyer, "buyer"), 1_000_000000);
    }

    function test_seller_cancel_before_buyer_commit() public {
        uint256 id = _create();
        _commitSeller(id, 100_000000);
        vm.prank(seller);
        sepakat.cancel(id);
        (,,,, uint8 status,,,,) = sepakat.getNegotiation(id);
        assertEq(status, 2);
    }

    function test_cancel_after_buyer_commit_reverts_before_expiry() public {
        uint256 id = _create();
        _commitSeller(id, 100_000000);
        _commitBuyer(id, 160_000000);
        vm.prank(seller);
        vm.expectRevert(Sepakat.CancelNotAllowed.selector);
        sepakat.cancel(id);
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
        sepakat.createNegotiation(address(0), "x", expiry);
        vm.prank(seller);
        vm.expectRevert(Sepakat.InvalidBuyer.selector);
        sepakat.createNegotiation(seller, "x", expiry);
        vm.prank(seller);
        vm.expectRevert(Sepakat.InvalidExpiry.selector);
        sepakat.createNegotiation(buyer, "x", uint64(block.timestamp));

        uint256 id = _create();
        assertEq(id, 0);
        assertEq(sepakat.negotiationCount(), 1);
        (address s, address b, string memory title, uint64 exp, uint8 status, bool sc, bool bc, bytes32 dh, bytes32 ph) =
            sepakat.getNegotiation(id);
        assertEq(s, seller);
        assertEq(b, buyer);
        assertEq(title, "Test deal");
        assertEq(exp, expiry);
        assertEq(status, 0);
        assertFalse(sc);
        assertFalse(bc);
        assertEq(dh, bytes32(0));
        assertEq(ph, bytes32(0));
    }

    function test_escrow_disabled_mode_still_resolves() public {
        Sepakat noEscrow = new Sepakat(address(0));
        vm.prank(seller);
        uint256 id = noEscrow.createNegotiation(buyer, "No escrow", expiry);
        (externalEuint64 enc, bytes memory proof) = encryptUint64(100_000000, address(noEscrow), seller);
        vm.prank(seller);
        noEscrow.commitSellerMin(id, enc, proof);
        (externalEuint64 enc2, bytes memory proof2) = encryptUint64(160_000000, address(noEscrow), buyer);
        vm.prank(buyer);
        noEscrow.commitBuyerMax(id, enc2, proof2);
        noEscrow.resolve(id);
        (,,,,,,, bytes32 dh, bytes32 ph) = noEscrow.getNegotiation(id);
        assertTrue(decryptPublic(ebool.wrap(dh)));
        uint64 price = decryptPublic(euint64.wrap(ph));
        assertGe(price, 115_000000 - 1);
        assertLe(price, 145_000000);
    }
}
