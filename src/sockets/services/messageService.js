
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

function validateEncryptedEnvelope(envelope) {
    if (
        !envelope ||
        envelope.version !== 1 ||
        typeof envelope.iv !== "string" ||
        !/^[A-Za-z0-9_-]{16}$/.test(envelope.iv) ||
        typeof envelope.ciphertext !== "string" ||
        !/^[A-Za-z0-9_-]{22,32000}$/.test(envelope.ciphertext) ||
        envelope.ciphertext.length % 4 === 1
    ) {
        throw new Error("Conteúdo criptografado inválido.");
    }

    return {
        version: 1,
        iv: envelope.iv,
        ciphertext: envelope.ciphertext
    };
}

function createEncryptedMessage(roomCode, socketId, envelope, files = []) {
    const room = roomManager.getRoom(roomCode);
    if (!room || !room.active) {
        throw new Error("Conversa não encontrada.");
    }

    const participant = room.participants.get(socketId);
    if (!participant || !participant.connected) {
        throw new Error("Você não está autorizado nesta conversa.");
    }

    const encryptedEnvelope = validateEncryptedEnvelope(envelope);
    if (!Array.isArray(files) || files.length > 5) {
        throw new Error("Lista de arquivos inválida.");
    }

    const fileRefs = files.map(file => {
        if (
            !file ||
            typeof file.filename !== "string" ||
            !file.filename.startsWith(`${roomCode}_`) ||
            !/^[a-f0-9-]{36}\.bin$/i.test(file.filename.slice(roomCode.length + 1)) ||
            file.url !== `/api/files/${roomCode}/${file.filename}`
        ) {
            throw new Error("Referência de arquivo inválida.");
        }

        return {
            filename: file.filename,
            url: file.url
        };
    });

    if (new Set(fileRefs.map(file => file.filename)).size !== fileRefs.length) {
        throw new Error("Referência de arquivo duplicada.");
    }

    const message = {
        id: require("crypto").randomUUID(),
        sender: socketId,
        envelope: encryptedEnvelope,
        files: fileRefs,
        timestamp: Date.now()
    };

    roomManager.addMessage(roomCode, message);
    return message;
}

function markMessageRead(roomCode, socketId, messageId) {
    const room = roomManager.getRoom(roomCode);
    if (!room || !room.active) {
        throw new Error("Conversa não encontrada.");
    }

    const participant = room.participants.get(socketId);
    if (!participant || !participant.connected) {
        throw new Error("Você não está autorizado nesta conversa.");
    }

    const message = room.messages.find(item => item.id === messageId);
    if (!message) {
        throw new Error("Mensagem não encontrada.");
    }
    if (message.sender === socketId) {
        throw new Error("Você não pode marcar sua própria mensagem como visualizada.");
    }
    if (message.readAt) {
        return null;
    }

    message.readAt = Date.now();
    return {
        messageId: message.id,
        reader: socketId,
        readAt: message.readAt
    };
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
    createEncryptedMessage,
    markMessageRead,
    createStickerMessage,
    getMessages,
    validateMessage,
    validateEncryptedEnvelope
};
