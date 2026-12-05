
const fs = require("fs");
const path = require("path");

// =====================================
// CONFIGURAÇÕES
// =====================================

const UPLOAD_DIR = path.join(__dirname, "../../../uploads");

// =====================================
// CRIAR PASTA SE NÃO EXISTIR
// =====================================

if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// =====================================
// LIMPAR ARQUIVOS DE UMA SALA
// =====================================

function cleanFiles(roomCode, filenames) {
    if (!roomCode || !Array.isArray(filenames)) return;

    for (const filename of filenames) {
        if (
            typeof filename !== "string" ||
            filename.includes("..") ||
            filename.includes("/") ||
            filename.includes("\\") ||
            !filename.startsWith(`${roomCode}_`)
        ) {
            continue;
        }

        const filePath = path.join(UPLOAD_DIR, filename);
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
            fs.unlinkSync(filePath);
        }
    }
}

function cleanRoomFiles(roomCode) {

    if (!roomCode) {
        return;
    }

    try {

        const files = fs.readdirSync(UPLOAD_DIR);

        let deleted = 0;

        for (const file of files) {

            // Os arquivos terão o código da sala no nome
            if (!file.startsWith(`${roomCode}_`)) {
                continue;
            }

            const filePath = path.join(UPLOAD_DIR, file);

            if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {

                fs.unlinkSync(filePath);

                deleted++;
            }
        }

        console.log(
            `[CLEANUP] Sala ${roomCode}: ${deleted} arquivo(s) removido(s).`
        );

    } catch (error) {

        console.error(
            "[CLEANUP] Erro ao remover arquivos:",
            error.message
        );

    }
}

// =====================================
// LIMPAR TODOS OS ARQUIVOS
// =====================================

function cleanAllFiles() {

    try {

        const files = fs.readdirSync(UPLOAD_DIR);

        for (const file of files) {

            const filePath = path.join(UPLOAD_DIR, file);

            if (fs.statSync(filePath).isFile()) {
                fs.unlinkSync(filePath);
            }

        }

        console.log("[CLEANUP] Arquivos temporários removidos.");

    } catch (error) {

        console.error(
            "[CLEANUP] Erro na limpeza geral:",
            error.message
        );

    }

}

// =====================================
// EXPORTAÇÕES
// =====================================

module.exports = {
    cleanRoomFiles,
    cleanFiles,
    cleanAllFiles
};
