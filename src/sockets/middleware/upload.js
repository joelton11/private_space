
const multer = require("multer");
const path = require("path");
const crypto = require("crypto");

// =====================================
// CONFIGURAÇÕES
// =====================================

const UPLOAD_DIR = path.join(__dirname, "../../../uploads");
const VAULT_MAX_FILE_SIZE_BYTES = 250 * 1024 * 1024;
const AES_GCM_TAG_SIZE_BYTES = 16;

const ALLOWED_TYPES = {
    "application/octet-stream": ".bin"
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
            new Error("Somente arquivos criptografados são aceitos.")
        );
    }

    callback(null, true);

}

// =====================================
// CONFIGURAÇÃO DO MULTER
// =====================================

function createUpload(options = {}) {
    return multer({
        storage,
        fileFilter,
        ...options
    });
}

const upload = createUpload();
upload.createWithLimits = limits => createUpload({ limits });
upload.VAULT_MAX_FILE_SIZE_BYTES = VAULT_MAX_FILE_SIZE_BYTES;
upload.AES_GCM_TAG_SIZE_BYTES = AES_GCM_TAG_SIZE_BYTES;

// =====================================
// EXPORTAÇÕES
// =====================================

module.exports = upload;
