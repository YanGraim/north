#!/usr/bin/env node
// Teaches ssh2 1.17 OpenSSH certificates (PROTOCOL.certkeys), which Teleport
// requires (IDEIA-028 / ADR 0025):
//  - client auth with a user certificate: the request names the cert algorithm,
//    the signature inside names the underlying one;
//  - host keys offered only as certificates (`*-cert-v01@openssh.com`): the key
//    inside the certificate verifies the exchange; the caller's hostVerifier
//    still gets the whole certificate to check its CA.
// Idempotent; refuses to touch another ssh2 version. Runs on postinstall.
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const MARK = '/* north: openssh certificates */'
const require = createRequire(import.meta.url)
let root
try {
  root = dirname(require.resolve('ssh2/package.json'))
} catch {
  process.exit(0) // ssh2 not installed (e.g. server-only install)
}
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
if (!/^1\.17\./.test(version)) {
  console.error(`patch-ssh2: expected ssh2 1.17.x, found ${version}; update scripts/patch-ssh2.mjs`)
  process.exit(1)
}

function patch(file, edits) {
  const path = join(root, 'lib/protocol', file)
  let src = readFileSync(path, 'utf8')
  if (src.includes(MARK)) return
  for (const [from, to] of edits) {
    if (!src.includes(from)) {
      console.error(`patch-ssh2: ${file} changed, cannot apply:\n${from.slice(0, 120)}`)
      process.exit(1)
    }
    src = src.replace(from, to)
  }
  writeFileSync(path, `${MARK}\n${src}`)
}

patch('constants.js', [
  [
    `const SUPPORTED_SERVER_HOST_KEY = DEFAULT_SERVER_HOST_KEY.concat([
  'ssh-dss',
]);`,
    `const SUPPORTED_SERVER_HOST_KEY = DEFAULT_SERVER_HOST_KEY.concat([
  'ssh-dss',
  'ssh-ed25519-cert-v01@openssh.com',
  'ecdsa-sha2-nistp256-cert-v01@openssh.com',
  'ecdsa-sha2-nistp384-cert-v01@openssh.com',
  'ecdsa-sha2-nistp521-cert-v01@openssh.com',
  'rsa-sha2-512-cert-v01@openssh.com',
  'rsa-sha2-256-cert-v01@openssh.com',
]);`
  ]
])

patch('kex.js', [
  [
    `const { parseDERKey } = require('./keyParser.js');`,
    `const { parseDERKey } = require('./keyParser.js');

const CERT_SUFFIX = '-cert-v01@openssh.com';
const certBase = (algo) => algo.replace(CERT_SUFFIX, '');
const certKeyType = (algo) => {
  const base = certBase(algo);
  return base.startsWith('rsa-sha2-') ? 'ssh-rsa' : base;
};
// Certificate blob after its type: nonce, the key's own fields, cert fields.
function certPublicKey(blob, name) {
  const type = certKeyType(name);
  const fields = type === 'ssh-rsa' || type.startsWith('ecdsa-') ? 2 : 1;
  let p = 0;
  const skip = () => { p += 4 + blob.readUInt32BE(p); };
  skip();
  const start = p;
  for (let i = 0; i < fields; i++) skip();
  return blob.slice(start, p);
}`
  ],
  [
    `        if (sigType !== negotiated.serverHostKey) {`,
    `        if (sigType !== certBase(negotiated.serverHostKey)) {`
  ],
  [
    `          parsedHostKey = parseDERKey(hostKey, name);`,
    `          parsedHostKey = name.endsWith(CERT_SUFFIX)
            ? parseDERKey(certPublicKey(hostKey, name), certKeyType(name))
            : parseDERKey(hostKey, name);`
  ],
  [
    `        switch (this.negotiated.serverHostKey) {
          case 'rsa-sha2-256': hashAlgo = 'sha256'; break;`,
    `        switch (certBase(this.negotiated.serverHostKey)) {
          case 'rsa-sha2-256': hashAlgo = 'sha256'; break;`
  ]
])

patch('Protocol.js', [
  [
    `    cbSign(packet, (signature) => {
      signature = convertSignature(signature, keyType);
      if (signature === false)
        throw new Error('Error while converting handshake signature');

      const sigLen = signature.length;`,
    `    cbSign(packet, (signature) => {
      const sigAlgo = keyAlgo.replace('-cert-v01@openssh.com', '');
      const sigAlgoLen = Buffer.byteLength(sigAlgo);
      signature = convertSignature(
        signature, keyType.replace('-cert-v01@openssh.com', '')
      );
      if (signature === false)
        throw new Error('Error while converting handshake signature');

      const sigLen = signature.length;`
  ],
  [
    `          + 4 + algoLen + 4 + sigLen
      );`,
    `          + 4 + sigAlgoLen + 4 + sigLen
      );`
  ],
  [
    `      writeUInt32BE(packet, 4 + algoLen + 4 + sigLen, p += pubKeyLen);

      writeUInt32BE(packet, algoLen, p += 4);
      packet.utf8Write(keyAlgo, p += 4, algoLen);

      writeUInt32BE(packet, sigLen, p += algoLen);`,
    `      writeUInt32BE(packet, 4 + sigAlgoLen + 4 + sigLen, p += pubKeyLen);

      writeUInt32BE(packet, sigAlgoLen, p += 4);
      packet.utf8Write(sigAlgo, p += 4, sigAlgoLen);

      writeUInt32BE(packet, sigLen, p += sigAlgoLen);`
  ]
])
console.log('patch-ssh2: OpenSSH certificates enabled')
