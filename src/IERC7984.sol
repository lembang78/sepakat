// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {euint64} from "@fhevm/solidity/lib/FHE.sol";

/// @title IERC7984 (minimal subset)
/// @notice Minimal interface for the ERC-7984 confidential fungible token
/// functions Sepakat needs. Written from the ERC-7984 specification
/// (eips.ethereum.org/EIPS/eip-7984) and the OpenZeppelin confidential
/// contracts documentation (docs.openzeppelin.com/confidential-contracts).
/// @dev ERC-7984 semantics that matter here:
/// - There is no approve/allowance. A holder authorizes an *operator* for a
///   time window via `setOperator(operator, until)`; while authorized, the
///   operator may move any amount on the holder's behalf.
/// - Transfers do NOT revert on insufficient balance. They return the amount
///   actually transferred (in the reference implementation this is
///   all-or-nothing: the full amount, or 0). Callers must use the returned
///   handle, never assume the requested amount moved.
/// - The caller must hold ACL allowance for the `amount` handle it passes
///   (grant the token contract a transient allowance before calling).
interface IERC7984 {
    /// @notice Authorize `operator` to transfer on the caller's behalf until
    /// unix timestamp `until`. A past timestamp revokes.
    function setOperator(address operator, uint48 until) external;

    /// @notice Whether `spender` is currently an operator for `holder`.
    function isOperator(address holder, address spender) external view returns (bool);

    /// @notice Transfer encrypted `amount` from the caller to `to`.
    /// @return transferred The amount actually transferred (may be 0).
    function confidentialTransfer(address to, euint64 amount) external returns (euint64 transferred);

    /// @notice Transfer encrypted `amount` from `from` to `to`. Caller must
    /// be `from` or an operator for `from`.
    /// @return transferred The amount actually transferred (may be 0).
    function confidentialTransferFrom(address from, address to, euint64 amount)
        external
        returns (euint64 transferred);

    /// @notice Encrypted balance handle of `account` (decryptable only by
    /// parties the token granted ACL allowance to).
    function confidentialBalanceOf(address account) external view returns (euint64);
}
