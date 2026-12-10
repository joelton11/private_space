const test = require("node:test");
const assert = require("node:assert/strict");
const configureChatSocket = require("../src/sockets/chatSocket");
const roomManager = require("../src/sockets/services/roomManager");
const testKeyVerifier = "A".repeat(43);

function createSocket(id) {
    const handlers = new Map();
    return {
        id,
        handlers,
        on(event, handler) {
            handlers.set(event, handler);
        },
        emit() {},
        join() {},
        leave() {},
        to() {
            return { emit() {} };
        },
        trigger(event, ...args) {
            return handlers.get(event)(...args);
        }
    };
}

test("each participant can create a separate vault and share its PIN", () => {
    let onConnection;
    const io = {
        on(event, handler) {
            if (event === "connection") onConnection = handler;
        },
        to() {
            return { emit() {} };
        }
    };
    configureChatSocket(io);

    const created = roomManager.createRoom("secret123", testKeyVerifier);
    const first = createSocket("first");
    const second = createSocket("second");
    onConnection(first);
    onConnection(second);

    let firstJoin;
    first.trigger("join-room", {
        roomCode: created.id,
        password: "secret123",
        keyVerifier: testKeyVerifier
    }, response => { firstJoin = response; });
    let secondJoin;
    second.trigger("join-room", {
        roomCode: created.id,
        password: "secret123",
        keyVerifier: testKeyVerifier
    }, response => { secondJoin = response; });

    assert.equal(firstJoin.success, true);
    assert.equal(secondJoin.success, true);

    let firstVault;
    first.trigger("create-vault", { pin: "0427" }, response => {
        firstVault = response;
    });
    assert.equal(firstVault.success, true);

    let secondVault;
    second.trigger("create-vault", { pin: "8913" }, response => {
        secondVault = response;
    });
    assert.equal(secondVault.success, true);
    assert.notEqual(firstVault.vaultId, secondVault.vaultId);

    let firstOpenedSecondVault;
    first.trigger("unlock-vault", { pin: "8913" }, response => {
        firstOpenedSecondVault = response;
    });
    assert.equal(firstOpenedSecondVault.success, true);
    assert.equal(firstOpenedSecondVault.vaultId, secondVault.vaultId);

    let secondOpenedFirstVault;
    second.trigger("unlock-vault", { pin: "0427" }, response => {
        secondOpenedFirstVault = response;
    });
    assert.equal(secondOpenedFirstVault.success, true);
    assert.equal(secondOpenedFirstVault.vaultId, firstVault.vaultId);
    assert.equal(roomManager.getRoom(created.id).vaults.length, 2);

    const sharedFile = {
        filename: `${created.id}_550e8400-e29b-41d4-a716-446655440000.bin`,
        url: `/api/files/secret/${created.id}/${firstVault.vaultId}/${created.id}_550e8400-e29b-41d4-a716-446655440000.bin`,
        envelope: {
            version: 1,
            iv: "A".repeat(16),
            ciphertext: "A".repeat(22)
        }
    };
    let fileAdded;
    second.trigger("vault-files-added", {
        vaultId: firstVault.vaultId,
        files: [sharedFile]
    }, response => {
        fileAdded = response;
    });
    assert.equal(fileAdded.success, true);
    assert.deepEqual(
        roomManager.getRoom(created.id).vaults[0].files,
        [sharedFile]
    );

    let thirdVault;
    first.trigger("create-vault", { pin: "1234" }, response => {
        thirdVault = response;
    });
    assert.equal(thirdVault.success, false);
    assert.match(thirdVault.message, /já criou seu cofre/);

    roomManager.destroyRoom(created.id);
});

test("leaving the exclusive chat does not destroy its room", () => {
    let onConnection;
    const io = {
        on(event, handler) {
            if (event === "connection") onConnection = handler;
        },
        to() {
            return { emit() {} };
        }
    };
    configureChatSocket(io);

    const password = "exclusive-secret-2026";
    const exclusiveRoom = roomManager.getExclusiveRoom(password);
    const room = roomManager.getRoom(exclusiveRoom.id);
    const socket = createSocket("exclusive-owner");
    onConnection(socket);

    let joined;
    socket.trigger("join-room", {
        roomCode: room.id,
        password,
        keyVerifier: room.keyVerifier
    }, response => { joined = response; });
    assert.equal(joined.success, true);

    let left;
    socket.trigger("leave-room", response => { left = response; });
    assert.equal(left.success, true);
    assert.equal(left.exclusive, true);
    assert.equal(room.active, true);
    assert.equal(room.participants.size, 0);
    assert.equal(roomManager.getExclusiveRoom(password).id, room.id);
});

test("socket messages require ciphertext and store no plaintext", () => {
    let onConnection;
    let emittedMessage;
    const io = {
        on(event, handler) {
            if (event === "connection") onConnection = handler;
        },
        to() {
            return {
                emit(event, message) {
                    if (event === "new-message") emittedMessage = message;
                }
            };
        }
    };
    configureChatSocket(io);

    const created = roomManager.createRoom("secret123", testKeyVerifier);
    const socket = createSocket("sender");
    onConnection(socket);
    socket.trigger("join-room", {
        roomCode: created.id,
        password: "secret123",
        keyVerifier: testKeyVerifier
    }, () => {});

    let plaintextResponse;
    socket.trigger("send-message", { text: "must not reach server" }, response => {
        plaintextResponse = response;
    });
    assert.equal(plaintextResponse.success, false);
    assert.equal(roomManager.getRoom(created.id).messages.length, 0);

    let encryptedResponse;
    socket.trigger("send-message", {
        envelope: {
            version: 1,
            iv: "A".repeat(16),
            ciphertext: "A".repeat(22)
        }
    }, response => {
        encryptedResponse = response;
    });

    assert.equal(encryptedResponse.success, true);
    const stored = roomManager.getRoom(created.id).messages[0];
    assert.equal(stored.content, undefined);
    assert.equal(stored.envelope.ciphertext, "A".repeat(22));
    assert.equal(emittedMessage.id, stored.id);
    roomManager.destroyRoom(created.id);
});
