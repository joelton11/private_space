const test = require("node:test");
const assert = require("node:assert/strict");
const upload = require("../src/sockets/middleware/upload");

function filterFile(mimetype) {
    return new Promise((resolve, reject) => {
        upload.fileFilter({}, { mimetype }, (error, accepted) => {
            if (error) reject(error);
            else resolve(accepted);
        });
    });
}

test("accepts only encrypted binary uploads", async () => {
    assert.equal(await filterFile("application/octet-stream"), true);
});

test("rejects plaintext media uploads", async () => {
    await assert.rejects(filterFile("image/jpeg"), /arquivos criptografados/);
    await assert.rejects(filterFile("audio/webm;codecs=opus"), /arquivos criptografados/);
});

