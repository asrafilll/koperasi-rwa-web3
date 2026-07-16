// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {MockUSD} from "src/MockUSD.sol";
import {CooperativeRegistry} from "src/CooperativeRegistry.sol";
import {CooperativeAssetPool, ICooperativeRegistry} from "src/CooperativeAssetPool.sol";

contract CooperativeAssetPoolFuzzTest is Test {
    MockUSD internal token;
    CooperativeRegistry internal registry;
    CooperativeAssetPool internal pool;

    address internal admin = makeAddr("admin");
    address[] internal members;

    uint128 internal constant TARGET = 100_000e6;
    uint64 internal deadline;

    function setUp() public {
        token = new MockUSD(admin);
        registry = new CooperativeRegistry(admin);
        pool = new CooperativeAssetPool(token, ICooperativeRegistry(address(registry)), admin);

        deadline = uint64(block.timestamp + 30 days);

        for (uint256 i = 0; i < 5; i++) {
            address member = makeAddr(string(abi.encodePacked("member", i)));
            members.push(member);
            vm.startPrank(admin);
            registry.addMember(member, keccak256(abi.encodePacked("member", i)));
            token.mint(member, type(uint128).max);
            vm.stopPrank();
            vm.prank(member);
            token.approve(address(pool), type(uint256).max);
        }
    }

    /// @dev Random contribution sequences never push totalContributed above targetAmount,
    ///      and the pool token balance always equals the sum of recorded contributions.
    function testFuzz_ContributionsNeverExceedTargetAndConserveTokens(uint128[8] calldata amounts)
        public
    {
        vm.prank(admin);
        uint256 assetId = pool.createAsset("ipfs://fuzz", TARGET, deadline);

        uint256 recordedSum;
        for (uint256 i = 0; i < amounts.length; i++) {
            address member = members[i % members.length];
            uint128 remaining = pool.remainingCapacity(assetId);
            if (remaining == 0) break;

            // clamp into [1, remaining] so every iteration is a valid contribution
            uint128 amount = uint128(bound(amounts[i], 1, remaining));
            vm.prank(member);
            pool.contribute(assetId, amount);
            recordedSum += amount;

            assertLe(pool.getAsset(assetId).totalContributed, TARGET);
        }

        assertEq(pool.getAsset(assetId).totalContributed, recordedSum);
        assertEq(token.balanceOf(address(pool)), recordedSum);

        uint256 memberSum;
        for (uint256 i = 0; i < members.length; i++) {
            memberSum += pool.contributionOf(assetId, members[i]);
        }
        assertEq(memberSum, recordedSum);
    }

    /// @dev Contributions strictly above remaining capacity always revert with ExceedsTarget.
    function testFuzz_OverTargetContributionReverts(uint128 firstAmount, uint128 overshoot) public {
        vm.prank(admin);
        uint256 assetId = pool.createAsset("ipfs://fuzz", TARGET, deadline);

        firstAmount = uint128(bound(firstAmount, 1, TARGET - 1));
        vm.prank(members[0]);
        pool.contribute(assetId, firstAmount);

        uint128 remaining = TARGET - firstAmount;
        overshoot = uint128(bound(overshoot, 1, type(uint128).max - remaining));

        vm.prank(members[1]);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeAssetPool.ExceedsTarget.selector, assetId, remaining)
        );
        pool.contribute(assetId, remaining + overshoot);
    }

    /// @dev After a failed campaign, every contributor gets back exactly what they put in,
    ///      and the pool ends empty (token conservation across refunds).
    function testFuzz_FailedCampaignRefundsConserveTokens(uint128[5] calldata amounts) public {
        vm.prank(admin);
        uint256 assetId = pool.createAsset("ipfs://fuzz", TARGET, deadline);

        uint256[] memory contributed = new uint256[](members.length);
        uint256 total;
        for (uint256 i = 0; i < amounts.length; i++) {
            // keep the campaign strictly under target so it can fail;
            // total < TARGET holds throughout the loop, so the cast never truncates
            // forge-lint: disable-next-line(unsafe-typecast)
            uint128 remaining = uint128(TARGET - 1 - total);
            if (remaining == 0) break;
            uint128 amount = uint128(bound(amounts[i], 1, remaining));
            vm.prank(members[i]);
            pool.contribute(assetId, amount);
            contributed[i] = amount;
            total += amount;
        }
        vm.assume(total > 0);

        vm.warp(deadline);
        pool.finalizeFailedCampaign(assetId);

        for (uint256 i = 0; i < members.length; i++) {
            if (contributed[i] == 0) continue;
            uint256 before = token.balanceOf(members[i]);
            vm.prank(members[i]);
            pool.refund(assetId);
            assertEq(token.balanceOf(members[i]) - before, contributed[i]);
        }

        assertEq(token.balanceOf(address(pool)), 0);
        assertEq(pool.getAsset(assetId).totalContributed, 0);
    }
}
