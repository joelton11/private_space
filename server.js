
const express = require("express");
const http = require("http");
const path = require("path");
const dotenv = require("dotenv");
const { Server } = require("socket.io");
const fs = require("fs");
const roomRoutes = require("./src/sockets/routes/roomRoutes");
const fileRoutes = require("./src/sockets/routes/fileRoutes");
const configureChatSocket = require("./src/sockets/chatSocket");
const cleanupService = require("./src/sockets/services/cleanupService");

dotenv.config();

const app = express();
const server = http.createServer(app);
app.disable("x-powered-by");

const io = new Server(server, {
    maxHttpBufferSize: 5 * 1024 * 1024,
    pingInterval: 10000,
    pingTimeout: 20000,
    transports: ["websocket", "polling"],
    allowUpgrades: true,
    cors: {
        origin: false
    }
});

// =====================================
// CONFIGURAÇÕES
// =====================================

const PORT = process.env.PORT || 3000;

const UPLOAD_DIR = path.join(__dirname, "uploads");

const PUBLIC_DIR = path.join(__dirname, "public");

// Criar pasta de uploads caso não exista
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// =====================================
// MIDDLEWARES
// =====================================

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(express.static(PUBLIC_DIR));
app.use("/api/rooms", roomRoutes);
app.use("/api/files", fileRoutes);

// =====================================
// ARMAZENAMENTO TEMPORÁRIO
// =====================================

// =====================================
// DISPONIBILIZAR CONFIGURAÇÕES
// =====================================

app.get("/api/status", (req, res) => {
    res.json({
        application: "Anthropic",
        status: "online",
        database: false,
        maxParticipants: 2
    });
});

// =====================================
// ROTAS PRINCIPAIS
// =====================================

app.get("/", (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, "index.htm"));
});

app.get("/chat", (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, "chat.html"));
});

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Rota não encontrada."
    });
});

app.use((error, req, res, next) => {
    console.error("[HTTP] Erro não tratado:", error);
    res.status(error.status || 500).json({
        success: false,
        message: error.status ? error.message : "Erro interno do servidor."
    });
});

// =====================================
// SOCKET.IO
// =====================================

io.on("connection", (socket) => {

    console.log("Usuário conectado:", socket.id);

    socket.on("disconnect", () => {
        console.log("Usuário desconectado:", socket.id);
    });
});

configureChatSocket(io);

// =====================================
// ENCERRAMENTO DO SERVIDOR
// =====================================

function shutdown() {
    console.log("Encerrando Anthropic...");

    cleanupService.cleanAllFiles();

    server.close(() => {
        process.exit(0);
    });

    setTimeout(() => process.exit(1), 5000).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

// =====================================
// INICIAR SERVIDOR
// =====================================

server.listen(PORT, "0.0.0.0", () => {
    console.log("--------------------------------");
    console.log("       ANTHROPIC CHAT");
    console.log("--------------------------------");
    console.log(`Servidor: http://localhost:${PORT}`);
    console.log("Status: ONLINE");
    console.log("Banco de dados: NÃO UTILIZADO");
    console.log("Participantes por sala: 2");
    console.log("--------------------------------");
});
