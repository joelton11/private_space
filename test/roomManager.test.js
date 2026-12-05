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

test("sends only catalog stickers from connected room participants", () => {
    const created = roomManager.createRoom("secret123");
    roomManager.joinRoom(created.id, "socket-a", "secret123");

    const sticker = messageService.createStickerMessage(
        created.id,
        "socket-a",
        "love"
    );

    assert.equal(sticker.type, "sticker");
    assert.equal(sticker.sticker, "😍");
    assert.equal(roomManager.getRoom(created.id).messages.length, 1);
    assert.throws(
        () => messageService.createStickerMessage(
            created.id,
            "socket-a",
            "not-in-catalog"
        ),
        /Figurinha inválida/
    );
    assert.throws(
        () => messageService.createStickerMessage(
            created.id,
            "not-a-participant",
            "happy"
        ),
        /autorizado/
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

test("identifies the creator and removes only a participant who leaves", () => {
    const created = roomManager.createRoom("secret123");
    roomManager.joinRoom(created.id, "owner", "secret123");
    roomManager.joinRoom(created.id, "guest", "secret123");

    assert.equal(roomManager.isRoomOwner(created.id, "owner"), true);
    assert.equal(roomManager.isRoomOwner(created.id, "guest"), false);
    assert.equal(roomManager.removeParticipant(created.id, "guest"), true);
    assert.equal(roomManager.getRoom(created.id).participants.size, 1);
    assert.equal(roomManager.getRoom(created.id).active, true);

    roomManager.destroyRoom(created.id);
});

test("allows participants to delete only their own messages", () => {
    const created = roomManager.createRoom("secret123");
    roomManager.joinRoom(created.id, "sender", "secret123");
    roomManager.joinRoom(created.id, "guest", "secret123");

    const textMessage = messageService.createMessage(
        created.id,
        "sender",
        "Mensagem de texto"
    );
    const fileMessage = roomManager.addMessage(created.id, {
        id: "file-message",
        sender: "sender",
        type: "files",
        files: [{
            filename: `${created.id}_photo.png`,
            url: `/api/files/${created.id}/${created.id}_photo.png`,
            kind: "image"
        }],
        timestamp: Date.now()
    });

    assert.throws(
        () => roomManager.deleteMessage(created.id, "guest", textMessage.id),
        /enviadas por você/
    );
    assert.equal(roomManager.getRoom(created.id).messages.length, 2);

    assert.equal(
        roomManager.deleteMessage(created.id, "sender", textMessage.id).id,
        textMessage.id
    );

    assert.throws(
        () => roomManager.deleteMessage(
            created.id,
            "not-a-participant",
            fileMessage.id
        ),
        /autorizado/
    );
    assert.throws(
        () => roomManager.deleteMessage(created.id, "guest", fileMessage.id),
        /enviadas por você/
    );
    assert.equal(
        roomManager.deleteMessage(created.id, "sender", fileMessage.id).id,
        fileMessage.id
    );
    assert.equal(roomManager.getRoom(created.id).messages.length, 0);

    roomManager.destroyRoom(created.id);
});
