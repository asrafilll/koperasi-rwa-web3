// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title MockUSD
/// @notice Six-decimal demo ERC-20 for KopAsset testnet demonstrations only.
///         Not a stablecoin: it represents no claim on real US dollars.
contract MockUSD is ERC20, Ownable2Step {
    /// @notice Amount minted per faucet claim (10,000 mUSD).
    uint256 public constant FAUCET_AMOUNT = 10_000e6;
    /// @notice Minimum delay between faucet claims per address.
    uint256 public constant FAUCET_COOLDOWN = 1 days;

    /// @notice Last faucet claim timestamp per account.
    mapping(address account => uint256 timestamp) public lastFaucetClaimAt;

    event FaucetClaimed(address indexed account, uint256 amount);

    error FaucetCooldownActive(uint256 availableAt);

    constructor(address initialOwner) ERC20("Mock US Dollar", "mUSD") Ownable(initialOwner) {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// @notice Mints FAUCET_AMOUNT to the caller, at most once per cooldown window.
    function faucet() external {
        uint256 lastClaimAt = lastFaucetClaimAt[msg.sender];
        if (lastClaimAt != 0 && block.timestamp < lastClaimAt + FAUCET_COOLDOWN) {
            revert FaucetCooldownActive(lastClaimAt + FAUCET_COOLDOWN);
        }
        lastFaucetClaimAt[msg.sender] = block.timestamp;
        _mint(msg.sender, FAUCET_AMOUNT);
        emit FaucetClaimed(msg.sender, FAUCET_AMOUNT);
    }

    /// @notice Owner-only mint for seeding demo scenarios.
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }
}
