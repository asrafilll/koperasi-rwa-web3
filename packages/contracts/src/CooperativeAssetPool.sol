// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface ICooperativeRegistry {
    function isActiveMember(address account) external view returns (bool);
}

/// @title CooperativeAssetPool
/// @notice Campaign state machine for cooperative productive-asset funding.
///         Phase 1 scope: Funding -> Funded | Failed, contributions, refunds.
///         Activation, document hashes, and revenue accounting arrive in Phase 2.
/// @dev Token and registry addresses are immutable; no proxies. Contributions
///      that would exceed the target revert with ExceedsTarget — the UI reads
///      remainingCapacity(assetId) and sends exact amounts.
contract CooperativeAssetPool is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum AssetStatus {
        None,
        Funding,
        Funded,
        Failed,
        Active,
        Closed
    }

    struct Asset {
        uint128 targetAmount;
        uint128 totalContributed;
        uint128 totalRevenueDeposited;
        uint128 totalRevenueClaimed;
        uint64 fundingDeadline;
        uint64 activatedAt;
        AssetStatus status;
        string metadataURI;
    }

    IERC20 public immutable token;
    ICooperativeRegistry public immutable registry;

    uint256 public nextAssetId;
    mapping(uint256 assetId => Asset asset) private _assets;
    mapping(uint256 assetId => mapping(address member => uint128 amount)) public contributionOf;

    event AssetCreated(
        uint256 indexed assetId, uint128 targetAmount, uint64 fundingDeadline, string metadataURI
    );
    event ContributionMade(
        uint256 indexed assetId,
        address indexed contributor,
        uint128 amount,
        uint128 totalContributed
    );
    event AssetFunded(uint256 indexed assetId, uint128 totalContributed);
    event CampaignFailed(uint256 indexed assetId, uint128 totalContributed);
    event ContributionRefunded(uint256 indexed assetId, address indexed member, uint128 amount);

    error ZeroAddress();
    error ZeroAmount();
    error InvalidTarget();
    error InvalidDeadline();
    error AssetNotFound(uint256 assetId);
    error NotActiveMember(address account);
    error NotFunding(uint256 assetId);
    error NotFailed(uint256 assetId);
    error DeadlinePassed(uint256 assetId);
    error DeadlineNotReached(uint256 assetId);
    error ExceedsTarget(uint256 assetId, uint128 remainingCapacity);
    error NothingToRefund(uint256 assetId, address member);

    constructor(IERC20 token_, ICooperativeRegistry registry_, address initialOwner)
        Ownable(initialOwner)
    {
        if (address(token_) == address(0) || address(registry_) == address(0)) {
            revert ZeroAddress();
        }
        token = token_;
        registry = registry_;
    }

    /// @notice Creates a funding campaign. Target and deadline are immutable afterwards.
    function createAsset(string calldata metadataURI, uint128 targetAmount, uint64 fundingDeadline)
        external
        onlyOwner
        returns (uint256 assetId)
    {
        if (targetAmount == 0) revert InvalidTarget();
        if (fundingDeadline <= block.timestamp) revert InvalidDeadline();

        assetId = nextAssetId++;
        Asset storage asset = _assets[assetId];
        asset.targetAmount = targetAmount;
        asset.fundingDeadline = fundingDeadline;
        asset.status = AssetStatus.Funding;
        asset.metadataURI = metadataURI;

        emit AssetCreated(assetId, targetAmount, fundingDeadline, metadataURI);
    }

    /// @notice Contributes mUSD to a funding campaign. Active members only.
    ///         Reaching the exact target flips the asset to Funded.
    function contribute(uint256 assetId, uint128 amount) external {
        Asset storage asset = _requireAsset(assetId);

        if (!registry.isActiveMember(msg.sender)) revert NotActiveMember(msg.sender);
        if (asset.status != AssetStatus.Funding) revert NotFunding(assetId);
        if (block.timestamp >= asset.fundingDeadline) revert DeadlinePassed(assetId);
        if (amount == 0) revert ZeroAmount();

        uint128 remaining = asset.targetAmount - asset.totalContributed;
        if (amount > remaining) revert ExceedsTarget(assetId, remaining);

        asset.totalContributed += amount;
        contributionOf[assetId][msg.sender] += amount;

        bool funded = asset.totalContributed == asset.targetAmount;
        if (funded) {
            asset.status = AssetStatus.Funded;
        }

        emit ContributionMade(assetId, msg.sender, amount, asset.totalContributed);
        if (funded) {
            emit AssetFunded(assetId, asset.totalContributed);
        }

        token.safeTransferFrom(msg.sender, address(this), amount);
    }

    /// @notice Marks an underfunded campaign as Failed once its deadline passes.
    ///         Callable by anyone so refunds never depend on the administrator.
    function finalizeFailedCampaign(uint256 assetId) external {
        Asset storage asset = _requireAsset(assetId);

        if (asset.status != AssetStatus.Funding) revert NotFunding(assetId);
        if (block.timestamp < asset.fundingDeadline) revert DeadlineNotReached(assetId);

        asset.status = AssetStatus.Failed;
        emit CampaignFailed(assetId, asset.totalContributed);
    }

    /// @notice Pull-based refund of the caller's full contribution to a Failed campaign.
    ///         Eligibility gated contribution, not refund: suspended members can still refund.
    function refund(uint256 assetId) external nonReentrant {
        Asset storage asset = _requireAsset(assetId);

        if (asset.status != AssetStatus.Failed) revert NotFailed(assetId);

        uint128 amount = contributionOf[assetId][msg.sender];
        if (amount == 0) revert NothingToRefund(assetId, msg.sender);

        contributionOf[assetId][msg.sender] = 0;
        asset.totalContributed -= amount;

        emit ContributionRefunded(assetId, msg.sender, amount);

        token.safeTransfer(msg.sender, amount);
    }

    /// @notice Remaining amount a campaign can accept; the UI sends exact amounts.
    function remainingCapacity(uint256 assetId) external view returns (uint128) {
        Asset storage asset = _requireAsset(assetId);
        if (asset.status != AssetStatus.Funding) return 0;
        return asset.targetAmount - asset.totalContributed;
    }

    function getAsset(uint256 assetId) external view returns (Asset memory) {
        return _requireAsset(assetId);
    }

    function _requireAsset(uint256 assetId) private view returns (Asset storage asset) {
        asset = _assets[assetId];
        if (asset.status == AssetStatus.None) revert AssetNotFound(assetId);
    }
}
