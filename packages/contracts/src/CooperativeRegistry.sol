// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title CooperativeRegistry
/// @notice Member eligibility registry for the cooperative. Stores only a salted
///         member-ID hash onchain; raw member numbers and PII stay in the backend.
///         Admin gating uses Ownable2Step (single administrator for the MVP).
contract CooperativeRegistry is Ownable2Step {
    enum MemberStatus {
        None,
        Active,
        Suspended
    }

    struct Member {
        bytes32 memberIdHash;
        MemberStatus status;
        uint64 registeredAt;
    }

    mapping(address account => Member member) private _members;

    event MemberAdded(address indexed account, bytes32 memberIdHash);
    event MemberSuspended(address indexed account);
    event MemberActivated(address indexed account);

    error ZeroAddress();
    error MemberAlreadyRegistered(address account);
    error MemberNotRegistered(address account);
    error MemberNotSuspended(address account);
    error MemberNotActive(address account);

    constructor(address initialOwner) Ownable(initialOwner) {}

    /// @notice Registers a wallet as an Active member.
    /// @param memberIdHash Salted hash of the offchain member identifier.
    function addMember(address account, bytes32 memberIdHash) external onlyOwner {
        if (account == address(0)) revert ZeroAddress();
        if (_members[account].status != MemberStatus.None) {
            revert MemberAlreadyRegistered(account);
        }
        _members[account] = Member({
            memberIdHash: memberIdHash,
            status: MemberStatus.Active,
            registeredAt: uint64(block.timestamp)
        });
        emit MemberAdded(account, memberIdHash);
    }

    function suspendMember(address account) external onlyOwner {
        MemberStatus status = _members[account].status;
        if (status == MemberStatus.None) revert MemberNotRegistered(account);
        if (status != MemberStatus.Active) revert MemberNotActive(account);
        _members[account].status = MemberStatus.Suspended;
        emit MemberSuspended(account);
    }

    function activateMember(address account) external onlyOwner {
        MemberStatus status = _members[account].status;
        if (status == MemberStatus.None) revert MemberNotRegistered(account);
        if (status != MemberStatus.Suspended) revert MemberNotSuspended(account);
        _members[account].status = MemberStatus.Active;
        emit MemberActivated(account);
    }

    /// @notice The only view the asset pool depends on.
    function isActiveMember(address account) external view returns (bool) {
        return _members[account].status == MemberStatus.Active;
    }

    function getMember(address account) external view returns (Member memory) {
        return _members[account];
    }
}
