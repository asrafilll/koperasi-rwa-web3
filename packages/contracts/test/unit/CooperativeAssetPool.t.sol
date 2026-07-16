// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {MockUSD} from "src/MockUSD.sol";
import {CooperativeRegistry} from "src/CooperativeRegistry.sol";
import {CooperativeAssetPool, ICooperativeRegistry} from "src/CooperativeAssetPool.sol";

contract CooperativeAssetPoolTest is Test {
    MockUSD internal token;
    CooperativeRegistry internal registry;
    CooperativeAssetPool internal pool;

    address internal admin = makeAddr("admin");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal outsider = makeAddr("outsider");

    uint128 internal constant TARGET = 100_000e6;
    bytes32 internal constant INSPECTION_DOCUMENT = "inspection";
    uint64 internal deadline;

    function setUp() public {
        token = new MockUSD(admin);
        registry = new CooperativeRegistry(admin);
        pool = new CooperativeAssetPool(token, ICooperativeRegistry(address(registry)), admin);

        deadline = uint64(block.timestamp + 30 days);

        vm.startPrank(admin);
        registry.addMember(alice, keccak256("alice"));
        registry.addMember(bob, keccak256("bob"));
        token.mint(admin, 1_000_000e6);
        token.mint(alice, 1_000_000e6);
        token.mint(bob, 1_000_000e6);
        token.mint(outsider, 1_000_000e6);
        vm.stopPrank();

        vm.prank(admin);
        token.approve(address(pool), type(uint256).max);
        vm.prank(alice);
        token.approve(address(pool), type(uint256).max);
        vm.prank(bob);
        token.approve(address(pool), type(uint256).max);
        vm.prank(outsider);
        token.approve(address(pool), type(uint256).max);
    }

    function _createAsset() internal returns (uint256 assetId) {
        vm.prank(admin);
        assetId = pool.createAsset("ipfs://asset-meta", TARGET, deadline);
    }

    function _fundAsset() internal returns (uint256 assetId) {
        assetId = _createAsset();
        vm.prank(alice);
        pool.contribute(assetId, 40_000e6);
        vm.prank(bob);
        pool.contribute(assetId, 60_000e6);
    }

    function _activateAsset() internal returns (uint256 assetId) {
        assetId = _fundAsset();
        vm.prank(admin);
        pool.activateAsset(assetId, keccak256("acquisition-document"));
    }

    function _depositRevenue(uint256 assetId, uint128 amount) internal {
        vm.prank(admin);
        pool.depositRevenue(assetId, amount, keccak256("revenue-report"));
    }

    // ---- construction ----

    function test_ConstructorRejectsZeroAddresses() public {
        vm.expectRevert(CooperativeAssetPool.ZeroAddress.selector);
        new CooperativeAssetPool(token, ICooperativeRegistry(address(0)), admin);
    }

    // ---- createAsset ----

    function test_CreateAssetStoresFieldsAndEmits() public {
        vm.expectEmit(true, false, false, true, address(pool));
        emit CooperativeAssetPool.AssetCreated(0, TARGET, deadline, "ipfs://asset-meta");
        uint256 assetId = _createAsset();

        CooperativeAssetPool.Asset memory asset = pool.getAsset(assetId);
        assertEq(asset.targetAmount, TARGET);
        assertEq(asset.fundingDeadline, deadline);
        assertEq(uint8(asset.status), uint8(CooperativeAssetPool.AssetStatus.Funding));
        assertEq(asset.metadataURI, "ipfs://asset-meta");
        assertEq(pool.nextAssetId(), 1);
    }

    function test_CreateAssetNonAdminReverts() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        pool.createAsset("ipfs://x", TARGET, deadline);
    }

    function test_CreateAssetZeroTargetReverts() public {
        vm.prank(admin);
        vm.expectRevert(CooperativeAssetPool.InvalidTarget.selector);
        pool.createAsset("ipfs://x", 0, deadline);
    }

    function test_CreateAssetPastDeadlineReverts() public {
        vm.prank(admin);
        vm.expectRevert(CooperativeAssetPool.InvalidDeadline.selector);
        pool.createAsset("ipfs://x", TARGET, uint64(block.timestamp));
    }

    // ---- contribute ----

    function test_ActiveMemberCanContribute() public {
        uint256 assetId = _createAsset();

        vm.expectEmit(true, true, false, true, address(pool));
        emit CooperativeAssetPool.ContributionMade(assetId, alice, 40_000e6, 40_000e6);
        vm.prank(alice);
        pool.contribute(assetId, 40_000e6);

        assertEq(pool.contributionOf(assetId, alice), 40_000e6);
        assertEq(token.balanceOf(address(pool)), 40_000e6);
        assertEq(pool.remainingCapacity(assetId), 60_000e6);
    }

    function test_NonMemberContributionReverts() public {
        uint256 assetId = _createAsset();
        vm.prank(outsider);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeAssetPool.NotActiveMember.selector, outsider)
        );
        pool.contribute(assetId, 1e6);
    }

    function test_SuspendedMemberContributionReverts() public {
        uint256 assetId = _createAsset();
        vm.prank(admin);
        registry.suspendMember(alice);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeAssetPool.NotActiveMember.selector, alice)
        );
        pool.contribute(assetId, 1e6);
    }

    function test_ContributeUnknownAssetReverts() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(CooperativeAssetPool.AssetNotFound.selector, 42));
        pool.contribute(42, 1e6);
    }

    function test_ContributeZeroAmountReverts() public {
        uint256 assetId = _createAsset();
        vm.prank(alice);
        vm.expectRevert(CooperativeAssetPool.ZeroAmount.selector);
        pool.contribute(assetId, 0);
    }

    function test_ContributionExceedingTargetReverts() public {
        uint256 assetId = _createAsset();
        vm.prank(alice);
        pool.contribute(assetId, 90_000e6);

        vm.prank(bob);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeAssetPool.ExceedsTarget.selector, assetId, 10_000e6)
        );
        pool.contribute(assetId, 10_000e6 + 1);
    }

    function test_ExactTargetFlipsToFundedAndEmits() public {
        uint256 assetId = _createAsset();
        vm.prank(alice);
        pool.contribute(assetId, 40_000e6);

        vm.expectEmit(true, true, false, true, address(pool));
        emit CooperativeAssetPool.ContributionMade(assetId, bob, 60_000e6, TARGET);
        vm.expectEmit(true, false, false, true, address(pool));
        emit CooperativeAssetPool.AssetFunded(assetId, TARGET);
        vm.prank(bob);
        pool.contribute(assetId, 60_000e6);

        assertEq(
            uint8(pool.getAsset(assetId).status), uint8(CooperativeAssetPool.AssetStatus.Funded)
        );
        assertEq(pool.remainingCapacity(assetId), 0);
    }

    function test_ContributeToFundedAssetReverts() public {
        uint256 assetId = _createAsset();
        vm.prank(alice);
        pool.contribute(assetId, TARGET);

        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(CooperativeAssetPool.NotFunding.selector, assetId));
        pool.contribute(assetId, 1e6);
    }

    function test_ContributeAfterDeadlineReverts() public {
        uint256 assetId = _createAsset();
        vm.warp(deadline);
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeAssetPool.DeadlinePassed.selector, assetId)
        );
        pool.contribute(assetId, 1e6);
    }

    // ---- finalizeFailedCampaign ----

    function test_ExpiredUnderfundedCampaignCanBeFinalized() public {
        uint256 assetId = _createAsset();
        vm.prank(alice);
        pool.contribute(assetId, 40_000e6);

        vm.warp(deadline);
        vm.expectEmit(true, false, false, true, address(pool));
        emit CooperativeAssetPool.CampaignFailed(assetId, 40_000e6);
        // callable by anyone, not only members or admin
        vm.prank(outsider);
        pool.finalizeFailedCampaign(assetId);

        assertEq(
            uint8(pool.getAsset(assetId).status), uint8(CooperativeAssetPool.AssetStatus.Failed)
        );
    }

    function test_FinalizeBeforeDeadlineReverts() public {
        uint256 assetId = _createAsset();
        vm.warp(deadline - 1);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeAssetPool.DeadlineNotReached.selector, assetId)
        );
        pool.finalizeFailedCampaign(assetId);
    }

    function test_FundedCampaignCannotBeFinalizedFailed() public {
        uint256 assetId = _createAsset();
        vm.prank(alice);
        pool.contribute(assetId, TARGET);

        vm.warp(deadline);
        vm.expectRevert(abi.encodeWithSelector(CooperativeAssetPool.NotFunding.selector, assetId));
        pool.finalizeFailedCampaign(assetId);
    }

    function test_FinalizeTwiceReverts() public {
        uint256 assetId = _createAsset();
        vm.warp(deadline);
        pool.finalizeFailedCampaign(assetId);
        vm.expectRevert(abi.encodeWithSelector(CooperativeAssetPool.NotFunding.selector, assetId));
        pool.finalizeFailedCampaign(assetId);
    }

    // ---- refund ----

    function _failedCampaignWithContributions() internal returns (uint256 assetId) {
        assetId = _createAsset();
        vm.prank(alice);
        pool.contribute(assetId, 40_000e6);
        vm.prank(bob);
        pool.contribute(assetId, 20_000e6);
        vm.warp(deadline);
        pool.finalizeFailedCampaign(assetId);
    }

    function test_RefundReturnsExactContribution() public {
        uint256 assetId = _failedCampaignWithContributions();
        uint256 balanceBefore = token.balanceOf(alice);

        vm.expectEmit(true, true, false, true, address(pool));
        emit CooperativeAssetPool.ContributionRefunded(assetId, alice, 40_000e6);
        vm.prank(alice);
        pool.refund(assetId);

        assertEq(token.balanceOf(alice) - balanceBefore, 40_000e6);
        assertEq(pool.contributionOf(assetId, alice), 0);
        // bob's contribution stays intact in the pool
        assertEq(token.balanceOf(address(pool)), 20_000e6);
    }

    function test_SecondRefundReverts() public {
        uint256 assetId = _failedCampaignWithContributions();
        vm.prank(alice);
        pool.refund(assetId);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeAssetPool.NothingToRefund.selector, assetId, alice)
        );
        pool.refund(assetId);
    }

    function test_RefundOnFundingAssetReverts() public {
        uint256 assetId = _createAsset();
        vm.prank(alice);
        pool.contribute(assetId, 1e6);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(CooperativeAssetPool.NotFailed.selector, assetId));
        pool.refund(assetId);
    }

    function test_RefundOnFundedAssetReverts() public {
        uint256 assetId = _createAsset();
        vm.prank(alice);
        pool.contribute(assetId, TARGET);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(CooperativeAssetPool.NotFailed.selector, assetId));
        pool.refund(assetId);
    }

    function test_NonContributorRefundReverts() public {
        uint256 assetId = _failedCampaignWithContributions();
        vm.prank(outsider);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeAssetPool.NothingToRefund.selector, assetId, outsider)
        );
        pool.refund(assetId);
    }

    function test_SuspendedMemberCanStillRefund() public {
        uint256 assetId = _failedCampaignWithContributions();
        vm.prank(admin);
        registry.suspendMember(alice);

        uint256 balanceBefore = token.balanceOf(alice);
        vm.prank(alice);
        pool.refund(assetId);
        assertEq(token.balanceOf(alice) - balanceBefore, 40_000e6);
    }

    // ---- activation and documents ----

    function test_FundedAssetCanActivate() public {
        uint256 assetId = _fundAsset();
        bytes32 documentHash = keccak256("acquisition-document");

        vm.expectEmit(true, false, false, true, address(pool));
        emit CooperativeAssetPool.AssetActivated(assetId, documentHash);
        vm.prank(admin);
        pool.activateAsset(assetId, documentHash);

        CooperativeAssetPool.Asset memory asset = pool.getAsset(assetId);
        assertEq(uint8(asset.status), uint8(CooperativeAssetPool.AssetStatus.Active));
        assertEq(asset.activatedAt, block.timestamp);
        assertEq(pool.acquisitionDocumentHash(assetId), documentHash);
    }

    function test_ActivateRequiresOwnerFundedStateAndDocumentHash() public {
        uint256 fundingAssetId = _createAsset();
        vm.prank(admin);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeAssetPool.NotFunded.selector, fundingAssetId)
        );
        pool.activateAsset(fundingAssetId, keccak256("document"));

        uint256 fundedAssetId = _fundAsset();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        pool.activateAsset(fundedAssetId, keccak256("document"));

        vm.prank(admin);
        vm.expectRevert(CooperativeAssetPool.InvalidDocumentHash.selector);
        pool.activateAsset(fundedAssetId, bytes32(0));
    }

    function test_FailedAssetCannotActivate() public {
        uint256 assetId = _failedCampaignWithContributions();
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(CooperativeAssetPool.NotFunded.selector, assetId));
        pool.activateAsset(assetId, keccak256("document"));
    }

    function test_ActiveAssetRegistersDocumentEvent() public {
        uint256 assetId = _activateAsset();
        bytes32 documentHash = keccak256("inspection-document");
        bytes32 documentType = INSPECTION_DOCUMENT;

        vm.expectEmit(true, false, false, true, address(pool));
        emit CooperativeAssetPool.AssetDocumentRegistered(
            assetId, documentHash, documentType, uint64(block.timestamp)
        );
        vm.prank(admin);
        pool.addAssetDocument(assetId, documentHash, documentType);
    }

    function test_AddDocumentValidatesOwnerStateHashAndType() public {
        uint256 fundedAssetId = _fundAsset();
        vm.prank(admin);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeAssetPool.NotActive.selector, fundedAssetId)
        );
        pool.addAssetDocument(fundedAssetId, keccak256("document"), INSPECTION_DOCUMENT);

        uint256 activeAssetId = _activateAsset();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        pool.addAssetDocument(activeAssetId, keccak256("document"), INSPECTION_DOCUMENT);

        vm.prank(admin);
        vm.expectRevert(CooperativeAssetPool.InvalidDocumentHash.selector);
        pool.addAssetDocument(activeAssetId, bytes32(0), INSPECTION_DOCUMENT);

        vm.prank(admin);
        vm.expectRevert(CooperativeAssetPool.InvalidDocumentType.selector);
        pool.addAssetDocument(activeAssetId, keccak256("document"), bytes32(0));
    }

    // ---- revenue and claims ----

    function test_ActiveAssetAcceptsRevenueAndUpdatesAccounting() public {
        uint256 assetId = _activateAsset();
        uint128 amount = 10_000e6;
        bytes32 reportHash = keccak256("january-report");
        uint256 expectedRevenuePerUnit = uint256(amount) * 1e18 / TARGET;
        uint256 poolBalanceBefore = token.balanceOf(address(pool));

        vm.expectEmit(true, false, false, true, address(pool));
        emit CooperativeAssetPool.RevenueDeposited(
            assetId, amount, reportHash, expectedRevenuePerUnit
        );
        vm.prank(admin);
        pool.depositRevenue(assetId, amount, reportHash);

        CooperativeAssetPool.Asset memory asset = pool.getAsset(assetId);
        assertEq(asset.totalRevenueDeposited, amount);
        assertEq(pool.revenuePerUnit(assetId), expectedRevenuePerUnit);
        assertEq(token.balanceOf(address(pool)) - poolBalanceBefore, amount);
    }

    function test_DepositRevenueValidatesOwnerStateAmountAndReport() public {
        uint256 fundedAssetId = _fundAsset();
        vm.prank(admin);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeAssetPool.NotActive.selector, fundedAssetId)
        );
        pool.depositRevenue(fundedAssetId, 1e6, keccak256("report"));

        uint256 activeAssetId = _activateAsset();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        pool.depositRevenue(activeAssetId, 1e6, keccak256("report"));

        vm.prank(admin);
        vm.expectRevert(CooperativeAssetPool.ZeroAmount.selector);
        pool.depositRevenue(activeAssetId, 0, keccak256("report"));

        vm.prank(admin);
        vm.expectRevert(CooperativeAssetPool.InvalidReportHash.selector);
        pool.depositRevenue(activeAssetId, 1e6, bytes32(0));
    }

    function test_MembersClaimRevenueProportionally() public {
        uint256 assetId = _activateAsset();
        _depositRevenue(assetId, 10_000e6);

        assertEq(pool.claimableRevenue(assetId, alice), 4_000e6);
        assertEq(pool.claimableRevenue(assetId, bob), 6_000e6);

        vm.expectEmit(true, true, false, true, address(pool));
        emit CooperativeAssetPool.RevenueClaimed(assetId, alice, 4_000e6);
        vm.prank(alice);
        pool.claimRevenue(assetId);
        vm.prank(bob);
        pool.claimRevenue(assetId);

        CooperativeAssetPool.Asset memory asset = pool.getAsset(assetId);
        assertEq(asset.totalRevenueClaimed, 10_000e6);
        assertEq(pool.claimableRevenue(assetId, alice), 0);
        assertEq(pool.claimableRevenue(assetId, bob), 0);
    }

    function test_ClaimAcrossMultipleDepositsAndLateClaimer() public {
        uint256 assetId = _activateAsset();
        _depositRevenue(assetId, 10_000e6);

        vm.prank(alice);
        pool.claimRevenue(assetId);
        assertEq(pool.rewardDebt(assetId, alice), 4_000e6);

        _depositRevenue(assetId, 5_000e6);
        assertEq(pool.claimableRevenue(assetId, alice), 2_000e6);
        assertEq(pool.claimableRevenue(assetId, bob), 9_000e6);

        vm.prank(alice);
        pool.claimRevenue(assetId);
        vm.prank(bob);
        pool.claimRevenue(assetId);

        assertEq(pool.getAsset(assetId).totalRevenueClaimed, 15_000e6);
    }

    function test_ClaimCannotRepeatWithoutNewRevenue() public {
        uint256 assetId = _activateAsset();
        _depositRevenue(assetId, 10_000e6);
        vm.prank(alice);
        pool.claimRevenue(assetId);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeAssetPool.NothingToClaim.selector, assetId, alice)
        );
        pool.claimRevenue(assetId);
    }

    function test_SuspendedMemberCanStillClaimRevenue() public {
        uint256 assetId = _activateAsset();
        _depositRevenue(assetId, 10_000e6);
        vm.prank(admin);
        registry.suspendMember(alice);

        vm.prank(alice);
        pool.claimRevenue(assetId);
        assertEq(pool.rewardDebt(assetId, alice), 4_000e6);
    }

    function test_RoundingDustRemainsInPool() public {
        vm.prank(admin);
        uint256 assetId = pool.createAsset("ipfs://rounding", 3e6, deadline);
        vm.prank(alice);
        pool.contribute(assetId, 1e6);
        vm.prank(bob);
        pool.contribute(assetId, 2e6);
        vm.prank(admin);
        pool.activateAsset(assetId, keccak256("document"));
        _depositRevenue(assetId, 1e6);

        vm.prank(alice);
        pool.claimRevenue(assetId);
        vm.prank(bob);
        pool.claimRevenue(assetId);

        assertEq(pool.getAsset(assetId).totalRevenueClaimed, 1e6 - 1);
        assertEq(token.balanceOf(address(pool)), 3e6 + 1);
    }

    // ---- closure ----

    function test_CloseRejectsFurtherWritesButPreservesClaims() public {
        uint256 assetId = _activateAsset();
        _depositRevenue(assetId, 10_000e6);

        vm.expectEmit(true, false, false, true, address(pool));
        emit CooperativeAssetPool.AssetClosed(assetId);
        vm.prank(admin);
        pool.closeAsset(assetId);

        assertEq(
            uint8(pool.getAsset(assetId).status), uint8(CooperativeAssetPool.AssetStatus.Closed)
        );

        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(CooperativeAssetPool.NotActive.selector, assetId));
        pool.depositRevenue(assetId, 1e6, keccak256("report"));

        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(CooperativeAssetPool.NotActive.selector, assetId));
        pool.addAssetDocument(assetId, keccak256("document"), INSPECTION_DOCUMENT);

        vm.prank(alice);
        pool.claimRevenue(assetId);
        assertEq(pool.rewardDebt(assetId, alice), 4_000e6);
    }

    function test_CloseRequiresOwnerAndActiveState() public {
        uint256 fundedAssetId = _fundAsset();
        vm.prank(admin);
        vm.expectRevert(
            abi.encodeWithSelector(CooperativeAssetPool.NotActive.selector, fundedAssetId)
        );
        pool.closeAsset(fundedAssetId);

        uint256 activeAssetId = _activateAsset();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        pool.closeAsset(activeAssetId);
    }

    // ---- views ----

    function test_RemainingCapacityZeroWhenNotFunding() public {
        uint256 assetId = _failedCampaignWithContributions();
        assertEq(pool.remainingCapacity(assetId), 0);
    }

    function test_GetAssetUnknownReverts() public {
        vm.expectRevert(abi.encodeWithSelector(CooperativeAssetPool.AssetNotFound.selector, 7));
        pool.getAsset(7);
    }
}
