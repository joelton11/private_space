
const roomManager = require("./services/roomManager");
const messageService = require("./services/messageService");
const cleanupService = require("./services/cleanupService");
const security = require("./utils/security");
const checkersService = require("./services/checkersService");
const connectFourService = require("./services/connectFourService");

const GAME_TYPES = new Set(["checkers", "connect-four"]);

function getPlayerColor(participant, gameType) {
    if (gameType === "connect-four") {
        return participant.checkersColor === "white" ? "red" : "yellow";
    }
    return participant.checkersColor;
}

function getRoomGameState(room, participant, gameType) {
    if (gameType === "checkers" && room.checkersGame) {
        return checkersService.getPlayerState(
            room.checkersGame,
            participant.checkersColor
        );
    }
    if (gameType === "connect-four" && room.connectFourGame) {
        return connectFourService.getPlayerState(
            room.connectFourGame,
            getPlayerColor(participant, gameType)
        );
    }
    return null;
}

function getExclusiveState(room, socketId) {
    const participant = room.participants.get(socketId);
    if (!room.isExclusive || !participant) return null;

    const connectedParticipants = [...room.participants.values()]
        .filter(item => item.connected);
    const gameType = participant.gameType || null;
    const ready = connectedParticipants.length === 2 &&
        connectedParticipants.every(item =>
            item.mode === "game" && item.gameType === gameType
        ) &&
        GAME_TYPES.has(gameType);

    return {
        players: connectedParticipants.map(item => ({
            socketId: item.socketId,
            mode: item.mode,
            color: item.checkersColor,
            gameType: item.gameType || null
        })),
        playerMode: participant.mode,
        gameType,
        ready,
        game: ready ? getRoomGameState(room, participant, gameType) : null
    };
}

function broadcastExclusiveState(io, room) {
    if (!room?.isExclusive) return;

    for (const participant of room.participants.values()) {
        if (!participant.connected) continue;
        io.to(participant.socketId).emit(
            "exclusive-state",
            getExclusiveState(room, participant.socketId)
        );
    }
}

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

                const { roomCode, password, keyVerifier } = data || {};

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
                    data.sessionToken,
                    keyVerifier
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
                    participants: [...room.participants.values()]
                        .filter(item => item.connected).length,
                    history,
                    isOwner: room.ownerSocketId === socket.id,
                    isExclusive: room.isExclusive === true,
                    exclusiveState: getExclusiveState(room, socket.id),
                    vaultCount: room.vaults.length,
                    canCreateVault:
                        room.vaults.length < roomManager.MAX_VAULTS &&
                        !room.vaults.some(vault => vault.createdBy === socket.id),
                    token: participant.token,
                    socketId: socket.id
                });

                // Avisar o outro participante
                socket.to(roomCode).emit("participant-joined", {
                    participants: [...room.participants.values()]
                        .filter(item => item.connected).length
                });
                broadcastExclusiveState(io, room);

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

                const message = messageService.createEncryptedMessage(
                    roomCode,
                    socket.id,
                    payload?.envelope,
                    payload?.files || []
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

        socket.on("read-message", (payload, callback) => {
            try {
                const roomCode = socketRooms.get(socket.id);
                if (!roomCode) {
                    throw new Error("Você não está em uma conversa.");
                }

                if (typeof payload?.messageId !== "string") {
                    throw new Error("Mensagem inválida.");
                }

                const receipt = messageService.markMessageRead(
                    roomCode,
                    socket.id,
                    payload.messageId
                );
                if (receipt) {
                    io.to(roomCode).emit("message-read", receipt);
                }

                callback?.({ success: true });
            } catch (error) {
                callback?.({ success: false, message: error.message });
            }
        });

        socket.on("set-exclusive-mode", (payload, callback) => {
            try {
                const roomCode = socketRooms.get(socket.id);
                const room = roomCode ? roomManager.getRoom(roomCode) : null;
                const participant = room?.participants.get(socket.id);
                const mode = payload?.mode;
                const gameType = payload?.gameType;

                if (!room?.isExclusive || !participant?.connected) {
                    throw new Error("Este recurso está disponível apenas no chat exclusivo.");
                }
                if (mode !== "chat" && mode !== "game") {
                    throw new Error("Modo inválido.");
                }
                if (mode === "game" && !GAME_TYPES.has(gameType)) {
                    throw new Error("Escolha um jogo válido.");
                }
                const activeGameType = room.checkersGame
                    ? "checkers"
                    : room.connectFourGame
                        ? "connect-four"
                        : null;
                if (mode === "game" && activeGameType && gameType !== activeGameType) {
                    throw new Error("Volte ao chat antes de trocar de jogo.");
                }

                const connectedParticipants = [...room.participants.values()]
                    .filter(item => item.connected);
                if (mode === "chat" && activeGameType) {
                    for (const roomParticipant of room.participants.values()) {
                        roomParticipant.mode = "chat";
                        roomParticipant.gameType = null;
                    }
                    room.checkersGame = null;
                    room.connectFourGame = null;
                } else {
                    participant.mode = mode;
                    participant.gameType = mode === "game" ? gameType : null;
                }

                const gameReady = connectedParticipants.length === 2 &&
                    connectedParticipants.every(item =>
                        item.mode === "game" && item.gameType === gameType
                    );
                if (gameReady && !activeGameType) {
                    if (gameType === "checkers") {
                        room.checkersGame = checkersService.createGame();
                    } else {
                        room.connectFourGame = connectFourService.createGame();
                    }
                }

                broadcastExclusiveState(io, room);
                callback?.({ success: true });
            } catch (error) {
                callback?.({ success: false, message: error.message });
            }
        });

        socket.on("checkers-move", (payload, callback) => {
            try {
                const roomCode = socketRooms.get(socket.id);
                const room = roomCode ? roomManager.getRoom(roomCode) : null;
                const participant = room?.participants.get(socket.id);
                const connectedParticipants = room
                    ? [...room.participants.values()].filter(item => item.connected)
                    : [];
                const gameReady = connectedParticipants.length === 2 &&
                    connectedParticipants.every(item =>
                        item.mode === "game" && item.gameType === "checkers"
                    );

                if (
                    !room?.isExclusive ||
                    !participant?.connected ||
                    !gameReady ||
                    !room.checkersGame
                ) {
                    throw new Error("A partida ainda não está disponível.");
                }

                checkersService.playMove(
                    room.checkersGame,
                    participant.checkersColor,
                    payload?.from,
                    payload?.to
                );
                broadcastExclusiveState(io, room);
                callback?.({ success: true });
            } catch (error) {
                callback?.({ success: false, message: error.message });
            }
        });

        socket.on("connect-four-move", (payload, callback) => {
            try {
                const roomCode = socketRooms.get(socket.id);
                const room = roomCode ? roomManager.getRoom(roomCode) : null;
                const participant = room?.participants.get(socket.id);
                const connectedParticipants = room
                    ? [...room.participants.values()].filter(item => item.connected)
                    : [];
                const gameReady = connectedParticipants.length === 2 &&
                    connectedParticipants.every(item =>
                        item.mode === "game" && item.gameType === "connect-four"
                    );

                if (
                    !room?.isExclusive ||
                    !participant?.connected ||
                    !gameReady ||
                    !room.connectFourGame
                ) {
                    throw new Error("A partida ainda não está disponível.");
                }

                connectFourService.playMove(
                    room.connectFourGame,
                    getPlayerColor(participant, "connect-four"),
                    payload?.column
                );
                broadcastExclusiveState(io, room);
                callback?.({ success: true });
            } catch (error) {
                callback?.({ success: false, message: error.message });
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

                const submittedFiles = Array.isArray(payload?.files) ? payload.files : [];
                if (submittedFiles.length === 0) {
                    throw new Error("Nenhum arquivo foi enviado.");
                }

                const files = submittedFiles.map(file => {
                    if (
                        !file ||
                        typeof file.filename !== "string" ||
                        !file.filename.startsWith(`${roomCode}_`) ||
                        !/^[a-f0-9-]{36}\.bin$/i.test(
                            file.filename.slice(roomCode.length + 1)
                        ) ||
                        file.url !== `/api/files/secret/${roomCode}/${vaultId}/${file.filename}`
                    ) {
                        throw new Error("Arquivo inválido.");
                    }
                    return {
                        filename: file.filename,
                        url: file.url,
                        envelope: messageService.validateEncryptedEnvelope(file.envelope)
                    };
                });

                vault.files.push(...files);
                for (const [participantId, roomParticipant] of room.participants) {
                    if (
                        roomParticipant.connected &&
                        participantId !== socket.id &&
                        roomParticipant.unlockedVaults.has(vaultId)
                    ) {
                        io.to(participantId).emit("vault-file-added", {
                            vaultId,
                            files
                        });
                    }
                }
                callback?.({
                    success: true,
                    files: payload?.returnAddedFilesOnly === true
                        ? files
                        : vault.files
                });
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
            const room = roomManager.getRoom(roomCode);

            if (room?.isExclusive) {
                roomManager.removeParticipant(roomCode, socket.id);
                io.to(roomCode).emit("participant-left", {
                    participants: [...room.participants.values()]
                        .filter(participant => participant.connected).length
                });
                broadcastExclusiveState(io, room);
                callback?.({ success: true, left: true, exclusive: true });
                console.log("[ROOM] Participante saiu do chat exclusivo:", roomCode);
            } else if (isOwner) {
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
                    participants: room
                        ? [...room.participants.values()]
                            .filter(participant => participant.connected).length
                        : 0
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
                const room = roomManager.getRoom(roomCode);

                roomManager.leaveRoom(
                    roomCode,
                    socket.id,
                    (code) => {

                        cleanupService.cleanRoomFiles(code);

                        io.to(code).emit("conversation-destroyed");

                    }
                );

                if (room?.isExclusive) {
                    io.to(roomCode).emit("participant-left", {
                        participants: [...room.participants.values()]
                            .filter(participant => participant.connected).length
                    });
                    broadcastExclusiveState(io, room);
                } else if (isOwner) {
                    io.to(roomCode).emit("participant-disconnected", {
                        message: "O criador perdeu a conexão."
                    });
                } else {
                    const room = roomManager.getRoom(roomCode);
                    io.to(roomCode).emit("participant-left", {
                        participants: room
                            ? [...room.participants.values()]
                                .filter(participant => participant.connected).length
                            : 0
                    });
                }

            }

            console.log("[SOCKET] Desconectado:", socket.id);

        });

    });

}

module.exports = configureChatSocket;
