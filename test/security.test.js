const test = require("node:test");
const assert = require("node:assert/strict");
const security = require("../src/sockets/utils/security");

test("room codes require exactly 12 hexadecimal characters", () => {
    assert.equal(security.validateRoomCode("a1b2c3d4e5f6"), true);
    assert.equal(security.validateRoomCode("123"), false);
    assert.equal(security.validateRoomCode("zzzzzzzzzzzz"), false);
});

test("password length is limited to 6-128 characters", () => {
    assert.equal(security.validatePassword("123456"), true);
    assert.equal(security.validatePassword("12345"), false);
    assert.equal(security.validatePassword("x".repeat(129)), false);
});

test("key commitments require a base64url SHA-256 digest", () => {
    assert.equal(security.validateKeyVerifier("A".repeat(43)), true);
    assert.equal(security.validateKeyVerifier("A".repeat(42)), false);
    assert.equal(security.validateKeyVerifier("!".repeat(43)), false);
});

test("token generation and comparison", () => {
    const token = security.generateToken();
    assert.equal(token.length, 64);
    assert.equal(security.compareTokens(token, token), true);
    assert.equal(security.compareTokens(token, "different"), false);
});

test("text sanitization trims and truncates content", () => {
    assert.equal(security.sanitizeText("  hello  "), "hello");
    assert.equal(security.sanitizeText("x".repeat(10), 4), "xxxx");
});
