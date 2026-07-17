import { mnemonicToAccount } from "viem/accounts";
import { describe, expect, it } from "vitest";
import { app } from "../../app";

const integration = process.env.RUN_INTEGRATION === "true" ? describe : describe.skip;
const account = mnemonicToAccount("test test test test test test test test test test test junk", {
  addressIndex: 1,
});
const domain = "localhost:8000";
const uri = `http://${domain}`;

integration("SIWE authentication", () => {
  it("creates a session from a real signature and rejects nonce replay", async () => {
    const nonce = await getNonce(31337);
    const message = createMessage({ chainId: 31337, domain, nonce });
    const signature = await account.signMessage({ message });
    const first = await verify({ chainId: 31337, message, signature });

    expect(first.status).toBe(200);
    expect(first.headers.get("set-cookie")).toContain("better-auth.session_token");
    expect(await first.json()).toEqual(expect.objectContaining({ success: true }));

    const cookie = first.headers.get("set-cookie")?.split(";")[0];
    const profile = await app.request("/members/me", {
      headers: cookie ? { cookie } : undefined,
    });
    expect(profile.status).toBe(200);
    const session = await app.request("/session", {
      headers: cookie ? { cookie } : undefined,
    });
    expect(await session.json()).toEqual(
      expect.objectContaining({
        session: expect.objectContaining({
          walletAddress: account.address,
          walletChainId: 31337,
        }),
      }),
    );

    const replay = await verify({ chainId: 31337, message, signature });
    expect(replay.status).toBe(401);
  });

  it("rejects a wrong domain", async () => {
    const nonce = await getNonce(31337);
    const message = createMessage({ chainId: 31337, domain: "evil.example", nonce });
    const signature = await account.signMessage({ message });
    expect((await verify({ chainId: 31337, message, signature })).status).toBe(401);
  });

  it("rejects a chain other than the configured testnet", async () => {
    const nonce = await getNonce(1);
    const message = createMessage({ chainId: 1, domain, nonce });
    const signature = await account.signMessage({ message });
    expect((await verify({ chainId: 1, message, signature })).status).toBe(401);
  });

  it("rejects expired messages and tampered signatures", async () => {
    const expiredNonce = await getNonce(31337);
    const expired = createMessage({
      chainId: 31337,
      domain,
      expirationTime: new Date(Date.now() - 60_000).toISOString(),
      nonce: expiredNonce,
    });
    expect(
      (
        await verify({
          chainId: 31337,
          message: expired,
          signature: await account.signMessage({ message: expired }),
        })
      ).status,
    ).toBe(401);

    const nonce = await getNonce(31337);
    const message = createMessage({ chainId: 31337, domain, nonce });
    const signature = await account.signMessage({ message: `${message}tampered` });
    expect((await verify({ chainId: 31337, message, signature })).status).toBe(401);
  });
});

async function getNonce(chainId: number) {
  const response = await app.request("/api/auth/siwe/nonce", {
    body: JSON.stringify({ chainId, walletAddress: account.address }),
    headers: { "content-type": "application/json", origin: uri },
    method: "POST",
  });
  expect(response.status).toBe(200);
  const body = (await response.json()) as { nonce: string };
  return body.nonce;
}

async function verify(input: { chainId: number; message: string; signature: `0x${string}` }) {
  return app.request("/api/auth/siwe/verify", {
    body: JSON.stringify({ ...input, walletAddress: account.address }),
    headers: { "content-type": "application/json", origin: uri },
    method: "POST",
  });
}

function createMessage(input: {
  chainId: number;
  domain: string;
  nonce: string;
  expirationTime?: string;
}) {
  const expiration = input.expirationTime ? `\nExpiration Time: ${input.expirationTime}` : "";
  return `${input.domain} wants you to sign in with your Ethereum account:\n${account.address}\n\nSign in to KopAsset. Testnet only.\n\nURI: ${uri}\nVersion: 1\nChain ID: ${input.chainId}\nNonce: ${input.nonce}\nIssued At: ${new Date().toISOString()}${expiration}`;
}
