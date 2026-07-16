// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Script} from "forge-std/Script.sol";
import {CooperativeAssetPool} from "src/CooperativeAssetPool.sol";

/// @notice Finalizes the seeded underfunded campaign after local Anvil time is advanced.
contract FinalizeFailedLocal is Script {
    uint256 internal constant ANVIL_KEY_0 =
        0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80;

    function run(address poolAddress, uint256 assetId) external {
        uint256 callerKey = vm.envOr("DEPLOYER_PRIVATE_KEY", ANVIL_KEY_0);
        vm.startBroadcast(callerKey);
        CooperativeAssetPool(poolAddress).finalizeFailedCampaign(assetId);
        vm.stopBroadcast();
    }
}
