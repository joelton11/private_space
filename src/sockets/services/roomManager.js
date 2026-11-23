
const crypto = require("crypto");

// Salas armazenadas na memória RAM
const rooms = new Map();

// Configurações
const MAX_PARTICIPANTS = 2;
const MAX_VAULTS = 2;
const RECONNECT_TIME = 30 * 1000;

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

function createRoom(password) {

    if (!password || password.length < 6) {
        throw new Error("A senha deve ter pelo menos 6 caracteres.");
    }

    let roomCode;

    do {
        roomCode = generateRoomCode();
    } while (rooms.has(roomCode));

    const room = {
        id: roomCode,
        password: hashPassword(password),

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

function joinRoom(roomCode, socketId, password) {

    const room = getRoom(roomCode);

    if (!room || !room.active) {
        throw new Error("Sala não encontrada ou encerrada.");
    }

    if (!validatePassword(room, password)) {
        throw new Error("Senha incorreta.");
    }

    if (room.participants.has(socketId)) {
        return room;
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

    return room;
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

    const connected = [...room.participants.values()]
        .filter(item => item.connected);

    // Se não houver mais ninguém conectado
    if (connected.length === 0) {

        room.cleanupTimer = setTimeout(() => {
            destroyRoom(roomCode, onCleanup);
        }, RECONNECT_TIME);
    }

    // Se uma pessoa sair, inicia o encerramento
    else {

        room.cleanupTimer = setTimeout(() => {
            destroyRoom(roomCode, onCleanup);
        }, RECONNECT_TIME);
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
    addMessage,
    destroyRoom,
    validateVaultPin,
    hashVaultPin,
    validateVaultPinHash,
    MAX_VAULTS,
    MAX_PARTICIPANTS,
    RECONNECT_TIME
};
