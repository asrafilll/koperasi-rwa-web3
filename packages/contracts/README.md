# @repo/contracts

Foundry project for the KopAsset smart contracts.

- `MockUSD.sol` — 6-decimal demo ERC-20 with a rate-limited faucet (10,000 mUSD / 1-day cooldown). Testnet only.
- `CooperativeRegistry.sol` — member eligibility registry; stores only salted member-ID hashes, never PII.
- `CooperativeAssetPool.sol` — funding/refund state machine, document commitments, simulated revenue deposits, proportional pull claims, and closure.

## Toolchain

Requires Foundry `>= 1.7` (`solc 0.8.30`). Install with `foundryup` or `brew install foundry`.

Dependencies are git submodules pinned to release tags (`lib/openzeppelin-contracts` v5.4.0, `lib/forge-std` v1.11.0). After cloning:

```sh
git submodule update --init --recursive
```

## Commands

Run from `packages/contracts`:

```sh
forge build
forge test
forge fmt --check
forge lint
forge coverage
forge snapshot
pnpm export-abi
```

The pnpm scripts (`pnpm --filter @repo/contracts build|test|fmt:check|lint`) shell out to forge and no-op with a message when forge is not installed, so TS-only workflows keep working.

## Layout

```
src/                  contracts
test/unit/            exact behavior + revert paths
test/fuzz/            randomized input properties
test/invariant/       stateful solvency and terminal-state suites
script/               deploy scripts
abi/                  Foundry export workspace
../chain/src/abis/    committed typed ABIs for TypeScript consumers
```

## Local deploy

```sh
anvil
forge script script/DeployLocal.s.sol \
  --rpc-url http://127.0.0.1:8545 \
  --broadcast
```

The deployment uses Anvil's public development mnemonic to seed three active members, one suspended member, a funding campaign, an Active asset with a revenue deposit, and an underfunded campaign with refundable contributions. The last campaign cannot expire in the same block in which it is created, so finish the local seed after deployment:

```sh
cast rpc evm_increaseTime 2592001 --rpc-url http://127.0.0.1:8545
cast rpc evm_mine --rpc-url http://127.0.0.1:8545
forge script script/FinalizeFailedLocal.s.sol \
  --sig "run(address,uint256)" "$ASSET_POOL_ADDRESS" 2 \
  --rpc-url http://127.0.0.1:8545 \
  --broadcast
```

The deployer defaults to Anvil account 0. `DEPLOYER_PRIVATE_KEY` may override it for local-only runs. Never use the public Anvil mnemonic or keys outside local development.

## Design decisions

- Contributions that would push a campaign past its target revert with `ExceedsTarget`; the UI reads `remainingCapacity(assetId)` and sends exact amounts.
- Admin gating uses `Ownable2Step` (single co-op administrator for the MVP; multisig is a stretch goal).
- No upgradeable proxies. Token and registry addresses are immutable in the pool.
- Additional document commitments are accepted only while an asset is Active. Document types are short `bytes32` tags; files remain offchain.
- Revenue uses cumulative revenue per contribution unit at `1e18` precision. Rounding dust remains in the pool permanently; there is no sweep function.
- Closing stops new documents and revenue deposits but preserves outstanding claims.
