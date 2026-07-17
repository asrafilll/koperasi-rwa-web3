import { createKopAssetPublicClient } from "@repo/chain";
import { chainConfig } from "@repo/config";

export const publicClient = createKopAssetPublicClient(chainConfig);
