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

    const secondSharedFile = {
        ...sharedFile,
        filename: `${created.id}_550e8400-e29b-41d4-a716-446655440001.bin`
    };
    secondSharedFile.url =
        `/api/files/secret/${created.id}/${firstVault.vaultId}/${secondSharedFile.filename}`;
    let secondFileAdded;
    second.trigger("vault-files-added", {
        vaultId: firstVault.vaultId,
        returnAddedFilesOnly: true,
        files: [secondSharedFile]
    }, response => {
        secondFileAdded = response;
    });
    assert.deepEqual(secondFileAdded.files, [secondSharedFile]);
    assert.deepEqual(
        roomManager.getRoom(created.id).vaults[0].files,
        [sharedFile, secondSharedFile]
    );

    const thirdSharedFile = {
        ...sharedFile,
        filename: `${created.id}_550e8400-e29b-41d4-a716-446655440002.bin`
    };
    thirdSharedFile.url =
        `/api/files/secret/${created.id}/${firstVault.vaultId}/${thirdSharedFile.filename}`;
    let allFilesReturned;
    second.trigger("vault-files-added", {
        vaultId: firstVault.vaultId,
        files: [thirdSharedFile]
    }, response => {
        allFilesReturned = response;
    });
    assert.deepEqual(allFilesReturned.files, [
        sharedFile,
        secondSharedFile,
        thirdSharedFile
    ]);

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

test("only the other participant can mark an encrypted message as read", () => {
    let onConnection;
    const broadcasts = [];
    const io = {
        on(event, handler) {
            if (event === "connection") onConnection = handler;
        },
        to() {
            return {
                emit(event, payload) {
                    broadcasts.push({ event, payload });
                }
            };
        }
    };
    configureChatSocket(io);

    const created = roomManager.createRoom("secret123", testKeyVerifier);
    const sender = createSocket("read-sender");
    const reader = createSocket("read-reader");
    onConnection(sender);
    onConnection(reader);
    for (const socket of [sender, reader]) {
        socket.trigger("join-room", {
            roomCode: created.id,
            password: "secret123",
            keyVerifier: testKeyVerifier
        }, () => {});
    }

    let sent;
    sender.trigger("send-message", {
        envelope: {
            version: 1,
            iv: "A".repeat(16),
            ciphertext: "A".repeat(22)
        }
    }, response => { sent = response; });
    const message = sent.message;

    let readResponse;
    reader.trigger("read-message", { messageId: message.id }, response => {
        readResponse = response;
    });
    assert.equal(readResponse.success, true);
    assert.equal(typeof message.readAt, "number");
    assert.deepEqual(
        broadcasts.filter(item => item.event === "message-read").map(item => item.payload),
        [{
            messageId: message.id,
            reader: "read-reader",
            readAt: message.readAt
        }]
    );
    reader.trigger("read-message", { messageId: message.id }, response => {
        assert.equal(response.success, true);
    });
    assert.equal(
        broadcasts.filter(item => item.event === "message-read").length,
        1
    );

    let ownReadResponse;
    sender.trigger("read-message", { messageId: message.id }, response => {
        ownReadResponse = response;
    });
    assert.equal(ownReadResponse.success, false);
    assert.match(ownReadResponse.message, /própria mensagem/);
    assert.equal(
        broadcasts.filter(item => item.event === "message-read").length,
        1
    );

    roomManager.destroyRoom(created.id);
});

test("exclusive mode starts checkers only after both participants choose it", () => {
    let onConnection;
    const broadcasts = [];
    const io = {
        on(event, handler) {
            if (event === "connection") onConnection = handler;
        },
        to() {
            return {
                emit(event, payload) {
                    broadcasts.push({ event, payload });
                }
            };
        }
    };
    configureChatSocket(io);

    const created = roomManager.createRoom("secret123", testKeyVerifier);
    const room = roomManager.getRoom(created.id);
    room.isExclusive = true;
    const white = createSocket("checkers-white");
    const black = createSocket("checkers-black");
    onConnection(white);
    onConnection(black);
    for (const socket of [white, black]) {
        socket.trigger("join-room", {
            roomCode: created.id,
            password: "secret123",
            keyVerifier: testKeyVerifier
        }, () => {});
    }

    let firstModeResponse;
    white.trigger("set-exclusive-mode", {
        mode: "game",
        gameType: "checkers"
    }, response => {
        firstModeResponse = response;
    });
    assert.equal(firstModeResponse.success, true);
    assert.equal(room.checkersGame, null);
    assert.equal(room.participants.get(white.id).mode, "game");
    assert.equal(room.participants.get(black.id).mode, "chat");

    let secondModeResponse;
    black.trigger("set-exclusive-mode", {
        mode: "game",
        gameType: "checkers"
    }, response => {
        secondModeResponse = response;
    });
    assert.equal(secondModeResponse.success, true);
    assert.ok(room.checkersGame);
    const states = broadcasts
        .filter(item => item.event === "exclusive-state")
        .slice(-2)
        .map(item => item.payload);
    assert.deepEqual(states.map(state => state.ready), [true, true]);
    assert.deepEqual(states.map(state => state.game.playerColor), ["white", "black"]);

    let moveResponse;
    white.trigger("checkers-move", {
        from: { row: 5, col: 0 },
        to: { row: 4, col: 1 }
    }, response => { moveResponse = response; });
    assert.equal(moveResponse.success, true);
    assert.equal(room.checkersGame.turn, "black");

    let blockedMoveResponse;
    white.trigger("checkers-move", {
        from: { row: 4, col: 1 },
        to: { row: 3, col: 0 }
    }, response => { blockedMoveResponse = response; });
    assert.equal(blockedMoveResponse.success, false);
    assert.match(blockedMoveResponse.message, /Aguarde sua vez/);

    white.trigger("set-exclusive-mode", { mode: "chat" }, response => {
        assert.equal(response.success, true);
    });
    assert.equal(room.checkersGame, null);
    assert.equal(room.participants.get(white.id).mode, "chat");
    assert.equal(room.participants.get(black.id).mode, "chat");
    room.isExclusive = false;
    roomManager.destroyRoom(created.id);
});

test("exclusive mode starts Connect Four when both participants choose the same game", () => {
    let onConnection;
    const broadcasts = [];
    const io = {
        on(event, handler) {
            if (event === "connection") onConnection = handler;
        },
        to() {
            return {
                emit(event, payload) {
                    broadcasts.push({ event, payload });
                }
            };
        }
    };
    configureChatSocket(io);

    const created = roomManager.createRoom("secret123", testKeyVerifier);
    const room = roomManager.getRoom(created.id);
    room.isExclusive = true;
    const red = createSocket("connect-four-red");
    const yellow = createSocket("connect-four-yellow");
    onConnection(red);
    onConnection(yellow);
    for (const socket of [red, yellow]) {
        socket.trigger("join-room", {
            roomCode: created.id,
            password: "secret123",
            keyVerifier: testKeyVerifier
        }, () => {});
    }

    red.trigger("set-exclusive-mode", {
        mode: "game",
        gameType: "checkers"
    }, () => {});
    yellow.trigger("set-exclusive-mode", {
        mode: "game",
        gameType: "connect-four"
    }, () => {});
    assert.equal(room.checkersGame, null);
    assert.equal(room.connectFourGame, null);
    assert.equal(
        broadcasts.filter(item => item.event === "exclusive-state").slice(-2)[0].payload.ready,
        false
    );

    let selectionResponse;
    red.trigger("set-exclusive-mode", {
        mode: "game",
        gameType: "connect-four"
    }, response => { selectionResponse = response; });
    assert.equal(selectionResponse.success, true);
    assert.ok(room.connectFourGame);
    assert.equal(room.checkersGame, null);

    const states = broadcasts
        .filter(item => item.event === "exclusive-state")
        .slice(-2)
        .map(item => item.payload);
    assert.deepEqual(states.map(state => state.ready), [true, true]);
    assert.deepEqual(states.map(state => state.game.playerColor), ["red", "yellow"]);
    assert.equal(states[0].game.board.length, 6);
    assert.equal(states[0].game.board[0].length, 7);

    let moveResponse;
    red.trigger("connect-four-move", { column: 0 }, response => {
        moveResponse = response;
    });
    assert.equal(moveResponse.success, true);
    assert.equal(room.connectFourGame.board[5][0], "red");
    assert.equal(room.connectFourGame.turn, "yellow");

    let outOfTurnResponse;
    red.trigger("connect-four-move", { column: 1 }, response => {
        outOfTurnResponse = response;
    });
    assert.equal(outOfTurnResponse.success, false);
    assert.match(outOfTurnResponse.message, /Aguarde sua vez/);

    red.trigger("set-exclusive-mode", { mode: "chat" }, response => {
        assert.equal(response.success, true);
    });
    assert.equal(room.connectFourGame, null);
    assert.equal(room.participants.get(red.id).gameType, null);
    assert.equal(room.participants.get(yellow.id).gameType, null);
    room.isExclusive = false;
    roomManager.destroyRoom(created.id);
});
