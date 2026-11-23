
const multer = require("multer");
const path = require("path");
const crypto = require("crypto");

// =====================================
// CONFIGURAÇÕES
// =====================================

const UPLOAD_DIR = path.join(__dirname, "../../../uploads");

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const ALLOWED_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
    "audio/webm": ".weba",
    "audio/ogg": ".oga",
    "audio/mp4": ".m4a"
};

function getAllowedExtension(mimeType) {
    const baseMimeType = mimeType.split(";")[0].trim().toLowerCase();
    return ALLOWED_TYPES[baseMimeType];
}

// =====================================
// ARMAZENAMENTO
// =====================================

const storage = multer.diskStorage({

    destination: (req, file, callback) => {

        callback(null, UPLOAD_DIR);

    },

    filename: (req, file, callback) => {

        const roomCode = req.roomCode;

        if (!roomCode) {
            return callback(new Error("Sala não identificada."));
        }

        const extension = getAllowedExtension(file.mimetype);

        if (!extension) {
            return callback(new Error("Formato de imagem não permitido."));
        }

        const uniqueName =
            `${roomCode}_${crypto.randomUUID()}${extension}`;

        callback(null, uniqueName);

    }

});

// =====================================
// FILTRO DE ARQUIVOS
// =====================================

function fileFilter(req, file, callback) {

    if (!getAllowedExtension(file.mimetype)) {
        return callback(
            new Error("Somente fotos, vídeos MP4/WEBM e áudios de voz são permitidos.")
        );
    }

    callback(null, true);

}

// =====================================
// CONFIGURAÇÃO DO MULTER
// =====================================

const upload = multer({

    storage,

    limits: {
        fileSize: MAX_FILE_SIZE,
        files: 5
    },

    fileFilter

});

// =====================================
// EXPORTAÇÕES
// =====================================

module.exports = upload;
