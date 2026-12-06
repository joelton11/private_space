const test = require("node:test");
const assert = require("node:assert/strict");
const E2EE = require("../public/js/e2ee");
const { validateEncryptedEnvelope } = require("../src/sockets/services/messageService");

test("encrypts and decrypts JSON with an imported room key", async () => {
    const keyMaterial = E2EE.generateRoomKey();
    const key = await E2EE.importRoomKey(keyMaterial);
    const payload = {
        type: "text",
        content: "Mensagem privada"
    };

    const envelope = await E2EE.encryptJson(key, payload);
    assert.equal(envelope.version, 1);
    assert.equal(envelope.ciphertext.includes("Mensagem privada"), false);
    assert.deepEqual(await E2EE.decryptJson(key, envelope), payload);
});

test("accepts a maximum-length Unicode message envelope", async () => {
    const key = await E2EE.importRoomKey(E2EE.generateRoomKey());
    const envelope = await E2EE.encryptJson(key, {
        type: "text",
        content: "界".repeat(5000)
    });

    assert.ok(envelope.ciphertext.length > 16000);
    assert.doesNotThrow(() => validateEncryptedEnvelope(envelope));
});

test("encrypted files round-trip and reject tampering", async () => {
    const key = await E2EE.importRoomKey(E2EE.generateRoomKey());
    const original = new TextEncoder().encode("arquivo secreto");
    const encrypted = await E2EE.encryptBytes(key, original);

    const decrypted = await E2EE.decryptBytes(
        key,
        encrypted.iv,
        encrypted.ciphertext
    );
    assert.deepEqual(new Uint8Array(decrypted), original);

    const tampered = encrypted.ciphertext.slice();
    tampered[0] ^= 1;
    await assert.rejects(
        E2EE.decryptBytes(key, encrypted.iv, tampered)
    );
});

test("a different room key cannot decrypt an envelope", async () => {
    const senderKey = await E2EE.importRoomKey(E2EE.generateRoomKey());
    const receiverKey = await E2EE.importRoomKey(E2EE.generateRoomKey());
    const envelope = await E2EE.encryptJson(senderKey, { content: "segredo" });

    await assert.rejects(E2EE.decryptJson(receiverKey, envelope));
});

test("the room key commitment is stable and does not expose the key", async () => {
    const roomKey = E2EE.generateRoomKey();
    const verifier = await E2EE.createKeyVerifier(roomKey);

    assert.equal(verifier.length, 43);
    assert.notEqual(verifier, roomKey);
    assert.equal(await E2EE.createKeyVerifier(roomKey), verifier);
});
