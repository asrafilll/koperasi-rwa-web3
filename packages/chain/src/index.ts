export * from "./abis";

export type ContractAddress = `0x${string}`;

export type ContractAddresses = Readonly<{
  assetPool: ContractAddress;
  mockUsd: ContractAddress;
  registry: ContractAddress;
}>;
