"use strict";

(function attachE2EE(global) {
    const cryptoApi = global.crypto;
    const encoder = new TextEncoder();
    const MAX_ENVELOPE_LENGTH = 32000;
    const EXCLUSIVE_KEY_ITERATIONS = 310000;

    function ensureCrypto() {
        if (!cryptoApi?.subtle || !cryptoApi.getRandomValues) {
            throw new Error("Este navegador não oferece suporte à criptografia segura.");
        }
    }

    function bytesToBase64Url(bytes) {
        let binary = "";
        for (const byte of bytes) {
            binary += String.fromCharCode(byte);
        }
        return global.btoa(binary)
            .replace(/\+/g, "-")
            .replace(/\//g, "_")
            .replace(/=+$/g, "");
    }

    function base64UrlToBytes(value) {
        if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) {
            throw new Error("Dados criptografados inválidos.");
        }

        const base64 = value
            .replace(/-/g, "+")
            .replace(/_/g, "/")
            .padEnd(Math.ceil(value.length / 4) * 4, "=");
        const binary = global.atob(base64);
        return Uint8Array.from(binary, character => character.charCodeAt(0));
    }

    function generateRoomKey() {
        ensureCrypto();
        return bytesToBase64Url(cryptoApi.getRandomValues(new Uint8Array(32)));
    }

    async function importRoomKey(value) {
        ensureCrypto();
        const rawKey = base64UrlToBytes(value);
        if (rawKey.byteLength !== 32) {
            throw new Error("A chave desta conversa é inválida.");
        }

        return cryptoApi.subtle.importKey(
            "raw",
            rawKey,
            { name: "AES-GCM" },
            false,
            ["encrypt", "decrypt"]
        );
    }

    async function createKeyVerifier(value) {
        ensureCrypto();
        const rawKey = base64UrlToBytes(value);
        if (rawKey.byteLength !== 32) {
            throw new Error("A chave desta conversa é inválida.");
        }

        const digest = await cryptoApi.subtle.digest("SHA-256", rawKey);
        return bytesToBase64Url(new Uint8Array(digest));
    }

    async function deriveExclusiveRoomKey(password, roomCode) {
        ensureCrypto();
        if (typeof password !== "string" || typeof roomCode !== "string") {
            throw new Error("A senha do chat exclusivo é inválida.");
        }

        const material = await cryptoApi.subtle.importKey(
            "raw",
            encoder.encode(password),
            "PBKDF2",
            false,
            ["deriveBits"]
        );
        const rawKey = new Uint8Array(await cryptoApi.subtle.deriveBits(
            {
                name: "PBKDF2",
                salt: encoder.encode(`anthropic-exclusive-chat:${roomCode}`),
                iterations: EXCLUSIVE_KEY_ITERATIONS,
                hash: "SHA-256"
            },
            material,
            256
        ));
        const key = bytesToBase64Url(rawKey);
        return {
            key,
            keyVerifier: await createKeyVerifier(key)
        };
    }

    async function encryptJson(key, value) {
        ensureCrypto();
        const iv = cryptoApi.getRandomValues(new Uint8Array(12));
        const plaintext = encoder.encode(JSON.stringify(value));
        const ciphertext = new Uint8Array(await cryptoApi.subtle.encrypt(
            { name: "AES-GCM", iv },
            key,
            plaintext
        ));

        const envelope = {
            version: 1,
            iv: bytesToBase64Url(iv),
            ciphertext: bytesToBase64Url(ciphertext)
        };
        if (envelope.ciphertext.length > MAX_ENVELOPE_LENGTH) {
            throw new Error("O conteúdo criptografado é grande demais.");
        }
        return envelope;
    }

    async function decryptJson(key, envelope) {
        ensureCrypto();
        if (
            !envelope ||
            envelope.version !== 1 ||
            typeof envelope.iv !== "string" ||
            typeof envelope.ciphertext !== "string" ||
            envelope.ciphertext.length > MAX_ENVELOPE_LENGTH
        ) {
            throw new Error("Mensagem criptografada inválida.");
        }

        const iv = base64UrlToBytes(envelope.iv);
        const ciphertext = base64UrlToBytes(envelope.ciphertext);
        if (iv.byteLength !== 12 || ciphertext.byteLength < 16) {
            throw new Error("Mensagem criptografada inválida.");
        }

        const plaintext = await cryptoApi.subtle.decrypt(
            { name: "AES-GCM", iv },
            key,
            ciphertext
        );
        return JSON.parse(new TextDecoder().decode(plaintext));
    }

    async function encryptBytes(key, data) {
        ensureCrypto();
        const iv = cryptoApi.getRandomValues(new Uint8Array(12));
        const ciphertext = await cryptoApi.subtle.encrypt(
            { name: "AES-GCM", iv },
            key,
            data
        );
        return {
            iv: bytesToBase64Url(iv),
            ciphertext: new Uint8Array(ciphertext)
        };
    }

    async function decryptBytes(key, ivValue, ciphertext) {
        ensureCrypto();
        const iv = base64UrlToBytes(ivValue);
        if (iv.byteLength !== 12) {
            throw new Error("Arquivo criptografado inválido.");
        }

        return cryptoApi.subtle.decrypt(
            { name: "AES-GCM", iv },
            key,
            ciphertext
        );
    }

    const api = Object.freeze({
        generateRoomKey,
        importRoomKey,
        createKeyVerifier,
        deriveExclusiveRoomKey,
        encryptJson,
        decryptJson,
        encryptBytes,
        decryptBytes
    });

    global.E2EE = api;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(globalThis);
