const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { once } = require("node:events");
const roomRoutes = require("../src/sockets/routes/roomRoutes");

test("exclusive access route returns the same room without exposing its password", async () => {
    const previousPassword = process.env.EXCLUSIVE_CHAT_PASSWORD;
    process.env.EXCLUSIVE_CHAT_PASSWORD = "test-exclusive-password";

    const app = express();
    app.use("/api/rooms", roomRoutes);
    const server = app.listen(0, "127.0.0.1");

    try {
        await once(server, "listening");
        const address = server.address();
        const url = `http://127.0.0.1:${address.port}/api/rooms/exclusive/access`;
        const firstResponse = await fetch(url);
        const secondResponse = await fetch(url);
        const first = await firstResponse.json();
        const second = await secondResponse.json();

        assert.equal(firstResponse.status, 200);
        assert.equal(first.success, true);
        assert.match(first.room.code, /^[a-f0-9]{12}$/);
        assert.equal(second.room.code, first.room.code);
        assert.equal(JSON.stringify(first).includes(process.env.EXCLUSIVE_CHAT_PASSWORD), false);
    } finally {
        await new Promise(resolve => server.close(resolve));
        if (previousPassword === undefined) {
            delete process.env.EXCLUSIVE_CHAT_PASSWORD;
        } else {
            process.env.EXCLUSIVE_CHAT_PASSWORD = previousPassword;
        }
    }
});
