
const crypto = require("crypto");
const security = require("../utils/security");

// Salas armazenadas na memória RAM
const rooms = new Map();

// Configurações
const MAX_PARTICIPANTS = 2;
const MAX_VAULTS = 2;
const RECONNECT_TIME = 60 * 1000;

// =====================================
// GERAR CÓDIGOS E SENHAS
// =====================================

function generateRoomCode() {
    return crypto.randomBytes(6).toString("hex");
}

function hashPassword(password) {
    return crypto
        .createHash("sha256")
        .update(password)
        .digest("hex");
}

function validateVaultPin(pin) {
    return typeof pin === "string" && /^\d{4}$/.test(pin);
}

function hashVaultPin(pin) {
    return crypto
        .createHash("sha256")
        .update(`vault:${pin}`)
        .digest("hex");
}

function validateVaultPinHash(vault, pin) {
    if (!vault?.pinHash || !validateVaultPin(pin)) {
        return false;
    }

    const received = Buffer.from(hashVaultPin(pin), "hex");
    const stored = Buffer.from(vault.pinHash, "hex");

    return stored.length === received.length &&
        crypto.timingSafeEqual(stored, received);
}

// =====================================
// CRIAR SALA
// =====================================

function createRoom(password, keyVerifier) {

    if (!password || password.length < 6) {
        throw new Error("A senha deve ter pelo menos 6 caracteres.");
    }
    if (!security.validateKeyVerifier(keyVerifier)) {
        throw new Error("A chave de criptografia da sala é inválida.");
    }

    let roomCode;

    do {
        roomCode = generateRoomCode();
    } while (rooms.has(roomCode));

    const room = {
        id: roomCode,
        password: hashPassword(password),
        keyVerifier,
        ownerSocketId: null,
        participants: new Map(),

        messages: [],

        vaults: [],

        createdAt: Date.now(),

        active: true,

        cleanupTimer: null
    };

    rooms.set(roomCode, room);

    return {
        id: roomCode,
        link: `/chat?room=${roomCode}`
    };
}

// =====================================
// VALIDAR SENHA
// =====================================

function validatePassword(room, password) {

    if (!room || !password) {
        return false;
    }

    const inputHash = hashPassword(password);

    const stored = Buffer.from(room.password, "hex");
    const received = Buffer.from(inputHash, "hex");

    return stored.length === received.length &&
        crypto.timingSafeEqual(stored, received);
}

// =====================================
// BUSCAR SALA
// =====================================

function getRoom(roomCode) {
    return rooms.get(roomCode) || null;
}

// =====================================
// ENTRAR NA SALA
// =====================================

function joinRoom(roomCode, socketId, password, sessionToken = null, keyVerifier = null) {

    const room = getRoom(roomCode);

    if (!room || !room.active) {
        throw new Error("Sala não encontrada ou encerrada.");
    }

    if (!validatePassword(room, password)) {
        throw new Error("Senha incorreta.");
    }
    if (
        !security.validateKeyVerifier(keyVerifier) ||
        !security.compareTokens(room.keyVerifier, keyVerifier)
    ) {
        throw new Error("A chave E2EE deste convite está incorreta.");
    }

    if (room.participants.has(socketId)) {
        return room;
    }

    if (sessionToken) {
        for (const [oldSocketId, participant] of room.participants.entries()) {
            if (participant.sessionToken === sessionToken) {
                if (participant.reconnectTimer) {
                    clearTimeout(participant.reconnectTimer);
                    participant.reconnectTimer = null;
                }
                room.participants.delete(oldSocketId);
                if (room.ownerSocketId === oldSocketId) {
                    room.ownerSocketId = socketId;
                }
                room.participants.set(socketId, {
                    ...participant,
                    socketId,
                    connected: true,
                    reconnectTimer: null
                });
                return room;
            }
        }
    }

    if (room.cleanupTimer) {
        clearTimeout(room.cleanupTimer);
        room.cleanupTimer = null;
    }

    const activeParticipants = [...room.participants.values()]
        .filter(participant => participant.connected);

    if (activeParticipants.length >= MAX_PARTICIPANTS) {
        throw new Error("Esta sala já possui duas pessoas.");
    }

    room.participants.set(socketId, {
        socketId,
        connected: true,
        joinedAt: Date.now(),
        unlockedVaults: new Set()
    });

    if (!room.ownerSocketId) {
        room.ownerSocketId = socketId;
    }

    return room;
}

function isRoomOwner(roomCode, socketId) {
    const room = getRoom(roomCode);
    return Boolean(room && room.ownerSocketId === socketId);
}

function removeParticipant(roomCode, socketId) {
    const room = getRoom(roomCode);

    if (!room) return false;

    const participant = room.participants.get(socketId);
    if (!participant) return false;

    room.participants.delete(socketId);
    return true;
}

// =====================================
// SAIR DA SALA
// =====================================

function leaveRoom(roomCode, socketId, onCleanup) {

    const room = getRoom(roomCode);

    if (!room) return;

    const participant = room.participants.get(socketId);

    if (!participant) return;

    participant.connected = false;

    if (participant.reconnectTimer) {
        clearTimeout(participant.reconnectTimer);
    }

    participant.reconnectTimer = setTimeout(() => {
        const currentRoom = getRoom(roomCode);
        if (!currentRoom) return;

        const currentParticipant = currentRoom.participants.get(socketId);
        if (currentParticipant?.connected) return;

        if (currentRoom.ownerSocketId === socketId) {
            destroyRoom(roomCode, onCleanup);
        } else {
            currentRoom.participants.delete(socketId);
        }
    }, RECONNECT_TIME);

    if (room.ownerSocketId === socketId) {
        if (room.cleanupTimer) {
            clearTimeout(room.cleanupTimer);
        }
    }
}

// =====================================
// ADICIONAR MENSAGEM
// =====================================

function addMessage(roomCode, message) {

    const room = getRoom(roomCode);

    if (!room || !room.active) {
        throw new Error("Conversa indisponível.");
    }

    if (room.messages.length >= 1000) {
        throw new Error("Limite de mensagens atingido.");
    }

    room.messages.push(message);

    return message;
}

function deleteMessage(roomCode, socketId, messageId) {
    const room = getRoom(roomCode);

    if (!room || !room.active) {
        throw new Error("Conversa indisponível.");
    }

    const participant = room.participants.get(socketId);
    if (!participant || !participant.connected) {
        throw new Error("Você não está autorizado nesta conversa.");
    }

    const index = room.messages.findIndex(message =>
        message.id === messageId
    );

    if (index === -1) {
        throw new Error("Mensagem não encontrada.");
    }

    const message = room.messages[index];

    if (message.sender !== socketId) {
        throw new Error("Você só pode apagar mensagens enviadas por você.");
    }

    room.messages.splice(index, 1);
    return message;
}

// =====================================
// DESTRUIR SALA
// =====================================

function destroyRoom(roomCode, onCleanup) {

    const room = getRoom(roomCode);

    if (!room) return;

    room.active = false;

    if (room.cleanupTimer) {
        clearTimeout(room.cleanupTimer);
        room.cleanupTimer = null;
    }

    room.messages.length = 0;

    room.participants.clear();

    rooms.delete(roomCode);

    if (typeof onCleanup === "function") {
        onCleanup(roomCode);
    }

    console.log("Sala destruída:", roomCode);
}

// =====================================
// EXPORTAÇÕES
// =====================================

module.exports = {
    createRoom,
    getRoom,
    joinRoom,
    leaveRoom,
    removeParticipant,
    isRoomOwner,
    addMessage,
    deleteMessage,
    destroyRoom,
    validateVaultPin,
    hashVaultPin,
    validateVaultPinHash,
    MAX_VAULTS,
    MAX_PARTICIPANTS,
    RECONNECT_TIME
};
