const express = require("express");
const webPush = require("web-push");

const router = express.Router();
const subscriptions = new Map();
let notifyCooldownUntil = 0;

function exclusivePasswordMatches(password) {
    const configured = process.env.EXCLUSIVE_CHAT_PASSWORD;
    return typeof configured === "string" &&
        typeof password === "string" &&
        configured.length >= 6 &&
        password === configured;
}

const publicKey = process.env.VAPID_PUBLIC_KEY;
const privateKey = process.env.VAPID_PRIVATE_KEY;

if (publicKey && privateKey) {
    webPush.setVapidDetails(
        process.env.VAPID_SUBJECT || "mailto:admin@localhost",
        publicKey,
        privateKey
    );
}

router.get("/public-key", (req, res) => {
    if (!publicKey) {
        return res.status(503).json({
            success: false,
            message: "Notificações não estão configuradas no servidor."
        });
    }

    res.json({ success: true, publicKey });
});

router.post("/subscribe", (req, res) => {
    const { password, subscription } = req.body || {};

    if (!exclusivePasswordMatches(password)) {
        return res.status(403).json({
            success: false,
            message: "Senha exclusiva inválida."
        });
    }
    if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
        return res.status(400).json({
            success: false,
            message: "Assinatura de notificação inválida."
        });
    }

    subscriptions.set(subscription.endpoint, subscription);
    res.json({ success: true });
});

router.post("/unsubscribe", (req, res) => {
    const { password, endpoint } = req.body || {};
    if (!exclusivePasswordMatches(password)) {
        return res.status(403).json({ success: false, message: "Senha exclusiva inválida." });
    }
    subscriptions.delete(endpoint);
    res.json({ success: true });
});

router.post("/notify", async (req, res) => {
    const { password, roomCode, senderName } = req.body || {};

    if (!exclusivePasswordMatches(password)) {
        return res.status(403).json({
            success: false,
            message: "Senha exclusiva inválida."
        });
    }
    if (!publicKey || !privateKey) {
        return res.status(503).json({
            success: false,
            message: "Notificações não estão configuradas no servidor."
        });
    }

    const now = Date.now();
    if (now < notifyCooldownUntil) {
        return res.status(429).json({
            success: false,
            message: "Aguarde alguns segundos antes de avisar novamente."
        });
    }

    notifyCooldownUntil = now + 3000;
    const payload = JSON.stringify({
        title: "Alguém entrou no chat exclusivo",
        body: `${senderName || "Uma pessoa"} apertou o botão para chamar você.`,
        url: `/chat?room=${encodeURIComponent(roomCode || "")}&exclusive=1`
    });

    const results = await Promise.allSettled(
        [...subscriptions.values()].map(subscription =>
            webPush.sendNotification(subscription, payload)
        )
    );

    for (let index = 0; index < results.length; index += 1) {
        if (results[index].status === "rejected") {
            const subscription = [...subscriptions.values()][index];
            const statusCode = results[index].reason?.statusCode;
            if (statusCode === 404 || statusCode === 410) {
                subscriptions.delete(subscription.endpoint);
            }
        }
    }

    res.json({
        success: true,
        notified: results.filter(result => result.status === "fulfilled").length
    });
});

module.exports = router;
