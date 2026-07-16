// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {StdInvariant} from "forge-std/StdInvariant.sol";
import {Test} from "forge-std/Test.sol";
import {MockUSD} from "src/MockUSD.sol";
import {CooperativeRegistry} from "src/CooperativeRegistry.sol";
import {CooperativeAssetPool, ICooperativeRegistry} from "src/CooperativeAssetPool.sol";

contract CooperativeAssetPoolHandler is Test {
    bytes32 internal constant INSPECTION_DOCUMENT = "inspection";

    MockUSD public immutable token;
    CooperativeRegistry public immutable registry;
    CooperativeAssetPool public immutable pool;
    address public immutable admin;
    address public immutable outsider;

    address[] internal members;

    uint256 public ghostTotalContributed;
    uint256 public ghostTotalRefunded;
    uint256 public ghostRevenueDeposited;
    uint256 public ghostRevenueClaimed;
    bool public unauthorizedContributionSucceeded;

    mapping(uint256 assetId => bool value) public everFailed;
    mapping(uint256 assetId => bool value) public everClosed;
    mapping(uint256 assetId => uint128 amount) public revenueAtClose;

    constructor(
        MockUSD token_,
        CooperativeRegistry registry_,
        CooperativeAssetPool pool_,
        address admin_,
        address outsider_,
        address[] memory members_
    ) {
        token = token_;
        registry = registry_;
        pool = pool_;
        admin = admin_;
        outsider = outsider_;
        members = members_;
    }

    function createAsset(uint128 targetSeed, uint32 durationSeed) external {
        uint128 target = uint128(bound(targetSeed, 1e6, 1_000_000e6));
        uint64 duration = uint64(bound(durationSeed, 1, 30 days));
        vm.prank(admin);
        pool.createAsset("ipfs://invariant", target, uint64(block.timestamp) + duration);
    }

    function contribute(uint256 assetSeed, uint256 actorSeed, uint128 amountSeed) external {
        uint256 count = pool.nextAssetId();
        if (count == 0) return;

        uint256 assetId = assetSeed % count;
        CooperativeAssetPool.Asset memory asset = pool.getAsset(assetId);
        if (
            asset.status != CooperativeAssetPool.AssetStatus.Funding
                || block.timestamp >= asset.fundingDeadline
        ) return;

        uint128 remaining = pool.remainingCapacity(assetId);
        if (remaining == 0) return;

        address actor = _actor(actorSeed);
        uint128 amount = uint128(bound(amountSeed, 1, remaining));
        bool activeBeforeCall = registry.isActiveMember(actor);

        vm.prank(actor);
        try pool.contribute(assetId, amount) {
            ghostTotalContributed += amount;
            if (!activeBeforeCall) unauthorizedContributionSucceeded = true;
        } catch {}
    }

    function fundAsset(uint256 assetSeed, uint256 memberSeed) external {
        uint256 count = pool.nextAssetId();
        if (count == 0) return;

        uint256 assetId = assetSeed % count;
        CooperativeAssetPool.Asset memory asset = pool.getAsset(assetId);
        if (
            asset.status != CooperativeAssetPool.AssetStatus.Funding
                || block.timestamp >= asset.fundingDeadline
        ) return;

        address member = _activeMember(memberSeed);
        if (member == address(0)) return;

        uint128 amount = pool.remainingCapacity(assetId);
        vm.prank(member);
        pool.contribute(assetId, amount);
        ghostTotalContributed += amount;
    }

    function advanceTime(uint32 durationSeed) external {
        vm.warp(block.timestamp + bound(durationSeed, 1, 45 days));
    }

    function finalizeFailedCampaign(uint256 assetSeed) external {
        uint256 count = pool.nextAssetId();
        if (count == 0) return;

        uint256 assetId = assetSeed % count;
        CooperativeAssetPool.Asset memory asset = pool.getAsset(assetId);
        if (
            asset.status != CooperativeAssetPool.AssetStatus.Funding
                || block.timestamp < asset.fundingDeadline
        ) return;

        pool.finalizeFailedCampaign(assetId);
        everFailed[assetId] = true;
    }

    function refund(uint256 assetSeed, uint256 actorSeed) external {
        uint256 count = pool.nextAssetId();
        if (count == 0) return;

        uint256 assetId = assetSeed % count;
        if (pool.getAsset(assetId).status != CooperativeAssetPool.AssetStatus.Failed) return;

        address actor = _actor(actorSeed);
        uint128 amount = pool.contributionOf(assetId, actor);
        if (amount == 0) return;

        vm.prank(actor);
        pool.refund(assetId);
        ghostTotalRefunded += amount;
    }

    function activateAsset(uint256 assetSeed, bytes32 documentSeed) external {
        uint256 count = pool.nextAssetId();
        if (count == 0) return;

        uint256 assetId = assetSeed % count;
        if (pool.getAsset(assetId).status != CooperativeAssetPool.AssetStatus.Funded) return;

        vm.prank(admin);
        pool.activateAsset(assetId, keccak256(abi.encode(assetId, documentSeed)));
    }

    function addAssetDocument(uint256 assetSeed, bytes32 documentSeed) external {
        uint256 count = pool.nextAssetId();
        if (count == 0) return;

        uint256 assetId = assetSeed % count;
        if (pool.getAsset(assetId).status != CooperativeAssetPool.AssetStatus.Active) return;

        vm.prank(admin);
        pool.addAssetDocument(
            assetId, keccak256(abi.encode("document", documentSeed)), INSPECTION_DOCUMENT
        );
    }

    function depositRevenue(uint256 assetSeed, uint128 amountSeed) external {
        uint256 count = pool.nextAssetId();
        if (count == 0) return;

        uint256 assetId = assetSeed % count;
        CooperativeAssetPool.Asset memory asset = pool.getAsset(assetId);
        if (asset.status != CooperativeAssetPool.AssetStatus.Active) return;

        uint256 available = token.balanceOf(admin);
        uint256 remaining = type(uint128).max - asset.totalRevenueDeposited;
        uint256 maximum = available < remaining ? available : remaining;
        if (maximum == 0) return;

        uint128 amount = uint128(bound(amountSeed, 1, maximum));
        vm.prank(admin);
        pool.depositRevenue(assetId, amount, keccak256(abi.encode("report", amountSeed)));
        ghostRevenueDeposited += amount;
    }

    function claimRevenue(uint256 assetSeed, uint256 actorSeed) external {
        uint256 count = pool.nextAssetId();
        if (count == 0) return;

        uint256 assetId = assetSeed % count;
        address actor = _actor(actorSeed);
        uint256 amount = pool.claimableRevenue(assetId, actor);
        if (amount == 0) return;

        vm.prank(actor);
        pool.claimRevenue(assetId);
        ghostRevenueClaimed += amount;
    }

    function closeAsset(uint256 assetSeed) external {
        uint256 count = pool.nextAssetId();
        if (count == 0) return;

        uint256 assetId = assetSeed % count;
        if (pool.getAsset(assetId).status != CooperativeAssetPool.AssetStatus.Active) return;

        vm.prank(admin);
        pool.closeAsset(assetId);
        everClosed[assetId] = true;
        revenueAtClose[assetId] = pool.getAsset(assetId).totalRevenueDeposited;
    }

    function toggleMemberStatus(uint256 memberSeed) external {
        address member = members[memberSeed % members.length];
        vm.prank(admin);
        if (registry.isActiveMember(member)) {
            registry.suspendMember(member);
        } else {
            registry.activateMember(member);
        }
    }

    function actorCount() external view returns (uint256) {
        return members.length + 1;
    }

    function actorAt(uint256 index) external view returns (address) {
        return _actor(index);
    }

    function _actor(uint256 seed) private view returns (address) {
        uint256 index = seed % (members.length + 1);
        return index == members.length ? outsider : members[index];
    }

    function _activeMember(uint256 seed) private view returns (address) {
        uint256 start = seed % members.length;
        for (uint256 offset = 0; offset < members.length; offset++) {
            address member = members[(start + offset) % members.length];
            if (registry.isActiveMember(member)) return member;
        }
        return address(0);
    }
}

contract CooperativeAssetPoolInvariantTest is StdInvariant, Test {
    MockUSD internal token;
    CooperativeRegistry internal registry;
    CooperativeAssetPool internal pool;
    CooperativeAssetPoolHandler internal handler;

    address internal admin = makeAddr("admin");
    address internal outsider = makeAddr("outsider");
    address[] internal members;

    function setUp() public {
        token = new MockUSD(admin);
        registry = new CooperativeRegistry(admin);
        pool = new CooperativeAssetPool(token, ICooperativeRegistry(address(registry)), admin);

        for (uint256 i = 0; i < 4; i++) {
            address member = makeAddr(string(abi.encodePacked("member", i)));
            members.push(member);
            vm.startPrank(admin);
            registry.addMember(member, keccak256(abi.encode("member", i)));
            token.mint(member, type(uint128).max);
            vm.stopPrank();
            vm.prank(member);
            token.approve(address(pool), type(uint256).max);
        }

        vm.startPrank(admin);
        registry.suspendMember(members[3]);
        token.mint(admin, type(uint128).max);
        vm.stopPrank();
        vm.prank(admin);
        token.approve(address(pool), type(uint256).max);

        vm.prank(admin);
        token.mint(outsider, type(uint128).max);
        vm.prank(outsider);
        token.approve(address(pool), type(uint256).max);

        handler = new CooperativeAssetPoolHandler(token, registry, pool, admin, outsider, members);
        handler.createAsset(100_000e6, 30 days);

        targetContract(address(handler));
        bytes4[] memory selectors = new bytes4[](11);
        selectors[0] = handler.createAsset.selector;
        selectors[1] = handler.contribute.selector;
        selectors[2] = handler.fundAsset.selector;
        selectors[3] = handler.advanceTime.selector;
        selectors[4] = handler.finalizeFailedCampaign.selector;
        selectors[5] = handler.refund.selector;
        selectors[6] = handler.activateAsset.selector;
        selectors[7] = handler.addAssetDocument.selector;
        selectors[8] = handler.depositRevenue.selector;
        selectors[9] = handler.claimRevenue.selector;
        selectors[10] = handler.closeAsset.selector;
        targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));
    }

    function invariant_AccountingBoundsHold() public view {
        uint256 count = pool.nextAssetId();
        for (uint256 assetId = 0; assetId < count; assetId++) {
            CooperativeAssetPool.Asset memory asset = pool.getAsset(assetId);
            assertLe(asset.totalContributed, asset.targetAmount);
            assertLe(asset.totalRevenueClaimed, asset.totalRevenueDeposited);
        }
        assertLe(handler.ghostTotalRefunded(), handler.ghostTotalContributed());
        assertLe(handler.ghostRevenueClaimed(), handler.ghostRevenueDeposited());
    }

    function invariant_PoolRemainsSolvent() public view {
        uint256 obligations;
        uint256 count = pool.nextAssetId();
        uint256 actors = handler.actorCount();

        for (uint256 assetId = 0; assetId < count; assetId++) {
            CooperativeAssetPool.Asset memory asset = pool.getAsset(assetId);
            obligations += asset.totalRevenueDeposited - asset.totalRevenueClaimed;

            if (asset.status == CooperativeAssetPool.AssetStatus.Failed) {
                for (uint256 actorIndex = 0; actorIndex < actors; actorIndex++) {
                    obligations += pool.contributionOf(assetId, handler.actorAt(actorIndex));
                }
            }
        }

        assertGe(token.balanceOf(address(pool)), obligations);
    }

    function invariant_TerminalStatesRemainTerminal() public view {
        uint256 count = pool.nextAssetId();
        for (uint256 assetId = 0; assetId < count; assetId++) {
            CooperativeAssetPool.Asset memory asset = pool.getAsset(assetId);
            if (handler.everFailed(assetId)) {
                assertEq(uint8(asset.status), uint8(CooperativeAssetPool.AssetStatus.Failed));
            }
            if (handler.everClosed(assetId)) {
                assertEq(uint8(asset.status), uint8(CooperativeAssetPool.AssetStatus.Closed));
                assertEq(asset.totalRevenueDeposited, handler.revenueAtClose(assetId));
            }
        }
    }

    function invariant_NonActiveMembersNeverContributeSuccessfully() public view {
        assertFalse(handler.unauthorizedContributionSucceeded());
    }
}
