// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "../src/IERC7984.sol";

/// @notice Test-only minimal ERC-7984 token with reference semantics:
/// operator authorization (time-bounded, no amount), transfers that do not
/// revert on insufficient balance but return the amount actually moved
/// (all-or-nothing: full amount or 0). Not for production use.
contract MockERC7984 is ZamaBscConfig, IERC7984 {
    mapping(address => euint64) private _balances;
    mapping(address holder => mapping(address spender => uint48)) private _operators;

    /// @notice Plaintext mint for tests.
    function mint(address to, uint64 amount) external {
        _setBalance(to, FHE.add(_balance(to), FHE.asEuint64(amount)));
    }

    function setOperator(address operator, uint48 until) external {
        _operators[msg.sender][operator] = until;
    }

    function isOperator(address holder, address spender) external view returns (bool) {
        return _operators[holder][spender] > block.timestamp;
    }

    function confidentialBalanceOf(address account) external view returns (euint64) {
        return _balances[account];
    }

    function confidentialTransfer(address to, euint64 amount) external returns (euint64) {
        return _transfer(msg.sender, to, amount);
    }

    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64) {
        require(msg.sender == from || _operators[from][msg.sender] > block.timestamp, "not operator");
        return _transfer(from, to, amount);
    }

    function _balance(address account) private returns (euint64 bal) {
        bal = _balances[account];
        if (!FHE.isInitialized(bal)) {
            bal = FHE.asEuint64(uint64(0));
            _setBalance(account, bal);
        }
    }

    function _setBalance(address account, euint64 bal) private {
        FHE.allowThis(bal);
        FHE.allow(bal, account);
        _balances[account] = bal;
    }

    function _transfer(address from, address to, euint64 amount) private returns (euint64 transferred) {
        euint64 fromBal = _balance(from);
        ebool success = FHE.le(amount, fromBal);
        transferred = FHE.select(success, amount, FHE.asEuint64(uint64(0)));
        _setBalance(from, FHE.sub(fromBal, transferred));
        _setBalance(to, FHE.add(_balance(to), transferred));
        FHE.allowThis(transferred);
        FHE.allowTransient(transferred, msg.sender);
    }
}
