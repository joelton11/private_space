const test = require("node:test");
const assert = require("node:assert/strict");
const roomManager = require("../src/sockets/services/roomManager");
const messageService = require("../src/sockets/services/messageService");

test("creates a room and joins two participants", () => {
    const created = roomManager.createRoom("secret123");
    assert.match(created.id, /^[a-f0-9]{12}$/i);

    const room = roomManager.joinRoom(created.id, "socket-a", "secret123");
    roomManager.joinRoom(created.id, "socket-b", "secret123");

    assert.equal(room.participants.size, 2);
    roomManager.destroyRoom(created.id);
});

test("rejects incorrect passwords", () => {
    const created = roomManager.createRoom("correct-password");

    assert.throws(
        () => roomManager.joinRoom(created.id, "socket-a", "wrong-password"),
        /Senha incorreta/
    );

    roomManager.destroyRoom(created.id);
});

test("rejects a third participant", () => {
    const created = roomManager.createRoom("secret123");
    roomManager.joinRoom(created.id, "socket-a", "secret123");
    roomManager.joinRoom(created.id, "socket-b", "secret123");

    assert.throws(
        () => roomManager.joinRoom(created.id, "socket-c", "secret123"),
        /duas pessoas/
    );

    roomManager.destroyRoom(created.id);
});

test("stores a text reply against the original message", () => {
    const created = roomManager.createRoom("secret123");
    roomManager.joinRoom(created.id, "socket-a", "secret123");
    roomManager.joinRoom(created.id, "socket-b", "secret123");

    const original = messageService.createMessage(
        created.id,
        "socket-a",
        "Mensagem original"
    );
    const reply = messageService.createMessage(
        created.id,
        "socket-b",
        "Minha resposta",
        original.id
    );

    assert.equal(reply.replyTo.id, original.id);
    assert.equal(reply.replyTo.content, "Mensagem original");
    roomManager.destroyRoom(created.id);
});

test("rejects a reply to an unknown message", () => {
    const created = roomManager.createRoom("secret123");
    roomManager.joinRoom(created.id, "socket-a", "secret123");

    assert.throws(
        () => messageService.createMessage(
            created.id,
            "socket-a",
            "Resposta",
            "id-inexistente"
        ),
        /não foi encontrada/
    );

    roomManager.destroyRoom(created.id);
});

test("validates four-digit vault PINs", () => {
    const created = roomManager.createRoom("secret123");
    const room = roomManager.joinRoom(created.id, "socket-a", "secret123");

    assert.equal(roomManager.validateVaultPin("123"), false);
    assert.equal(roomManager.validateVaultPin("1234"), true);
    assert.equal(roomManager.validateVaultPin("12a4"), false);

    const vault = { pinHash: roomManager.hashVaultPin("1234") };
    assert.equal(roomManager.validateVaultPinHash(vault, "1234"), true);
    assert.equal(roomManager.validateVaultPinHash(vault, "0000"), false);

    roomManager.destroyRoom(created.id);
});
