import { describe, expect, test } from "bun:test";
import { createNonceHasher, solvePow, toHex } from "../client/src/lib/pow";

const sha256 = (input: string) => new Bun.CryptoHasher("sha256").update(input).digest("hex");
const challenge = { challengeId: "abcdefghijklmnop", prefix: "abcdefghijklmnopqrstuvwx", difficulty: 3, expiresAt: 0 };

describe("proof of work", () => {
  test("matches SHA-256 for every prefix length around the block boundaries", () => {
    for (let length = 0; length <= 200; length++) {
      const prefix = "x".repeat(length);
      const hashNonce = createNonceHasher(prefix);
      for (const nonce of [0, 9, 10, 123_456, 1_234_567_890, 7]) {
        expect(toHex(hashNonce(nonce))).toBe(sha256(prefix + nonce));
      }
    }
    expect(toHex(createNonceHasher("é✓".repeat(30))(42))).toBe(sha256("é✓".repeat(30) + 42));
  });

  test("finds the first nonce the server accepts", async () => {
    const pow = await solvePow(challenge, "client", new AbortController().signal);
    const hash = (nonce: number) => sha256(`${challenge.prefix}:${challenge.challengeId}:client:${nonce}`);
    expect(pow).toEqual({ challengeId: challenge.challengeId, nonce: pow.nonce, hash: hash(pow.nonce) });
    expect(pow.hash.startsWith("000")).toBe(true);
    for (let nonce = 0; nonce < pow.nonce; nonce++) expect(hash(nonce).startsWith("000")).toBe(false);
  });

  test("stops when cancelled", async () => {
    const controller = new AbortController();
    const solving = solvePow({ ...challenge, difficulty: 64 }, "client", controller.signal);
    setTimeout(() => controller.abort(), 20);
    await expect(solving).rejects.toThrow("Aborted");
  });
});
