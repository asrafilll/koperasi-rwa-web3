export type ContractInfo = {
  key: "mockUsd" | "registry" | "assetPool";
  name: string;
  address: string | undefined;
};

const explorerBaseUrl: string | undefined = import.meta.env.VITE_EXPLORER_URL;

export const chainId: string | undefined = import.meta.env.VITE_CHAIN_ID;

export const contracts: ContractInfo[] = [
  { key: "mockUsd", name: "MockUSD", address: import.meta.env.VITE_MOCK_USD_ADDRESS },
  { key: "registry", name: "CooperativeRegistry", address: import.meta.env.VITE_REGISTRY_ADDRESS },
  {
    key: "assetPool",
    name: "CooperativeAssetPool",
    address: import.meta.env.VITE_ASSET_POOL_ADDRESS,
  },
];

export function truncateAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function explorerAddressUrl(address: string): string | undefined {
  return explorerBaseUrl ? `${explorerBaseUrl.replace(/\/$/, "")}/address/${address}` : undefined;
}
