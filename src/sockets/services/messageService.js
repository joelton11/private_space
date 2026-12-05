
const roomManager = require("./roomManager");

// =====================================
// CONFIGURAÇÕES
// =====================================

const MAX_MESSAGE_LENGTH = 5000;
const STICKERS = Object.freeze({
    happy: "😄",
    love: "😍",
    laugh: "😂",
    hug: "🥰",
    cool: "😎",
    wink: "😉",
    wow: "😮",
    sad: "😢",
    angry: "😡",
    party: "🥳",
    wave: "👋",
    heart: "❤️"
});

// =====================================
// VALIDAR MENSAGEM
// =====================================

function validateMessage(text) {

    if (typeof text !== "string") {
        throw new Error("Mensagem inválida.");
    }

    const content = text.trim();

    if (!content) {
        throw new Error("A mensagem não pode estar vazia.");
    }

    if (content.length > MAX_MESSAGE_LENGTH) {
        throw new Error("A mensagem ultrapassou o limite de caracteres.");
    }

    return content;
}

// =====================================
// CRIAR MENSAGEM
// =====================================

function createMessage(roomCode, socketId, text, replyToId) {

    const room = roomManager.getRoom(roomCode);

    if (!room || !room.active) {
        throw new Error("Conversa não encontrada.");
    }

    const participant = room.participants.get(socketId);

    if (!participant || !participant.connected) {
        throw new Error("Você não está autorizado nesta conversa.");
    }

    const content = validateMessage(text);

    let replyTo = null;

    if (replyToId) {
        const original = room.messages.find(message => message.id === replyToId);

        if (!original) {
            throw new Error("A mensagem respondida não foi encontrada.");
        }

        replyTo = {
            id: original.id,
            sender: original.sender,
            type: original.type,
            content: original.content || null,
            fileCount: Array.isArray(original.files) ? original.files.length : 0
        };
    }

    const message = {
        id: require("crypto").randomUUID(),

        sender: socketId,

        content,

        type: "text",

        replyTo,

        timestamp: Date.now()
    };

    roomManager.addMessage(roomCode, message);

    return message;
}

function createStickerMessage(roomCode, socketId, stickerKey) {
    const room = roomManager.getRoom(roomCode);

    if (!room || !room.active) {
        throw new Error("Conversa não encontrada.");
    }

    const participant = room.participants.get(socketId);

    if (!participant || !participant.connected) {
        throw new Error("Você não está autorizado nesta conversa.");
    }

    if (!Object.prototype.hasOwnProperty.call(STICKERS, stickerKey)) {
        throw new Error("Figurinha inválida.");
    }

    const sticker = STICKERS[stickerKey];
    const message = {
        id: require("crypto").randomUUID(),
        sender: socketId,
        type: "sticker",
        sticker,
        timestamp: Date.now()
    };

    roomManager.addMessage(roomCode, message);
    return message;
}

// =====================================
// HISTÓRICO TEMPORÁRIO
// =====================================

function getMessages(roomCode, socketId) {

    const room = roomManager.getRoom(roomCode);

    if (!room || !room.active) {
        throw new Error("Conversa indisponível.");
    }

    const participant = room.participants.get(socketId);

    if (!participant || !participant.connected) {
        throw new Error("Acesso não autorizado.");
    }

    return room.messages;
}

// =====================================
// EXPORTAÇÕES
// =====================================

module.exports = {
    createMessage,
    createStickerMessage,
    getMessages,
    validateMessage
};
