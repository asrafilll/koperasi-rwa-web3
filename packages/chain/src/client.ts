import { createPublicClient, defineChain, http } from "viem";

export type PublicClientConfig = {
  chainId: number;
  rpcUrl: string;
};

export function createKopAssetPublicClient(config: PublicClientConfig) {
  const chain = defineChain({
    id: config.chainId,
    name: config.chainId === 31337 ? "Anvil" : "KopAsset Testnet",
    nativeCurrency: { decimals: 18, name: "Test Ether", symbol: "ETH" },
    rpcUrls: { default: { http: [config.rpcUrl] } },
    testnet: true,
  });

  return createPublicClient({
    chain,
    transport: http(config.rpcUrl, { retryCount: 2, timeout: 10_000 }),
  });
}
