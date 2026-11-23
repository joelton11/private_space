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

test("accepts browser voice recordings with codec parameters", async () => {
    assert.equal(await filterFile("audio/webm;codecs=opus"), true);
    assert.equal(await filterFile("audio/ogg;codecs=opus"), true);
});

test("rejects unsupported upload MIME types", async () => {
    await assert.rejects(filterFile("application/octet-stream"), /Somente fotos/);
});
