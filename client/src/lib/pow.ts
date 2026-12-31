import type { PowChallenge, PowPayload } from "@shared/types";

const BLOCK_BYTES = 64;
const SLICE_MS = 12;
const NONCES_PER_CLOCK_CHECK = 512;

const ROUND_CONSTANTS = new Int32Array(64);
const INITIAL_STATE = new Int32Array(8);
for (let candidate = 2, found = 0; found < 64; candidate++) {
  let isPrime = true;
  for (let i = 2; i * i <= candidate; i++) if (candidate % i === 0) isPrime = false;
  if (!isPrime) continue;
  if (found < 8) INITIAL_STATE[found] = (Math.sqrt(candidate) % 1) * 2 ** 32;
  ROUND_CONSTANTS[found++] = (Math.cbrt(candidate) % 1) * 2 ** 32;
}

const schedule = new Int32Array(64);

function compress(state: Int32Array, view: DataView, offset: number) {
  for (let i = 0; i < 16; i++) schedule[i] = view.getInt32(offset + i * 4);
  for (let i = 16; i < 64; i++) {
    const x = schedule[i - 15];
    const y = schedule[i - 2];
    const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
    const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
    schedule[i] = schedule[i - 16] + s0 + schedule[i - 7] + s1;
  }

  let a = state[0];
  let b = state[1];
  let c = state[2];
  let d = state[3];
  let e = state[4];
  let f = state[5];
  let g = state[6];
  let h = state[7];
  for (let i = 0; i < 64; i++) {
    const s1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
    const t1 = (h + s1 + ((e & f) ^ (~e & g)) + ROUND_CONSTANTS[i] + schedule[i]) | 0;
    const s0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
    const t2 = (s0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    h = g;
    g = f;
    f = e;
    e = (d + t1) | 0;
    d = c;
    c = b;
    b = a;
    a = (t1 + t2) | 0;
  }

  state[0] += a;
  state[1] += b;
  state[2] += c;
  state[3] += d;
  state[4] += e;
  state[5] += f;
  state[6] += g;
  state[7] += h;
}

export function createNonceHasher(prefix: string): (nonce: number) => Uint32Array {
  const bytes = new TextEncoder().encode(prefix);
  const prefixView = new DataView(bytes.buffer);
  const hashedBytes = bytes.length - (bytes.length % BLOCK_BYTES);
  const prefixState = INITIAL_STATE.slice();
  for (let offset = 0; offset < hashedBytes; offset += BLOCK_BYTES) compress(prefixState, prefixView, offset);

  const remainder = bytes.subarray(hashedBytes);
  const buffer = new Uint8Array(BLOCK_BYTES * 2);
  const view = new DataView(buffer.buffer);
  buffer.set(remainder);
  const state = new Int32Array(8);
  const words = new Uint32Array(state.buffer);

  return (nonce) => {
    const digits = String(nonce);
    let length = remainder.length;
    for (let i = 0; i < digits.length; i++) buffer[length++] = digits.charCodeAt(i);
    const end = length + 9 <= BLOCK_BYTES ? BLOCK_BYTES : BLOCK_BYTES * 2;
    buffer.fill(0, length, end);
    buffer[length] = 0x80;
    view.setUint32(end - 4, (hashedBytes + length) * 8);

    state.set(prefixState);
    for (let offset = 0; offset < end; offset += BLOCK_BYTES) compress(state, view, offset);
    return words;
  };
}

export const toHex = (words: Uint32Array) => Array.from(words, (w) => w.toString(16).padStart(8, "0")).join("");

export async function solvePow(challenge: PowChallenge, clientId: string, signal: AbortSignal): Promise<PowPayload> {
  const { challengeId, prefix, difficulty } = challenge;
  const hashNonce = createNonceHasher(`${prefix}:${challengeId}:${clientId}:`);
  const target = "0".repeat(difficulty);
  const zeroBits = Math.min(difficulty * 4, 32);

  for (let nonce = 0; ; ) {
    if (signal.aborted) throw new Error("Aborted");
    const sliceEnd = performance.now() + SLICE_MS;
    do {
      for (const stop = nonce + NONCES_PER_CLOCK_CHECK; nonce < stop; nonce++) {
        const words = hashNonce(nonce);
        if (Math.clz32(words[0]) < zeroBits) continue;
        const hash = toHex(words);
        if (hash.startsWith(target)) return { challengeId, nonce, hash };
      }
    } while (performance.now() < sliceEnd);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}
