
const crypto = require("crypto");

// =====================================
// VALIDAR CÓDIGO DA SALA
// =====================================

function validateRoomCode(roomCode) {

    if (typeof roomCode !== "string") {
        return false;
    }

    // Código hexadecimal de 12 caracteres
    return /^[a-f0-9]{12}$/i.test(roomCode);

}

// =====================================
// VALIDAR SENHA
// =====================================

function validatePassword(password) {

    if (typeof password !== "string") {
        return false;
    }

    if (password.length < 6 || password.length > 128) {
        return false;
    }

    return true;

}

function validateKeyVerifier(value) {
    return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}

// =====================================
// GERAR TOKEN SEGURO
// =====================================

function generateToken() {

    return crypto.randomBytes(32).toString("hex");

}

// =====================================
// COMPARAR TOKENS
// =====================================

function compareTokens(tokenA, tokenB) {

    if (
        typeof tokenA !== "string" ||
        typeof tokenB !== "string"
    ) {
        return false;
    }

    const bufferA = Buffer.from(tokenA);
    const bufferB = Buffer.from(tokenB);

    if (bufferA.length !== bufferB.length) {
        return false;
    }

    return crypto.timingSafeEqual(bufferA, bufferB);

}

// =====================================
// LIMPAR TEXTO
// =====================================

function sanitizeText(text, maxLength = 5000) {

    if (typeof text !== "string") {
        return "";
    }

    return text
        .trim()
        .slice(0, maxLength);

}

// =====================================
// EXPORTAÇÕES
// =====================================

module.exports = {
    validateRoomCode,
    validatePassword,
    validateKeyVerifier,
    generateToken,
    compareTokens,
    sanitizeText
};
