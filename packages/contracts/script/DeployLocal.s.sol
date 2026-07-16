// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Script, console} from "forge-std/Script.sol";
import {MockUSD} from "src/MockUSD.sol";
import {CooperativeRegistry} from "src/CooperativeRegistry.sol";
import {CooperativeAssetPool, ICooperativeRegistry} from "src/CooperativeAssetPool.sol";

/// @notice Deploys the KopAsset contract set against a local Anvil node.
///         Demo seeding (members, campaigns) is added in Phase 2.
/// @dev Uses DEPLOYER_PRIVATE_KEY when set; falls back to Anvil's first dev key.
contract DeployLocal is Script {
    // Anvil account #0 — publicly known dev key, local use only.
    uint256 internal constant ANVIL_KEY_0 =
        0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80;

    function run() external {
        uint256 deployerKey = vm.envOr("DEPLOYER_PRIVATE_KEY", ANVIL_KEY_0);
        address deployer = vm.addr(deployerKey);

        vm.startBroadcast(deployerKey);
        MockUSD token = new MockUSD(deployer);
        CooperativeRegistry registry = new CooperativeRegistry(deployer);
        CooperativeAssetPool pool =
            new CooperativeAssetPool(token, ICooperativeRegistry(address(registry)), deployer);
        vm.stopBroadcast();

        console.log("Deployer:            %s", deployer);
        console.log("MockUSD:             %s", address(token));
        console.log("CooperativeRegistry: %s", address(registry));
        console.log("CooperativeAssetPool:%s", address(pool));
    }
}
