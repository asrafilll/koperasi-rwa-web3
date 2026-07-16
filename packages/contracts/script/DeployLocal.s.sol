// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Script, console} from "forge-std/Script.sol";
import {MockUSD} from "src/MockUSD.sol";
import {CooperativeRegistry} from "src/CooperativeRegistry.sol";
import {CooperativeAssetPool, ICooperativeRegistry} from "src/CooperativeAssetPool.sol";

/// @notice Deploys and seeds the KopAsset contract set against a fresh local Anvil node.
/// @dev Uses DEPLOYER_PRIVATE_KEY when set; falls back to Anvil's first dev key.
contract DeployLocal is Script {
    struct Deployment {
        MockUSD token;
        CooperativeRegistry registry;
        CooperativeAssetPool pool;
        uint256 fundingAssetId;
        uint256 activeAssetId;
        uint256 refundableAssetId;
    }

    // Anvil account #0 — publicly known dev key, local use only.
    uint256 internal constant ANVIL_KEY_0 =
        0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80;
    bytes32 internal constant INSPECTION_DOCUMENT = "inspection";
    string internal constant ANVIL_MNEMONIC =
        "test test test test test test test test test test test junk";

    function run() external {
        uint256 deployerKey = vm.envOr("DEPLOYER_PRIVATE_KEY", ANVIL_KEY_0);
        address deployer = vm.addr(deployerKey);
        uint256[3] memory memberKeys = [
            vm.deriveKey(ANVIL_MNEMONIC, 1),
            vm.deriveKey(ANVIL_MNEMONIC, 2),
            vm.deriveKey(ANVIL_MNEMONIC, 3)
        ];
        address[4] memory memberAccounts = [
            vm.addr(memberKeys[0]),
            vm.addr(memberKeys[1]),
            vm.addr(memberKeys[2]),
            vm.addr(vm.deriveKey(ANVIL_MNEMONIC, 4))
        ];

        Deployment memory deployment = _deployAndConfigure(deployerKey, deployer, memberAccounts);
        _seedContributions(deployment, memberKeys);
        _activateAndDepositRevenue(deployment, deployerKey);
        _logDeployment(deployment, deployer);
    }

    function _deployAndConfigure(uint256 deployerKey, address deployer, address[4] memory members)
        internal
        returns (Deployment memory deployment)
    {
        vm.startBroadcast(deployerKey);
        deployment.token = new MockUSD(deployer);
        deployment.registry = new CooperativeRegistry(deployer);
        deployment.pool = new CooperativeAssetPool(
            deployment.token, ICooperativeRegistry(address(deployment.registry)), deployer
        );

        deployment.registry.addMember(members[0], keccak256("member-alice-johnson"));
        deployment.registry.addMember(members[1], keccak256("member-bob-williams"));
        deployment.registry.addMember(members[2], keccak256("member-carol-miller"));
        deployment.registry.addMember(members[3], keccak256("member-david-brown"));
        deployment.registry.suspendMember(members[3]);

        deployment.token.mint(members[0], 200_000e6);
        deployment.token.mint(members[1], 200_000e6);
        deployment.token.mint(members[2], 100_000e6);
        deployment.token.mint(members[3], 10_000e6);
        deployment.token.mint(deployer, 25_000e6);

        uint64 standardDeadline = uint64(block.timestamp + 30 days);
        deployment.fundingAssetId =
            deployment.pool.createAsset("ipfs://cascade-roasters", 100_000e6, standardDeadline);
        deployment.activeAssetId =
            deployment.pool.createAsset("ipfs://prairie-grain-mill", 150_000e6, standardDeadline);
        deployment.refundableAssetId = deployment.pool
        .createAsset("ipfs://penobscot-cold-storage", 200_000e6, standardDeadline);
        vm.stopBroadcast();
    }

    function _seedContributions(Deployment memory deployment, uint256[3] memory memberKeys)
        internal
    {
        vm.startBroadcast(memberKeys[0]);
        deployment.token.approve(address(deployment.pool), type(uint256).max);
        deployment.pool.contribute(deployment.fundingAssetId, 40_000e6);
        deployment.pool.contribute(deployment.activeAssetId, 60_000e6);
        deployment.pool.contribute(deployment.refundableAssetId, 30_000e6);
        vm.stopBroadcast();

        vm.startBroadcast(memberKeys[1]);
        deployment.token.approve(address(deployment.pool), type(uint256).max);
        deployment.pool.contribute(deployment.activeAssetId, 90_000e6);
        deployment.pool.contribute(deployment.refundableAssetId, 20_000e6);
        vm.stopBroadcast();

        vm.startBroadcast(memberKeys[2]);
        deployment.token.approve(address(deployment.pool), type(uint256).max);
        deployment.pool.contribute(deployment.fundingAssetId, 28_500e6);
        vm.stopBroadcast();
    }

    function _activateAndDepositRevenue(Deployment memory deployment, uint256 deployerKey)
        internal
    {
        vm.startBroadcast(deployerKey);
        deployment.pool
            .activateAsset(deployment.activeAssetId, keccak256("prairie-grain-mill-acquisition"));
        deployment.pool
            .addAssetDocument(
                deployment.activeAssetId,
                keccak256("prairie-grain-mill-inspection"),
                INSPECTION_DOCUMENT
            );
        deployment.token.approve(address(deployment.pool), type(uint256).max);
        deployment.pool
            .depositRevenue(deployment.activeAssetId, 15_000e6, keccak256("prairie-2026-q2-report"));
        vm.stopBroadcast();
    }

    function _logDeployment(Deployment memory deployment, address deployer) internal pure {
        console.log("Deployer:            %s", deployer);
        console.log("MockUSD:             %s", address(deployment.token));
        console.log("CooperativeRegistry: %s", address(deployment.registry));
        console.log("CooperativeAssetPool:%s", address(deployment.pool));
        console.log("Funding asset ID:     %s", deployment.fundingAssetId);
        console.log("Active asset ID:      %s", deployment.activeAssetId);
        console.log("Refundable asset ID:  %s", deployment.refundableAssetId);
        console.log(
            "Advance Anvil by 30 days, then finalize asset %s to enable refunds.",
            deployment.refundableAssetId
        );
    }
}
