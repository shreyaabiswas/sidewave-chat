let sodium

// These keys live only for one matchmaking attempt.
export async function createChatKeys() {
  sodium ??= (await import('libsodium-wrappers')).default
  await sodium.ready
  const keys = sodium.crypto_box_keypair()
  return {
    publicKey: sodium.to_base64(keys.publicKey, sodium.base64_variants.ORIGINAL),
    secretKey: keys.privateKey,
  }
}

export function preparePeer(own, encoded) {
  const publicKey = sodium.from_base64(encoded, sodium.base64_variants.ORIGINAL)
  if (publicKey.length !== sodium.crypto_box_PUBLICKEYBYTES || encoded === own.publicKey) throw new Error('Invalid peer key')
  const pair = [own.publicKey, encoded].sort().join(':')
  const digest = sodium.to_hex(sodium.crypto_generichash(16, sodium.from_string(pair))).toUpperCase()
  return { publicKey, code: digest.match(/.{4}/g).join(' ') }
}

export function encryptMessage(keys, peer, room, text) {
  const nonce = sodium.randombytes_buf(sodium.crypto_box_NONCEBYTES)
  const plaintext = JSON.stringify({ room, text })
  const ciphertext = sodium.crypto_box_easy(plaintext, nonce, peer.publicKey, keys.secretKey)
  return {
    nonce: sodium.to_base64(nonce, sodium.base64_variants.ORIGINAL),
    ciphertext: sodium.to_base64(ciphertext, sodium.base64_variants.ORIGINAL),
  }
}

export function decryptMessage(keys, peer, room, envelope) {
  const nonce = sodium.from_base64(envelope.nonce, sodium.base64_variants.ORIGINAL)
  const ciphertext = sodium.from_base64(envelope.ciphertext, sodium.base64_variants.ORIGINAL)
  const plaintext = sodium.crypto_box_open_easy(ciphertext, nonce, peer.publicKey, keys.secretKey)
  const data = JSON.parse(sodium.to_string(plaintext))
  if (data.room !== room || typeof data.text !== 'string' || !data.text.trim() || data.text.length > 500) {
    throw new Error('Invalid message')
  }
  return data.text
}

export function clearKeys(keys) {
  if (keys?.secretKey) sodium.memzero(keys.secretKey)
}
