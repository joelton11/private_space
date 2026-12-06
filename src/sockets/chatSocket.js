
const roomManager = require("./services/roomManager");
const messageService = require("./services/messageService");
const cleanupService = require("./services/cleanupService");
const security = require("./utils/security");

// =====================================
// CONFIGURAÇÃO DO SOCKET
// =====================================

function configureChatSocket(io) {

    const socketRooms = new Map();

    // =================================
    // CONEXÃO
    // =================================

    io.on("connection", (socket) => {

        console.log("[SOCKET] Conectado:", socket.id);

        // =================================
        // ENTRAR NA CONVERSA
        // =================================

        socket.on("join-room", (data, callback) => {

            try {

                const { roomCode, password } = data || {};

                if (!roomCode || !password) {
                    throw new Error("Informe o código e a senha.");
                }

                // Não permitir que um socket entre em várias salas
                if (socketRooms.has(socket.id)) {
                    throw new Error("Você já está em uma conversa.");
                }

                const room = roomManager.joinRoom(
                    roomCode,
                    socket.id,
                    password,
                    data.sessionToken
                );

                socket.join(roomCode);

                socketRooms.set(socket.id, roomCode);

                const participant = room.participants.get(socket.id);
                participant.token = security.generateToken();
                participant.sessionToken = participant.token;

                // Histórico temporário
                const history = messageService.getMessages(
                    roomCode,
                    socket.id
                );

                socket.emit("room-joined", {
                    roomCode,
                    participants: room.participants.size,
                    history,
                    isOwner: room.ownerSocketId === socket.id,
                    vaultCount: room.vaults.length,
                    canCreateVault:
                        room.vaults.length < roomManager.MAX_VAULTS &&
                        !room.vaults.some(vault => vault.createdBy === socket.id),
                    token: participant.token,
                    socketId: socket.id
                });

                // Avisar o outro participante
                socket.to(roomCode).emit("participant-joined", {
                    participants: room.participants.size
                });

                if (typeof callback === "function") {
                    callback({
                        success: true
                    });
                }

                console.log("[ROOM] Participante entrou:", roomCode);

            } catch (error) {

                if (typeof callback === "function") {
                    callback({
                        success: false,
                        message: error.message
                    });
                }

            }

        });

        // =================================
        // INDICADOR DE DIGITAÇÃO
        // =================================

        socket.on("typing", (payload) => {
            const roomCode = socketRooms.get(socket.id);
            if (!roomCode) return;

            socket.to(roomCode).emit("participant-typing", {
                isTyping: payload?.isTyping === true,
                socketId: socket.id
            });
        });

        // =================================
        // ENVIAR MENSAGEM
        // =================================

        socket.on("send-message", (payload, callback) => {

            try {

                const roomCode = socketRooms.get(socket.id);

                if (!roomCode) {
                    throw new Error("Você não está em uma conversa.");
                }

                const text = typeof payload === "string" ? payload : payload?.text;
                const replyToId = typeof payload === "object"
                    ? payload.replyToId
                    : null;

                const message = messageService.createMessage(
                    roomCode,
                    socket.id,
                    text,
                    replyToId
                );

                io.to(roomCode).emit("new-message", message);

                if (typeof callback === "function") {
                    callback({
                        success: true,
                        message
                    });
                }

            } catch (error) {

                if (typeof callback === "function") {
                    callback({
                        success: false,
                        message: error.message
                    });
                }

            }

        });

        socket.on("send-sticker", (payload, callback) => {
            try {
                const roomCode = socketRooms.get(socket.id);

                if (!roomCode) {
                    throw new Error("Você não está em uma conversa.");
                }

                const message = messageService.createStickerMessage(
                    roomCode,
                    socket.id,
                    payload?.sticker
                );

                io.to(roomCode).emit("new-message", message);
                callback?.({ success: true, message });
            } catch (error) {
                callback?.({ success: false, message: error.message });
            }
        });

        // =================================
        // ENVIAR IMAGENS
        // =================================

        socket.on("send-files", (payload, callback) => {

            try {

                const roomCode = socketRooms.get(socket.id);

                if (!roomCode) {
                    throw new Error("Você não está em uma conversa.");
                }

                const files = typeof payload === "object" ? payload.files : payload;
                const replyToId = typeof payload === "object"
                    ? payload.replyToId
                    : null;

                if (!Array.isArray(files) || files.length === 0) {
                    throw new Error("Nenhum arquivo foi enviado.");
                }

                if (files.length > 5) {
                    throw new Error("Máximo de 5 imagens por envio.");
                }

                const validFiles = files.filter(file =>
                    file &&
                    typeof file.filename === "string" &&
                    typeof file.url === "string" &&
                    file.url.startsWith(`/api/files/${roomCode}/`)
                );

                if (validFiles.length !== files.length) {
                    throw new Error("Arquivo inválido.");
                }

                const room = roomManager.getRoom(roomCode);
                let replyTo = null;

                if (replyToId) {
                    const original = room.messages.find(message =>
                        message.id === replyToId
                    );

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
                    sender: socket.id,
                    type: "files",
                    files: validFiles,
                    replyTo,
                    timestamp: Date.now()
                };

                roomManager.addMessage(roomCode, message);
                io.to(roomCode).emit("new-message", message);

                if (typeof callback === "function") {
                    callback({ success: true, message });
                }

            } catch (error) {

                if (typeof callback === "function") {
                    callback({
                        success: false,
                        message: error.message
                    });
                }

            }

        });

        // =================================
        // COFRE SECRETO COMPARTILHADO
        // =================================

        socket.on("create-vault", (payload, callback) => {
            try {
                const roomCode = socketRooms.get(socket.id);
                const room = roomCode ? roomManager.getRoom(roomCode) : null;
                const pin = payload?.pin;

                if (!room || !room.active) {
                    throw new Error("Conversa não encontrada.");
                }
                if (!roomManager.validateVaultPin(pin)) {
                    throw new Error("O PIN deve ter exatamente 4 dígitos.");
                }
                if (room.vaults.some(vault => vault.createdBy === socket.id)) {
                    throw new Error("Você já criou seu cofre nesta conversa.");
                }
                if (room.vaults.length >= roomManager.MAX_VAULTS) {
                    throw new Error("Esta conversa já possui dois cofres.");
                }
                if (room.vaults.some(vault =>
                    roomManager.validateVaultPinHash(vault, pin)
                )) {
                    throw new Error("Este PIN já está sendo usado por outro cofre.");
                }

                const vault = {
                    id: require("crypto").randomUUID(),
                    createdBy: socket.id,
                    pinHash: roomManager.hashVaultPin(pin),
                    files: []
                };
                room.vaults.push(vault);
                room.participants.get(socket.id).unlockedVaults.add(vault.id);
                io.to(roomCode).emit("vault-created", {
                    vaultCount: room.vaults.length,
                    createdBy: socket.id
                });

                callback?.({
                    success: true,
                    vaultId: vault.id,
                    files: vault.files
                });
            } catch (error) {
                callback?.({ success: false, message: error.message });
            }
        });

        socket.on("unlock-vault", (payload, callback) => {
            try {
                const roomCode = socketRooms.get(socket.id);
                const room = roomCode ? roomManager.getRoom(roomCode) : null;
                const pin = payload?.pin;

                if (!room || !room.active) {
                    throw new Error("Conversa não encontrada.");
                }
                if (room.vaults.length === 0) {
                    throw new Error("Nenhum cofre foi criado.");
                }

                const vault = room.vaults.find(item =>
                    roomManager.validateVaultPinHash(item, pin)
                );
                if (!vault) {
                    throw new Error("PIN incorreto.");
                }

                room.participants.get(socket.id).unlockedVaults.add(vault.id);
                callback?.({
                    success: true,
                    vaultId: vault.id,
                    files: vault.files
                });
            } catch (error) {
                callback?.({ success: false, message: error.message });
            }
        });

        socket.on("lock-vault", (payload, callback) => {
            const roomCode = socketRooms.get(socket.id);
            const room = roomCode ? roomManager.getRoom(roomCode) : null;
            const participant = room?.participants.get(socket.id);

            if (participant && payload?.vaultId) {
                participant.unlockedVaults.delete(payload.vaultId);
            }

            callback?.({ success: true });
        });

        socket.on("vault-files-added", (payload, callback) => {
            try {
                const roomCode = socketRooms.get(socket.id);
                const room = roomCode ? roomManager.getRoom(roomCode) : null;
                const participant = room?.participants.get(socket.id);
                const vaultId = payload?.vaultId;
                const vault = room?.vaults.find(item => item.id === vaultId);

                if (!room || !vault || !participant?.unlockedVaults.has(vaultId)) {
                    throw new Error("Desbloqueie o cofre primeiro.");
                }

                const files = Array.isArray(payload?.files) ? payload.files : [];
                if (files.length === 0) {
                    throw new Error("Nenhum arquivo foi enviado.");
                }

                for (const file of files) {
                    if (
                        typeof file.filename !== "string" ||
                        typeof file.url !== "string" ||
                        file.url !== `/api/files/secret/${roomCode}/${vaultId}/${file.filename}`
                    ) {
                        throw new Error("Arquivo inválido.");
                    }
                }

                vault.files.push(...files);
                for (const [participantId, roomParticipant] of room.participants) {
                    if (
                        roomParticipant.connected &&
                        roomParticipant.unlockedVaults.has(vaultId)
                    ) {
                        io.to(participantId).emit("vault-file-added", {
                            vaultId,
                            files
                        });
                    }
                }
                callback?.({ success: true, files: vault.files });
            } catch (error) {
                callback?.({ success: false, message: error.message });
            }
        });

        // =================================
        // APAGAR MENSAGEM PARA TODOS
        // =================================

        socket.on("delete-message", (payload, callback) => {
            try {
                const roomCode = socketRooms.get(socket.id);

                if (!roomCode) {
                    throw new Error("Você não está em uma conversa.");
                }

                const messageId = payload?.messageId;
                if (typeof messageId !== "string") {
                    throw new Error("Mensagem inválida.");
                }

                const deletedMessage = roomManager.deleteMessage(
                    roomCode,
                    socket.id,
                    messageId
                );

                cleanupService.cleanFiles(
                    roomCode,
                    Array.isArray(deletedMessage.files)
                        ? deletedMessage.files.map(file => file.filename)
                        : []
                );

                io.to(roomCode).emit("message-deleted", {
                    messageId
                });

                callback?.({ success: true, messageId });
            } catch (error) {
                callback?.({ success: false, message: error.message });
            }
        });

        // =================================
        // ENCERRAR CONVERSA
        // =================================

        socket.on("leave-room", (callback) => {

            const roomCode = socketRooms.get(socket.id);

            if (!roomCode) {
                return;
            }

            socket.to(roomCode).emit("participant-typing", {
                isTyping: false,
                socketId: socket.id
            });

            socketRooms.delete(socket.id);

            socket.leave(roomCode);

            const isOwner = roomManager.isRoomOwner(roomCode, socket.id);

            if (isOwner) {
                io.to(roomCode).emit("conversation-ending", {
                    message: "O criador da sala encerrou a conversa."
                });

                roomManager.destroyRoom(roomCode, (code) => {
                    cleanupService.cleanRoomFiles(code);
                    io.to(code).emit("conversation-destroyed");
                });

                callback?.({ success: true, ended: true });
                console.log("[ROOM] Sala encerrada pelo criador:", roomCode);
            } else {
                roomManager.removeParticipant(roomCode, socket.id);

                const room = roomManager.getRoom(roomCode);
                io.to(roomCode).emit("participant-left", {
                    participants: room?.participants.size || 0
                });

                callback?.({ success: true, left: true });
                console.log("[ROOM] Convidado saiu:", roomCode);
            }

        });

        // =================================
        // DESCONECTAR
        // =================================

        socket.on("disconnect", () => {

            const roomCode = socketRooms.get(socket.id);

            if (roomCode) {
                socket.to(roomCode).emit("participant-typing", {
                    isTyping: false,
                    socketId: socket.id
                });

                socketRooms.delete(socket.id);
                const isOwner = roomManager.isRoomOwner(roomCode, socket.id);

                roomManager.leaveRoom(
                    roomCode,
                    socket.id,
                    (code) => {

                        cleanupService.cleanRoomFiles(code);

                        io.to(code).emit("conversation-destroyed");

                    }
                );

                if (isOwner) {
                    io.to(roomCode).emit("participant-disconnected", {
                        message: "O criador perdeu a conexão."
                    });
                } else {
                    const room = roomManager.getRoom(roomCode);
                    io.to(roomCode).emit("participant-left", {
                        participants: room?.participants.size || 0
                    });
                }

            }

            console.log("[SOCKET] Desconectado:", socket.id);

        });

    });

}

module.exports = configureChatSocket;
