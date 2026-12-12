const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

/** Check the encoding of a 32-byte Solana public key, without querying the chain. */
export function isValidMint(s: string): boolean {
  if (typeof s !== 'string' || s.length < 32 || s.length > 44) return false

  let value = 0n
  for (const char of s) {
    const digit = BASE58.indexOf(char)
    if (digit < 0) return false
    value = value * 58n + BigInt(digit)
  }

  // Each leading '1' represents a zero byte that integer decoding drops.
  let bytes = 0
  while (s[bytes] === '1') bytes++
  while (value > 0n) {
    value >>= 8n
    bytes++
  }
  return bytes === 32
}
