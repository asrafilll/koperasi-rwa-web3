// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";

interface ICooperativeRegistry {
    function isActiveMember(address account) external view returns (bool);
}

/// @title CooperativeAssetPool
/// @notice Testnet-only campaign, asset-document, and simulated-revenue accounting.
/// @dev Token and registry addresses are immutable; no proxies. Contributions
///      that would exceed the target revert with ExceedsTarget — the UI reads
///      remainingCapacity(assetId) and sends exact amounts. Revenue uses cumulative
///      per-contribution-unit accounting, so no member loops are required.
contract CooperativeAssetPool is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;
    using SafeCast for uint256;

    /// @notice Precision used by cumulative revenue-per-contribution-unit accounting.
    uint256 public constant REWARD_PRECISION = 1e18;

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
    mapping(uint256 assetId => bytes32 documentHash) public acquisitionDocumentHash;
    mapping(uint256 assetId => uint256 amount) public revenuePerUnit;
    mapping(uint256 assetId => mapping(address member => uint256 amount)) public rewardDebt;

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
    event AssetActivated(uint256 indexed assetId, bytes32 acquisitionDocumentHash);
    event AssetDocumentRegistered(
        uint256 indexed assetId, bytes32 documentHash, bytes32 documentType, uint64 registeredAt
    );
    event RevenueDeposited(
        uint256 indexed assetId, uint128 amount, bytes32 reportHash, uint256 newRevenuePerUnit
    );
    event RevenueClaimed(uint256 indexed assetId, address indexed member, uint128 amount);
    event AssetClosed(uint256 indexed assetId);

    /// @notice A required address was zero.
    error ZeroAddress();
    /// @notice A token amount was zero.
    error ZeroAmount();
    /// @notice An asset funding target was zero.
    error InvalidTarget();
    /// @notice An asset funding deadline was not in the future.
    error InvalidDeadline();
    /// @notice The requested asset does not exist.
    error AssetNotFound(uint256 assetId);
    /// @notice The caller is not an active cooperative member.
    error NotActiveMember(address account);
    /// @notice The asset is not accepting contributions.
    error NotFunding(uint256 assetId);
    /// @notice The asset is not eligible for refunds.
    error NotFailed(uint256 assetId);
    /// @notice The asset has not reached the Funded state.
    error NotFunded(uint256 assetId);
    /// @notice The asset is not in the Active state.
    error NotActive(uint256 assetId);
    /// @notice The funding deadline has passed.
    error DeadlinePassed(uint256 assetId);
    /// @notice The funding deadline has not been reached.
    error DeadlineNotReached(uint256 assetId);
    /// @notice The contribution exceeds the campaign's remaining capacity.
    error ExceedsTarget(uint256 assetId, uint128 remainingCapacity);
    /// @notice The caller has no refundable contribution for the asset.
    error NothingToRefund(uint256 assetId, address member);
    /// @notice The caller has no newly accrued revenue to claim.
    error NothingToClaim(uint256 assetId, address member);
    /// @notice A document commitment cannot use the zero hash.
    error InvalidDocumentHash();
    /// @notice A document type cannot use the zero tag.
    error InvalidDocumentType();
    /// @notice A revenue report commitment cannot use the zero hash.
    error InvalidReportHash();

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

    /// @notice Activates a fully funded asset and commits its acquisition document hash.
    /// @param assetId Asset to activate.
    /// @param documentHash SHA-256 or equivalent commitment computed offchain.
    function activateAsset(uint256 assetId, bytes32 documentHash) external onlyOwner {
        Asset storage asset = _requireAsset(assetId);
        if (asset.status != AssetStatus.Funded) revert NotFunded(assetId);
        if (documentHash == bytes32(0)) revert InvalidDocumentHash();

        asset.status = AssetStatus.Active;
        asset.activatedAt = block.timestamp.toUint64();
        acquisitionDocumentHash[assetId] = documentHash;

        emit AssetActivated(assetId, documentHash);
    }

    /// @notice Registers an additional document commitment for an Active asset.
    /// @dev The document itself remains offchain; events are indexed for history.
    function addAssetDocument(uint256 assetId, bytes32 documentHash, bytes32 documentType)
        external
        onlyOwner
    {
        Asset storage asset = _requireAsset(assetId);
        if (asset.status != AssetStatus.Active) revert NotActive(assetId);
        if (documentHash == bytes32(0)) revert InvalidDocumentHash();
        if (documentType == bytes32(0)) revert InvalidDocumentType();

        emit AssetDocumentRegistered(
            assetId, documentHash, documentType, block.timestamp.toUint64()
        );
    }

    /// @notice Deposits simulated distributable revenue for an Active asset.
    /// @dev Rounding dust remains in the pool permanently; the MVP has no sweep function.
    function depositRevenue(uint256 assetId, uint128 amount, bytes32 reportHash)
        external
        onlyOwner
    {
        Asset storage asset = _requireAsset(assetId);
        if (asset.status != AssetStatus.Active) revert NotActive(assetId);
        if (amount == 0) revert ZeroAmount();
        if (reportHash == bytes32(0)) revert InvalidReportHash();

        uint256 newRevenuePerUnit = revenuePerUnit[assetId]
            + Math.mulDiv(uint256(amount), REWARD_PRECISION, asset.totalContributed);

        asset.totalRevenueDeposited += amount;
        revenuePerUnit[assetId] = newRevenuePerUnit;

        emit RevenueDeposited(assetId, amount, reportHash, newRevenuePerUnit);

        token.safeTransferFrom(msg.sender, address(this), amount);
    }

    /// @notice Returns revenue accrued but not yet claimed by a contributor.
    function claimableRevenue(uint256 assetId, address member) public view returns (uint256) {
        _requireAsset(assetId);
        return _accruedRevenue(assetId, member) - rewardDebt[assetId][member];
    }

    /// @notice Claims all revenue currently accrued by the caller.
    /// @dev Claims remain available after suspension and after the asset is Closed.
    function claimRevenue(uint256 assetId) external nonReentrant {
        Asset storage asset = _requireAsset(assetId);
        uint256 accrued = _accruedRevenue(assetId, msg.sender);
        uint256 amount = accrued - rewardDebt[assetId][msg.sender];
        if (amount == 0) revert NothingToClaim(assetId, msg.sender);

        uint128 amount128 = amount.toUint128();
        rewardDebt[assetId][msg.sender] = accrued;
        asset.totalRevenueClaimed += amount128;

        emit RevenueClaimed(assetId, msg.sender, amount128);

        token.safeTransfer(msg.sender, amount128);
    }

    /// @notice Closes an Active asset while preserving outstanding revenue claims.
    function closeAsset(uint256 assetId) external onlyOwner {
        Asset storage asset = _requireAsset(assetId);
        if (asset.status != AssetStatus.Active) revert NotActive(assetId);

        asset.status = AssetStatus.Closed;
        emit AssetClosed(assetId);
    }

    /// @notice Remaining amount a campaign can accept; the UI sends exact amounts.
    function remainingCapacity(uint256 assetId) external view returns (uint128) {
        Asset storage asset = _requireAsset(assetId);
        if (asset.status != AssetStatus.Funding) return 0;
        return asset.targetAmount - asset.totalContributed;
    }

    /// @notice Returns the complete stored state for an existing asset.
    function getAsset(uint256 assetId) external view returns (Asset memory) {
        return _requireAsset(assetId);
    }

    function _accruedRevenue(uint256 assetId, address member) private view returns (uint256) {
        return
            Math.mulDiv(contributionOf[assetId][member], revenuePerUnit[assetId], REWARD_PRECISION);
    }

    function _requireAsset(uint256 assetId) private view returns (Asset storage asset) {
        asset = _assets[assetId];
        if (asset.status == AssetStatus.None) revert AssetNotFound(assetId);
    }
}
