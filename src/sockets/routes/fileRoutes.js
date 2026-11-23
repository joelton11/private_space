
const express = require("express");
const router = express.Router();

const path = require("path");
const fs = require("fs");
const multer = require("multer");

const roomManager = require("../services/roomManager");
const security = require("../utils/security");
const upload = require("../middleware/upload");

const UPLOAD_DIR = path.join(__dirname, "../../../uploads");

// =====================================
// AUTENTICAÇÃO DA SALA
// =====================================

function authorizeRoom(req, res, next) {

    const roomCode = req.params.roomCode;
    const token = req.get("X-Chat-Token") || req.query.token;

    if (!security.validateRoomCode(roomCode)) {
        return res.status(400).json({
            success: false,
            message: "Código inválido."
        });
    }

    const room = roomManager.getRoom(roomCode);

    if (!room || !room.active) {
        return res.status(404).json({
            success: false,
            message: "Conversa encerrada."
        });
    }

    if (!token) {
        return res.status(401).json({
            success: false,
            message: "Autenticação necessária."
        });
    }

    const authorized = [...room.participants.values()]
        .some(item => item.connected && item.token &&
            security.compareTokens(item.token, token));

    if (!authorized) {

        return res.status(403).json({
            success: false,
            message: "Acesso não autorizado."
        });
    }

    req.authorizedRoom = room;

    next();
}

function authorizeVault(req, res, next) {
    const token = req.get("X-Chat-Token") || req.query.token;
    const room = req.authorizedRoom;
    const participant = [...room.participants.values()]
        .find(item => item.connected && item.token &&
            security.compareTokens(item.token, token));
    const vault = room.vaults.find(item => item.id === req.params.vaultId);

    if (!vault || !participant?.unlockedVaults.has(vault.id)) {
        return res.status(403).json({
            success: false,
            message: "Desbloqueie o cofre primeiro."
        });
    }

    req.authorizedVault = vault;
    next();
}

router.post("/secret/:roomCode/:vaultId", (req, res, next) => {
    req.roomCode = req.params.roomCode;
    next();
}, authorizeRoom, authorizeVault, upload.array("images", 5), (req, res) => {
    const files = (req.files || []).map(file => ({
        filename: file.filename,
        url: `/api/files/secret/${req.params.roomCode}/${req.params.vaultId}/${file.filename}`,
        size: file.size,
        kind: file.mimetype.startsWith("audio/")
            ? "audio"
            : file.mimetype.startsWith("video/")
                ? "video"
                : "image"
    }));

    res.status(201).json({
        success: true,
        files
    });
});

router.get("/secret/:roomCode/:vaultId/:filename", authorizeRoom, authorizeVault, (req, res) => {
    const { roomCode, filename } = req.params;

    if (
        filename.includes("..") ||
        filename.includes("/") ||
        filename.includes("\\") ||
        !filename.startsWith(`${roomCode}_`)
    ) {
        return res.status(400).json({
            success: false,
            message: "Arquivo inválido."
        });
    }

    const filePath = path.join(UPLOAD_DIR, filename);

    if (!fs.existsSync(filePath)) {
        return res.status(404).json({
            success: false,
            message: "Arquivo não encontrado."
        });
    }

    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.sendFile(filePath);
});

router.post("/:roomCode", (req, res, next) => {
    const roomCode = req.params.roomCode;

    if (!security.validateRoomCode(roomCode)) {
        return res.status(400).json({
            success: false,
            message: "Código inválido."
        });
    }

    req.roomCode = roomCode;
    next();

}, authorizeRoom, upload.array("images", 5), (req, res) => {

    const files = (req.files || []).map(file => ({
        filename: file.filename,
        url: `/api/files/${req.params.roomCode}/${file.filename}`,
        downloadUrl: `/api/files/${req.params.roomCode}/${file.filename}/download`,
        size: file.size,
        kind: file.mimetype.startsWith("audio/")
            ? "audio"
            : file.mimetype.startsWith("video/")
                ? "video"
                : "image"
    }));

    res.status(201).json({
        success: true,
        files
    });

});

// =====================================
// VISUALIZAR FOTO
// =====================================

router.get("/:roomCode/:filename", authorizeRoom, (req, res) => {

    const { roomCode, filename } = req.params;

    // Impedir caminhos maliciosos
    if (
        filename.includes("..") ||
        filename.includes("/") ||
        filename.includes("\\") ||
        !filename.startsWith(`${roomCode}_`)
    ) {
        return res.status(400).json({
            success: false,
            message: "Arquivo inválido."
        });
    }

    const filePath = path.join(UPLOAD_DIR, filename);

    if (!fs.existsSync(filePath)) {
        return res.status(404).json({
            success: false,
            message: "Foto não encontrada."
        });
    }

    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");

    res.sendFile(filePath);

});

// =====================================
// BAIXAR FOTO
// =====================================

router.get("/:roomCode/:filename/download", authorizeRoom, (req, res) => {

    const { roomCode, filename } = req.params;

    if (
        filename.includes("..") ||
        filename.includes("/") ||
        filename.includes("\\") ||
        !filename.startsWith(`${roomCode}_`)
    ) {
        return res.status(400).json({
            success: false,
            message: "Arquivo inválido."
        });
    }

    const filePath = path.join(UPLOAD_DIR, filename);

    if (!fs.existsSync(filePath)) {
        return res.status(404).json({
            success: false,
            message: "Foto não encontrada."
        });
    }

    res.setHeader("Cache-Control", "no-store");

    res.download(filePath, filename);

});

router.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
            return res.status(413).json({
                success: false,
                message: "Cada imagem pode ter no máximo 10 MB."
            });
        }

        if (error.code === "LIMIT_FILE_COUNT") {
            return res.status(400).json({
                success: false,
                message: "Máximo de 5 imagens por envio."
            });
        }
    }

    if (error) {
        return res.status(400).json({
            success: false,
            message: error.message || "Não foi possível enviar o arquivo."
        });
    }

    next();
});

module.exports = router;
