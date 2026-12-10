
const express = require("express");
const router = express.Router();

const roomManager = require("../services/roomManager");
const security = require("../utils/security");

// =====================================
// ACESSO AO CHAT EXCLUSIVO
// =====================================

router.get("/exclusive/access", (req, res) => {
    try {
        const room = roomManager.getExclusiveRoom(
            process.env.EXCLUSIVE_CHAT_PASSWORD
        );

        res.json({
            success: true,
            room: {
                code: room.id
            }
        });
    } catch (error) {
        res.status(503).json({
            success: false,
            message: error.message
        });
    }
});

// =====================================
// CRIAR SALA PRIVADA
// =====================================

router.post("/create", (req, res) => {

    try {

        const { password, keyVerifier } = req.body;

        // Validar senha
        if (!security.validatePassword(password)) {
            return res.status(400).json({
                success: false,
                message: "A senha deve ter entre 6 e 128 caracteres."
            });
        }
        if (!security.validateKeyVerifier(keyVerifier)) {
            return res.status(400).json({
                success: false,
                message: "A chave de criptografia da sala é inválida."
            });
        }

        // Criar sala
        const room = roomManager.createRoom(password, keyVerifier);

        res.status(201).json({
            success: true,
            message: "Sala privada criada com sucesso!",
            room: {
                code: room.id,
                link: room.link
            }
        });

    } catch (error) {

        res.status(500).json({
            success: false,
            message: "Não foi possível criar a sala."
        });

    }

});

// =====================================
// VERIFICAR SE A SALA EXISTE
// =====================================

router.get("/:roomCode", (req, res) => {

    try {

        const { roomCode } = req.params;

        if (!security.validateRoomCode(roomCode)) {
            return res.status(400).json({
                success: false,
                message: "Código de sala inválido."
            });
        }

        const room = roomManager.getRoom(roomCode);

        if (!room || !room.active) {
            return res.status(404).json({
                success: false,
                message: "Esta conversa não existe ou já foi encerrada."
            });
        }

        res.json({
            success: true,
            message: "Sala disponível."
        });

    } catch (error) {

        res.status(500).json({
            success: false,
            message: "Erro ao consultar sala."
        });

    }

});

module.exports = router;
