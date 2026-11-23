const test = require("node:test");
const assert = require("node:assert/strict");
const configureChatSocket = require("../src/sockets/chatSocket");
const roomManager = require("../src/sockets/services/roomManager");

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

    const created = roomManager.createRoom("secret123");
    const first = createSocket("first");
    const second = createSocket("second");
    onConnection(first);
    onConnection(second);

    let firstJoin;
    first.trigger("join-room", {
        roomCode: created.id,
        password: "secret123"
    }, response => { firstJoin = response; });
    let secondJoin;
    second.trigger("join-room", {
        roomCode: created.id,
        password: "secret123"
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
        filename: `${created.id}_photo.png`,
        url: `/api/files/secret/${created.id}/${firstVault.vaultId}/${created.id}_photo.png`,
        kind: "image"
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
