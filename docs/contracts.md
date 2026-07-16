# KopAsset Contracts

KopAsset is a public-testnet simulation. MockUSD (`mUSD`) has no monetary value, and contract records do not create legal cooperative membership, securities, ownership of an asset, or rights to real income.

## Contract set

- `MockUSD` is a six-decimal demo ERC-20 with a 10,000 mUSD faucet and one-day per-address cooldown.
- `CooperativeRegistry` stores wallet eligibility and salted member-ID hashes. Raw member identifiers and PII stay offchain.
- `CooperativeAssetPool` holds contributions and simulated revenue, enforces the asset lifecycle, commits document/report hashes, and lets members pull refunds or revenue claims.

The chain is authoritative for eligibility, contributions, refunds, asset status, revenue deposits, claims, and hashes. Future database projections are query aids, not stronger evidence than direct contract reads.

## Asset lifecycle

```text
Funding -- exact target --> Funded -- owner activates --> Active -- owner closes --> Closed
   |
   +-- deadline passes below target --> Failed -- contributors refund --> terminal
```

- The target and deadline are immutable after creation.
- Contributions that would exceed the remaining target revert.
- Only `Funded` assets can activate, and activation requires a nonzero acquisition-document hash.
- Only `Active` assets accept additional document commitments and revenue deposits.
- `Failed` never becomes `Active`; `Closed` never accepts documents or deposits.
- Claims remain available after a contributor is suspended and after an asset is closed.

## Document commitments

`activateAsset` stores the acquisition-document hash. `addAssetDocument` emits additional nonzero hashes with a nonzero `bytes32` type tag and timestamp. Additional documents are event-only by design so the contract never maintains an iterable document array.

Files, access control, and metadata remain offchain. A hash proves that a later file matches the committed bytes; it does not prove the document is authentic, complete, or truthful.

## Revenue accounting

Contribution ratios freeze when the campaign reaches its exact target. Revenue uses cumulative per-unit accounting:

```text
REWARD_PRECISION = 1e18

revenuePerUnit += depositedRevenue * REWARD_PRECISION / totalContributed
accrued(member) = contribution(member) * revenuePerUnit / REWARD_PRECISION
claimable(member) = accrued(member) - rewardDebt(member)
```

On a claim, the contract records the member's current accrued amount as `rewardDebt`, increments `totalRevenueClaimed`, then transfers mUSD. This checks-effects-interactions order plus `ReentrancyGuard` prevents repeated or reentrant claims. No operation loops over members.

Integer division can leave small rounding dust. Dust stays in the pool permanently; the MVP deliberately has no owner sweep function.

## Solvency and tests

The stateful invariant suite drives campaign creation, contributions, failure, refunds, activation, documents, revenue deposits, claims, and closure. It checks:

- `totalContributed <= targetAmount`
- `totalRevenueClaimed <= totalRevenueDeposited`
- total refunds never exceed lifetime gross contributions tracked by the test handler
- pool balance covers refundable contributions plus deposited-but-unclaimed revenue
- Failed and Closed states remain terminal
- inactive and unregistered wallets never contribute successfully

Run from `packages/contracts`:

```sh
forge fmt --check
forge lint
forge build
forge test
forge coverage
pnpm export-abi
```

Typed ABIs are exported to `packages/chain/src/abis` for later Viem/Wagmi consumers.

## Trust assumptions

- The owner registers genuine cooperative members.
- The owner uploads authentic documents and commits the correct hashes.
- Revenue reports and simulated deposits are truthful representations of the demo scenario.
- The physical asset exists and remains controlled by the fictional cooperative.
- MockUSD behaves as the trusted, non-fee-on-transfer demo token deployed with the pool.

These assumptions are not solved by blockchain. The events make the administrator's recorded actions auditable; they do not make offchain statements true.
