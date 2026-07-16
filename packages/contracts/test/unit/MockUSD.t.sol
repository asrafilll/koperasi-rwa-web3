// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {MockUSD} from "src/MockUSD.sol";

contract MockUSDTest is Test {
    MockUSD internal token;

    address internal owner = makeAddr("owner");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");

    function setUp() public {
        token = new MockUSD(owner);
    }

    function test_MetadataAndDecimals() public view {
        assertEq(token.name(), "Mock US Dollar");
        assertEq(token.symbol(), "mUSD");
        assertEq(token.decimals(), 6);
    }

    function test_FaucetMintsFaucetAmount() public {
        uint256 faucetAmount = token.FAUCET_AMOUNT();
        vm.expectEmit(true, false, false, true, address(token));
        emit MockUSD.FaucetClaimed(alice, faucetAmount);
        vm.prank(alice);
        token.faucet();

        assertEq(token.balanceOf(alice), 10_000e6);
        assertEq(token.lastFaucetClaimAt(alice), block.timestamp);
    }

    function test_FaucetRevertsWithinCooldown() public {
        vm.prank(alice);
        token.faucet();

        uint256 availableAt = block.timestamp + token.FAUCET_COOLDOWN();
        vm.warp(block.timestamp + token.FAUCET_COOLDOWN() - 1);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(MockUSD.FaucetCooldownActive.selector, availableAt));
        token.faucet();
    }

    function test_FaucetSucceedsAfterCooldown() public {
        vm.prank(alice);
        token.faucet();

        vm.warp(block.timestamp + token.FAUCET_COOLDOWN());
        vm.prank(alice);
        token.faucet();

        assertEq(token.balanceOf(alice), 20_000e6);
    }

    function test_FaucetCooldownIsPerAddress() public {
        vm.prank(alice);
        token.faucet();

        vm.prank(bob);
        token.faucet();

        assertEq(token.balanceOf(bob), 10_000e6);
    }

    function test_OwnerCanMint() public {
        vm.prank(owner);
        token.mint(alice, 123e6);
        assertEq(token.balanceOf(alice), 123e6);
    }

    function test_NonOwnerMintReverts() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        token.mint(alice, 1e6);
    }
}
