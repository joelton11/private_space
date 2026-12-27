"use strict";

document.addEventListener("DOMContentLoaded", () => {
    const socket = io({
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 500,
        reconnectionDelayMax: 5000,
        timeout: 20000
    });
    const roomCode = new URLSearchParams(window.location.search).get("room");
    const sessionEncryptionKey = `anthropic-room-key:${roomCode}`;
    const fragmentKey = new URLSearchParams(window.location.hash.slice(1)).get("key");
    if (fragmentKey) {
        sessionStorage.setItem(sessionEncryptionKey, fragmentKey);
    }
    if (window.location.hash) {
        window.history.replaceState(
            null,
            "",
            `${window.location.pathname}${window.location.search}`
        );
    }

    const encodedRoomKey = fragmentKey || sessionStorage.getItem(sessionEncryptionKey);
    let roomKey = null;
    let roomKeyVerifier = null;
    let roomEnded = false;
    const roomKeyReady = encodedRoomKey
        ? E2EE.importRoomKey(encodedRoomKey)
            .then(async key => {
                const verifier = await E2EE.createKeyVerifier(encodedRoomKey);
                roomKey = key;
                roomKeyVerifier = verifier;
            })
            .catch(() => {})
        : Promise.resolve();

    const chatHeader = document.querySelector(".chat-header");
    const screenShield = document.getElementById("screenShield");
    const loginPanel = document.getElementById("loginPanel");
    const conversationPanel = document.getElementById("conversationPanel");
    const endedPanel = document.getElementById("endedPanel");
    const joinRoomForm = document.getElementById("joinRoomForm");
    const roomPassword = document.getElementById("roomPassword");
    const loginError = document.getElementById("loginError");
    const messageForm = document.getElementById("messageForm");
    const messageInput = document.getElementById("messageInput");
    const typingIndicator = document.getElementById("typingIndicator");
    const stickerControl = document.querySelector(".sticker-control");
    const stickerButton = document.getElementById("stickerButton");
    const stickerPicker = document.getElementById("stickerPicker");
    const messages = document.getElementById("messages");
    const chatNotice = document.getElementById("chatNotice");
    const participantsCount = document.getElementById("participantsCount");
    const exclusiveModeControls = document.getElementById("exclusiveModeControls");
    const exclusiveModeStatus = document.getElementById("exclusiveModeStatus");
    const enablePushButton = document.getElementById("enablePushButton");
    const notifyOwnerButton = document.getElementById("notifyOwnerButton");
    const openGamesButton = document.getElementById("openGamesButton");
    const gamePickerPanel = document.getElementById("gamePickerPanel");
    const gamePickerStatus = document.getElementById("gamePickerStatus");
    const chooseCheckersButton = document.getElementById("chooseCheckersButton");
    const chooseConnectFourButton = document.getElementById("chooseConnectFourButton");
    const chatPage = document.querySelector(".chat-page");
    const chatContent = document.getElementById("chatContent");
    const checkersPanel = document.getElementById("checkersPanel");
    const checkersStatus = document.getElementById("checkersStatus");
    const checkersBoard = document.getElementById("checkersBoard");
    const checkersSoundButton = document.getElementById("checkersSoundButton");
    const checkersExitButton = document.getElementById("checkersExitButton");
    const checkersEndOverlay = document.getElementById("checkersEndOverlay");
    const checkersEndIcon = document.getElementById("checkersEndIcon");
    const checkersEndTitle = document.getElementById("checkersEndTitle");
    const checkersEndMessage = document.getElementById("checkersEndMessage");
    const checkersBackToChat = document.getElementById("checkersBackToChat");
    const checkersLeaveConversation = document.getElementById("checkersLeaveConversation");
    const checkersScoreboard = document.getElementById("checkersScoreboard");
    const whitePlayerCard = document.getElementById("whitePlayerCard");
    const blackPlayerCard = document.getElementById("blackPlayerCard");
    const whitePieceCount = document.getElementById("whitePieceCount");
    const blackPieceCount = document.getElementById("blackPieceCount");
    const connectFourPanel = document.getElementById("connectFourPanel");
    const connectFourStatus = document.getElementById("connectFourStatus");
    const connectFourBoard = document.getElementById("connectFourBoard");
    const connectFourExitButton = document.getElementById("connectFourExitButton");
    const encryptionStatus = document.getElementById("encryptionStatus");
    const copyInviteButton = document.getElementById("copyInviteButton");
    const leaveButton = document.getElementById("leaveButton");
    const imageInput = document.getElementById("imageInput");
    const cameraInput = document.getElementById("cameraInput");
    const imagePreview = document.getElementById("imagePreview");
    const previewImage = document.getElementById("previewImage");
    const removeImage = document.getElementById("removeImage");
    const replyPreview = document.getElementById("replyPreview");
    const replyPreviewAuthor = document.getElementById("replyPreviewAuthor");
    const replyPreviewContent = document.getElementById("replyPreviewContent");
    const cancelReply = document.getElementById("cancelReply");
    const voiceButton = document.getElementById("voiceButton");
    const voicePreview = document.getElementById("voicePreview");
    const voicePreviewAudio = document.getElementById("voicePreviewAudio");
    const sendVoiceButton = document.getElementById("sendVoiceButton");
    const cancelVoiceButton = document.getElementById("cancelVoiceButton");
    const attachmentButton = document.getElementById("attachmentButton");
    const attachmentControl = document.querySelector(".attachment-control");
    const attachmentMenu = document.getElementById("attachmentMenu");
    const vaultModal = document.getElementById("vaultModal");
    const closeVaultModal = document.getElementById("closeVaultModal");
    const vaultLockedView = document.getElementById("vaultLockedView");
    const vaultUnlockedView = document.getElementById("vaultUnlockedView");
    const vaultPinForm = document.getElementById("vaultPinForm");
    const vaultPin = document.getElementById("vaultPin");
    const vaultError = document.getElementById("vaultError");
    const createVaultButton = document.getElementById("createVaultButton");
    const lockVaultButton = document.getElementById("lockVaultButton");
    const vaultFiles = document.getElementById("vaultFiles");
    const vaultFileInput = document.getElementById("vaultFileInput");
    const vaultFileCountLabel = document.getElementById("vaultFileCount");
    const vaultUploadStatus = document.getElementById("vaultUploadStatus");
    const vaultUploadError = document.getElementById("vaultUploadError");
    const vaultUploadButton = document.getElementById("vaultUploadButton");
    const vaultUploadLabel = document.getElementById("vaultUploadLabel");

    let token = null;
    let socketId = null;
    let guestScreenProtectionEnabled = false;
    let replyingTo = null;
    let vaultUnlocked = false;
    let activeVaultId = null;
    let vaultCount = 0;
    let canCreateVault = false;
    let isExclusive = false;
    let isExclusiveOwner = false;
    let exclusiveState = null;
    let gameMenuOpen = false;
    let selectedCheckersSquare = null;
    let checkersMovePending = false;
    let connectFourMovePending = false;
    let vaultRenderGeneration = 0;
    let mediaRecorder = null;
    let voiceChunks = [];
    let voiceSeconds = 0;
    let voiceTimer = null;
    let voiceBlob = null;
    let voicePreviewUrl = null;
    let voicePointerId = null;
    let voicePointerStartY = 0;
    let voicePointerStartedLocked = false;
    let voiceRecordingLocked = false;
    let voiceStartPending = false;
    let stopVoiceWhenStarted = false;
    let typingStopTimer = null;
    let isTyping = false;
    let checkersSoundEnabled = true;
    let checkersAudioContext = null;
    let previousCheckersSignature = null;
    let messageRenderQueue = Promise.resolve();
    const messageMediaUrls = new Set();
    const vaultMediaUrls = new Set();
    const vaultFileNames = new Set();
    const pendingVaultMediaLoads = new Map();
    const vaultMediaObserver = typeof IntersectionObserver === "function"
        ? new IntersectionObserver(entries => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                const loadMedia = pendingVaultMediaLoads.get(entry.target);
                if (!loadMedia) continue;
                pendingVaultMediaLoads.delete(entry.target);
                vaultMediaObserver.unobserve(entry.target);
                loadMedia();
            }
        }, { root: vaultFiles, rootMargin: "120px" })
        : null;
    const pendingReadMessages = new Map();
    const sentReadReceipts = new Set();
    const messageReadTimestamps = new Map();
    const readObserver = typeof IntersectionObserver === "function"
        ? new IntersectionObserver(entries => {
            for (const entry of entries) {
                const item = entry.target;
                if (
                    entry.isIntersecting &&
                    entry.intersectionRatio >= 0.25 &&
                    document.visibilityState === "visible" &&
                    document.hasFocus()
                ) {
                    markMessageAsRead(item.dataset.messageId);
                }
            }
        }, { root: messages, threshold: 0.25 })
        : null;
    const sessionPasswordKey = `anthropic-room-password:${roomCode}`;
    const sessionTokenKey = `anthropic-room-token:${roomCode}`;
    const maxVaultFileSizeBytes = 250 * 1024 * 1024;
    const vaultAllowedFileTypes = new Set([
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif",
        "video/mp4",
        "video/webm"
    ]);

    if (!encodedRoomKey) {
        encryptionStatus.textContent = "Convite sem chave E2EE";
    } else {
        roomKeyReady.then(() => {
            encryptionStatus.textContent = roomKey
                ? "Chave E2EE carregada"
                : "Chave E2EE inválida";
        });
    }

    const micIcon = `
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="9" y="3" width="6" height="11" rx="3"></rect>
            <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6"></path>
        </svg>`;
    const sendIcon = `
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 12h15M13 6l6 6-6 6"></path>
        </svg>`;
    const voiceLockIcon = `
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="10" width="14" height="11" rx="2"></rect>
            <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"></path>
        </svg>`;

    messageInput.addEventListener("input", () => {
        const hasText = messageInput.value.trim().length > 0;
        voiceButton.classList.toggle("send-mode", hasText);
        voiceButton.innerHTML = hasText ? sendIcon : micIcon;
        voiceButton.title = hasText
            ? "Enviar mensagem"
            : "Mantenha pressionado para gravar; deslize para cima para bloquear";
        voiceButton.setAttribute(
            "aria-label",
            hasText
                ? "Enviar mensagem"
                : "Mantenha pressionado para gravar áudio; deslize para cima para bloquear"
        );

        if (hasText) {
            if (!isTyping) {
                isTyping = true;
                socket.emit("typing", { isTyping: true });
            }
            clearTimeout(typingStopTimer);
            typingStopTimer = setTimeout(stopTyping, 1400);
        } else {
            stopTyping();
        }
    });

    function stopTyping() {
        clearTimeout(typingStopTimer);
        typingStopTimer = null;
        if (!isTyping) return;
        isTyping = false;
        socket.emit("typing", { isTyping: false });
    }

    messageInput.addEventListener("blur", stopTyping);

    async function rejoinRoom() {
        const password = sessionStorage.getItem(sessionPasswordKey);
        const sessionToken = sessionStorage.getItem(sessionTokenKey);
        if (!roomCode || !password) return;
        await roomKeyReady;
        if (!roomKey || !roomKeyVerifier) {
            showChatError(
                "Este convite não contém uma chave válida. Solicite o link completo novamente."
            );
            return;
        }

        socket.emit("join-room", {
            roomCode,
            password,
            sessionToken,
            keyVerifier: roomKeyVerifier
        }, (response) => {
            if (!response.success) {
                showChatError(response.message || "Não foi possível reconectar.");
            } else {
                clearChatError();
            }
        });
    }

    function urlBase64ToUint8Array(base64String) {
        const padding = "=".repeat((4 - base64String.length % 4) % 4);
        const base64 = (base64String + padding)
            .replace(/-/g, "+")
            .replace(/_/g, "/");
        const rawData = window.atob(base64);
        return Uint8Array.from([...rawData].map(character => character.charCodeAt(0)));
    }

    async function enablePushNotifications() {
        if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
            showChatError("Este navegador não suporta notificações.");
            return;
        }

        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
            showChatError("Permissão de notificação não concedida.");
            return;
        }

        const publicKeyResponse = await fetch("/api/push/public-key");
        const publicKeyData = await publicKeyResponse.json();
        if (!publicKeyResponse.ok) {
            throw new Error(publicKeyData.message || "Não foi possível configurar notificações.");
        }

        const registration = await navigator.serviceWorker.ready;
        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
            subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(publicKeyData.publicKey)
            });
        }

        const password = sessionStorage.getItem(sessionPasswordKey);
        const response = await fetch("/api/push/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password, subscription: subscription.toJSON() })
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.message || "Não foi possível ativar notificações.");
        }

        enablePushButton.textContent = "Notificações ativadas";
        enablePushButton.disabled = true;
        clearChatError();
    }

    async function notifyOwner() {
        const password = sessionStorage.getItem(sessionPasswordKey);
        notifyOwnerButton.disabled = true;
        notifyOwnerButton.textContent = "Chamando...";

        try {
            const response = await fetch("/api/push/notify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    password,
                    roomCode,
                    senderName: "Uma pessoa"
                })
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Não foi possível chamar.");
            }
            notifyOwnerButton.textContent = data.notified > 0
                ? "Aviso enviado"
                : "Nenhum aparelho ativado";
        } catch (error) {
            showChatError(error.message);
            notifyOwnerButton.textContent = "Tentar novamente";
        } finally {
            window.setTimeout(() => {
                notifyOwnerButton.disabled = false;
                notifyOwnerButton.textContent = "Me chamar";
            }, 4000);
        }
    }

    enablePushButton.addEventListener("click", () => {
        enablePushNotifications().catch(error => {
            showChatError(error.message || "Não foi possível ativar notificações.");
        });
    });
    notifyOwnerButton.addEventListener("click", notifyOwner);

    socket.on("connect", () => {
        if (socketId || sessionStorage.getItem(sessionPasswordKey)) {
            rejoinRoom();
        }
    });

    socket.on("disconnect", (reason) => {
        if (reason !== "io client disconnect") {
            showChatError("Conexão perdida. Tentando reconectar...");
        }
    });

    socket.on("connect_error", (error) => {
        showChatError(error.message
            ? `Erro de conexão: ${error.message}`
            : "Não foi possível conectar ao servidor.");
    });

    function updateScreenShield() {
        const shouldShield =
            guestScreenProtectionEnabled &&
            !conversationPanel.classList.contains("hidden") &&
            (document.hidden || !document.hasFocus());

        screenShield.classList.toggle("hidden", !shouldShield);
        screenShield.setAttribute("aria-hidden", String(!shouldShield));
    }

    window.addEventListener("blur", updateScreenShield);
    window.addEventListener("focus", updateScreenShield);
    document.addEventListener("visibilitychange", updateScreenShield);

    function showEnded() {
        roomEnded = true;
        guestScreenProtectionEnabled = false;
        roomKey = null;
        roomKeyVerifier = null;
        sessionStorage.removeItem(sessionPasswordKey);
        sessionStorage.removeItem(sessionTokenKey);
        sessionStorage.removeItem(sessionEncryptionKey);
        copyInviteButton.classList.add("hidden");
        revokeMediaUrls(messageMediaUrls);
        revokeMediaUrls(vaultMediaUrls);
        messages.innerHTML = "";
        vaultFiles.innerHTML = "";
        updateScreenShield();
        loginPanel.classList.add("hidden");
        conversationPanel.classList.add("hidden");
        endedPanel.classList.remove("hidden");
    }

    function showChatError(message) {
        chatNotice.textContent = message;
        chatNotice.classList.remove("hidden");
    }

    function clearChatError() {
        chatNotice.textContent = "";
        chatNotice.classList.add("hidden");
    }

    function clearVoicePreview() {
        if (voicePreviewUrl) {
            URL.revokeObjectURL(voicePreviewUrl);
            voicePreviewUrl = null;
        }
        voiceBlob = null;
        voicePreviewAudio.pause();
        voicePreviewAudio.removeAttribute("src");
        voicePreviewAudio.load();
        voicePreview.classList.add("hidden");
        voiceButton.disabled = false;
        sendVoiceButton.disabled = false;
        cancelVoiceButton.disabled = false;
    }

    function showVoicePreview(blob) {
        clearVoicePreview();
        voiceBlob = blob;
        voicePreviewUrl = URL.createObjectURL(blob);
        voicePreviewAudio.src = voicePreviewUrl;
        voicePreview.classList.remove("hidden");
        voiceButton.disabled = true;
    }

    function updateVaultCreateButton() {
        createVaultButton.classList.toggle(
            "hidden",
            !canCreateVault || vaultCount >= 2
        );
    }

    function setReplyingTo(message) {
        replyingTo = message;
        replyPreviewAuthor.textContent =
            message.sender === socketId ? "Respondendo a você" : "Respondendo";

        if (message.type === "files") {
            replyPreviewContent.textContent = "📷 Foto";
        } else if (message.type === "sticker") {
            replyPreviewContent.textContent = "Figurinha";
        } else {
            replyPreviewContent.textContent =
                (message.content || "Mensagem").slice(0, 120);
        }

        replyPreview.classList.remove("hidden");
        messageInput.focus();
    }

    function clearReply() {
        replyingTo = null;
        replyPreview.classList.add("hidden");
        replyPreviewContent.textContent = "";
    }

    function openVaultModal() {
        vaultModal.classList.remove("hidden");
        vaultError.textContent = "";
        vaultPin.value = "";
        vaultPin.focus();
    }

    function closeAttachmentMenu() {
        attachmentMenu.classList.add("hidden");
        attachmentButton.setAttribute("aria-expanded", "false");
    }

    function closeVault() {
        vaultModal.classList.add("hidden");
    }

    function showVaultUnlocked(vaultId, files, created = false) {
        vaultUnlocked = true;
        activeVaultId = vaultId;
        vaultLockedView.classList.add("hidden");
        vaultUnlockedView.classList.remove("hidden");
        document.getElementById("vaultActiveDescription").textContent = created
            ? "Cofre criado. Compartilhe o PIN de 4 dígitos para dar acesso a esta pasta."
            : "Cofre aberto. Quem tiver este PIN pode acessar esta pasta.";
        renderVaultFiles(files || []);
    }

    function updateVaultFileCount(count) {
        vaultFileCountLabel.textContent =
            `${count} ${count === 1 ? "item" : "itens"}`;
    }

    function showVaultLocked() {
        vaultUnlocked = false;
        activeVaultId = null;
        vaultRenderGeneration += 1;
        vaultMediaObserver?.disconnect();
        pendingVaultMediaLoads.clear();
        revokeMediaUrls(vaultMediaUrls);
        vaultFileNames.clear();
        updateVaultFileCount(0);
        vaultUploadStatus.textContent = "";
        vaultUploadStatus.classList.add("hidden");
        vaultUploadError.textContent = "";
        vaultUploadError.classList.add("hidden");
        vaultUploadButton.classList.remove("is-uploading");
        vaultUploadLabel.textContent = "Adicionar fotos e vídeos";
        vaultFileInput.disabled = false;
        lockVaultButton.disabled = false;
        vaultLockedView.classList.remove("hidden");
        vaultUnlockedView.classList.add("hidden");
        vaultFiles.innerHTML = "";
    }

    function revokeMediaUrls(urls) {
        for (const url of urls) {
            URL.revokeObjectURL(url);
        }
        urls.clear();
    }

    function getMediaKind(mimeType) {
        if (mimeType.startsWith("audio/")) return "audio";
        if (mimeType.startsWith("video/")) return "video";
        if (mimeType.startsWith("image/")) return "image";
        throw new Error("Formato de arquivo não permitido.");
    }

    async function uploadEncryptedFiles(files, endpoint) {
        const formData = new FormData();
        const metadata = [];
        const allowedTypes = new Set([
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif",
            "video/mp4",
            "video/webm",
            "audio/webm",
            "audio/ogg",
            "audio/mp4"
        ]);

        for (const file of files) {
            const mimeType = (file.type || "").split(";")[0].trim().toLowerCase();
            if (!allowedTypes.has(mimeType)) {
                throw new Error("Formato de arquivo não permitido.");
            }
            const encrypted = await E2EE.encryptBytes(
                roomKey,
                await file.arrayBuffer()
            );
            formData.append(
                "images",
                new Blob([encrypted.ciphertext], {
                    type: "application/octet-stream"
                }),
                "encrypted.bin"
            );
            metadata.push({
                iv: encrypted.iv,
                mimeType,
                kind: getMediaKind(mimeType),
                name: file.name
            });
        }

        const response = await fetch(endpoint, {
            method: "POST",
            headers: { "X-Chat-Token": token },
            body: formData
        });
        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.message || "Erro ao enviar arquivos criptografados.");
        }
        if (!Array.isArray(data.files) || data.files.length !== metadata.length) {
            throw new Error("A resposta do servidor para os arquivos é inválida.");
        }

        return data.files.map((storedFile, index) => ({
            ...storedFile,
            ...metadata[index]
        }));
    }

    async function attachEncryptedMedia(file, element, urlSet, isCurrent = () => true) {
        const response = await fetch(file.url, {
            headers: { "X-Chat-Token": token },
            cache: "no-store"
        });
        if (!response.ok) {
            throw new Error("Não foi possível baixar o arquivo criptografado.");
        }

        const ciphertext = await response.arrayBuffer();
        const plaintext = await E2EE.decryptBytes(roomKey, file.iv, ciphertext);
        if (!isCurrent()) return null;
        const mediaUrl = URL.createObjectURL(new Blob([plaintext], {
            type: file.mimeType
        }));
        urlSet.add(mediaUrl);
        element.dataset.objectUrl = mediaUrl;
        element.src = mediaUrl;
        return mediaUrl;
    }

    async function appendVaultFile(file, generation = vaultRenderGeneration) {
        const metadata = await E2EE.decryptJson(roomKey, file.envelope);
        if (!vaultUnlocked || generation !== vaultRenderGeneration) return;
        if (
            !metadata ||
            typeof metadata.iv !== "string" ||
            typeof metadata.mimeType !== "string" ||
            getMediaKind(metadata.mimeType) !== metadata.kind
        ) {
            throw new Error("Os metadados do arquivo do cofre são inválidos.");
        }

        const media = {
            ...metadata,
            url: file.url
        };
        const card = document.createElement("figure");
        card.className = "vault-file-card is-loading";
        card.setAttribute("role", "listitem");

        let element;
        if (media.kind === "audio") {
            element = document.createElement("audio");
            element.controls = true;
            element.className = "voice-message";
        } else if (media.kind === "video") {
            element = document.createElement("video");
            element.controls = true;
            element.preload = "metadata";
            element.playsInline = true;
            element.className = "vault-media";
            card.classList.add("is-video");
        } else if (media.kind === "image") {
            element = document.createElement("img");
            element.alt = media.name || "Foto secreta";
            element.loading = "lazy";
            element.className = "vault-media";
        } else {
            throw new Error("Tipo de arquivo do cofre inválido.");
        }

        const caption = document.createElement("figcaption");
        caption.className = "vault-file-caption";
        caption.textContent = media.name || "Arquivo secreto";
        card.append(element, caption);
        vaultFiles.appendChild(card);

        const loadMedia = () => {
            attachEncryptedMedia(
                media,
                element,
                vaultMediaUrls,
                () => vaultUnlocked && generation === vaultRenderGeneration
            ).then(() => {
                card.classList.remove("is-loading");
            }).catch(error => {
                card.classList.remove("is-loading");
                card.classList.add("has-error");
                showChatError(error.message || "Não foi possível abrir arquivo do cofre.");
            });
        };
        if (vaultMediaObserver) {
            pendingVaultMediaLoads.set(card, loadMedia);
            vaultMediaObserver.observe(card);
        } else {
            loadMedia();
        }
    }

    function appendVaultFiles(files, generation = vaultRenderGeneration) {
        for (const file of files) {
            if (vaultFileNames.has(file.filename)) continue;
            vaultFileNames.add(file.filename);
            vaultFiles.querySelector(".vault-empty")?.remove();
            appendVaultFile(file, generation).catch(error => {
                showChatError(error.message || "Não foi possível abrir arquivo do cofre.");
            });
        }
        updateVaultFileCount(vaultFileNames.size);
    }

    async function renderVaultFiles(files) {
        const generation = ++vaultRenderGeneration;
        vaultMediaObserver?.disconnect();
        pendingVaultMediaLoads.clear();
        revokeMediaUrls(vaultMediaUrls);
        vaultFileNames.clear();
        vaultFiles.innerHTML = "";

        if (!files.length) {
            updateVaultFileCount(0);
            const empty = document.createElement("div");
            empty.className = "vault-empty";
            const icon = document.createElement("span");
            icon.className = "vault-empty-icon";
            icon.setAttribute("aria-hidden", "true");
            icon.textContent = "✦";
            const title = document.createElement("strong");
            title.textContent = "Seu cofre está vazio";
            const description = document.createElement("span");
            description.textContent =
                "Adicione fotos ou vídeos para guardar aqui com criptografia.";
            empty.append(icon, title, description);
            vaultFiles.appendChild(empty);
            return;
        }

        appendVaultFiles(files, generation);
    }

    function updateMessageReceipt(messageId, readAt) {
        const item = messages.querySelector(
            `[data-message-id="${CSS.escape(messageId)}"]`
        );
        const receipt = item?.querySelector(".message-receipt");
        if (!receipt) return;

        receipt.textContent = readAt ? "✓✓ Visualizada" : "✓ Enviada";
        receipt.setAttribute(
            "aria-label",
            readAt ? "Mensagem visualizada" : "Mensagem ainda não visualizada"
        );
        receipt.classList.toggle("is-read", Boolean(readAt));
    }

    function markMessageAsRead(messageId) {
        const item = pendingReadMessages.get(messageId);
        if (
            !item ||
            sentReadReceipts.has(messageId) ||
            document.visibilityState !== "visible" ||
            !document.hasFocus()
        ) {
            return;
        }

        sentReadReceipts.add(messageId);
        pendingReadMessages.delete(messageId);
        readObserver?.unobserve(item);
        socket.emit("read-message", { messageId }, response => {
            if (!response?.success) {
                sentReadReceipts.delete(messageId);
                showChatError(response?.message || "Não foi possível atualizar a leitura.");
            }
        });
    }

    function isMessageVisible(item) {
        const containerBounds = messages.getBoundingClientRect();
        const itemBounds = item.getBoundingClientRect();
        const visibleHeight = Math.max(
            0,
            Math.min(itemBounds.bottom, containerBounds.bottom) -
            Math.max(itemBounds.top, containerBounds.top)
        );
        return itemBounds.height > 0 && visibleHeight / itemBounds.height >= 0.25;
    }

    function observeMessageForRead(message, item) {
        if (message.sender === socketId || message.readAt) return;

        pendingReadMessages.set(message.id, item);
        if (readObserver) {
            readObserver.observe(item);
        } else if (isMessageVisible(item)) {
            markMessageAsRead(message.id);
        }
    }

    function checkPendingReadMessages() {
        if (
            document.visibilityState !== "visible" ||
            !document.hasFocus()
        ) {
            return;
        }

        for (const [messageId, item] of pendingReadMessages) {
            if (readObserver) {
                readObserver.unobserve(item);
                readObserver.observe(item);
            } else if (isMessageVisible(item)) {
                markMessageAsRead(messageId);
            }
        }
    }

    document.addEventListener("visibilitychange", checkPendingReadMessages);
    window.addEventListener("focus", checkPendingReadMessages);
    messages.addEventListener("scroll", () => {
        if (!readObserver) checkPendingReadMessages();
    }, { passive: true });

    function renderMessage(message) {
        const item = document.createElement("div");
        item.dataset.messageId = message.id;
        item.className = "message";
        if (message.sender === socketId) {
            item.classList.add("own");
        }

        if (message.replyTo) {
            const quote = document.createElement("button");
            quote.type = "button";
            quote.className = "reply-quote";
            quote.dataset.replyId = message.replyTo.id;

            const author = document.createElement("strong");
            author.textContent =
                message.replyTo.sender === socketId ? "Você" : "Participante";

            const preview = document.createElement("span");
            if (message.replyTo.type === "files") {
                preview.textContent =
                    message.replyTo.fileCount === 1
                        ? "📷 Foto"
                        : `📷 ${message.replyTo.fileCount} fotos`;
            } else if (message.replyTo.type === "sticker") {
                preview.textContent = "Figurinha";
            } else {
                preview.textContent = message.replyTo.content || "Mensagem";
            }

            quote.appendChild(author);
            quote.appendChild(preview);
            quote.addEventListener("click", () => {
                const original = messages.querySelector(
                    `[data-message-id="${CSS.escape(message.replyTo.id)}"]`
                );
                if (original) {
                    original.scrollIntoView({ behavior: "smooth", block: "center" });
                    original.classList.add("message-highlight");
                    setTimeout(() => {
                        original.classList.remove("message-highlight");
                    }, 1400);
                }
            });
            item.appendChild(quote);
        }

        const replyButton = document.createElement("button");
        replyButton.type = "button";
        replyButton.className = "reply-button";
        replyButton.textContent = "Responder";
        replyButton.addEventListener("click", () => {
            setReplyingTo(message);
        });
        item.appendChild(replyButton);

        if (message.sender === socketId) {
            const actions = document.createElement("div");
            actions.className = "message-actions";

            const menuButton = document.createElement("button");
            menuButton.type = "button";
            menuButton.className = "message-actions-trigger";
            menuButton.textContent = "⌄";
            menuButton.setAttribute("aria-label", "Mais opções");
            menuButton.setAttribute("aria-haspopup", "true");
            menuButton.setAttribute("aria-expanded", "false");

            const menu = document.createElement("div");
            menu.className = "message-actions-menu";
            menu.setAttribute("role", "menu");
            menu.hidden = true;

            const closeOtherMenus = () => {
                document.querySelectorAll(".message-actions-menu").forEach(openMenu => {
                    if (openMenu === menu) return;
                    openMenu.hidden = true;
                    openMenu.previousElementSibling.setAttribute("aria-expanded", "false");
                });
            };

            const openMenu = () => {
                closeOtherMenus();
                menu.hidden = false;
                menuButton.setAttribute("aria-expanded", "true");
            };

            menuButton.addEventListener("click", () => {
                const isOpening = menu.hidden;
                if (isOpening) {
                    openMenu();
                } else {
                    menu.hidden = true;
                    menuButton.setAttribute("aria-expanded", "false");
                }
            });

            actions.addEventListener("keydown", (event) => {
                if (event.key === "Escape" && !menu.hidden) {
                    menu.hidden = true;
                    menuButton.setAttribute("aria-expanded", "false");
                    menuButton.focus();
                }
            });

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "message-actions-item delete-button";
            deleteButton.textContent = "Apagar para todos";
            deleteButton.setAttribute("role", "menuitem");
            deleteButton.addEventListener("click", () => {
                menu.hidden = true;
                menuButton.setAttribute("aria-expanded", "false");
                if (!window.confirm("Apagar esta mensagem para todos?")) return;

                socket.emit("delete-message", {
                    messageId: message.id
                }, (response) => {
                    if (!response.success) {
                        showChatError(response.message || "Não foi possível apagar.");
                    }
                });
            });
            menu.appendChild(deleteButton);
            actions.append(menuButton, menu);
            item.prepend(actions);

            let pressTimer = null;
            let suppressClick = false;
            let suppressClickTimer = null;

            item.addEventListener("pointerdown", (event) => {
                if (
                    event.button !== 0 ||
                    event.target.closest(".message-actions, button, audio, video")
                ) {
                    return;
                }

                closeOtherMenus();
                pressTimer = setTimeout(() => {
                    suppressClick = true;
                    openMenu();
                    suppressClickTimer = setTimeout(() => {
                        suppressClick = false;
                    }, 1000);
                }, 550);
            });

            const cancelLongPress = () => {
                clearTimeout(pressTimer);
                pressTimer = null;
            };

            item.addEventListener("pointerup", cancelLongPress);
            item.addEventListener("pointercancel", cancelLongPress);
            item.addEventListener("pointerleave", cancelLongPress);
            item.addEventListener("click", (event) => {
                if (!suppressClick || event.target.closest(".message-actions")) return;
                event.preventDefault();
                event.stopPropagation();
                suppressClick = false;
                clearTimeout(suppressClickTimer);
            }, true);
        }

        if (message.type === "files" && Array.isArray(message.files)) {
            for (const file of message.files) {
                const link = document.createElement("a");
                link.href = "#";
                link.target = "_blank";
                link.addEventListener("click", event => {
                    if (link.href.endsWith("#")) event.preventDefault();
                });
                let media;

                if (file.kind === "audio") {
                    media = document.createElement("audio");
                    media.controls = true;
                    media.className = "voice-message";
                    link.className = "voice-link";
                } else if (file.kind === "video") {
                    media = document.createElement("video");
                    media.controls = true;
                    media.className = "video-message";
                } else {
                    media = document.createElement("img");
                    media.alt = "Imagem compartilhada";
                    media.style.maxWidth = "170px";
                    media.style.maxHeight = "170px";
                    media.style.borderRadius = "8px";
                }
                link.appendChild(media);
                item.appendChild(link);
                attachEncryptedMedia(file, media, messageMediaUrls, () => !roomEnded)
                    .then(url => {
                        if (!url) return;
                        link.href = url;
                    })
                    .catch(error => {
                        if (!roomEnded) {
                            showChatError(error.message || "Não foi possível abrir o arquivo.");
                        }
                    });
            }
        } else if (message.type === "sticker") {
            const sticker = document.createElement("div");
            sticker.className = "sticker-message";
            sticker.textContent = message.sticker;
            sticker.setAttribute("aria-label", "Figurinha");
            item.appendChild(sticker);

        } else {
            const content = document.createElement("div");
            content.className = "message-content";
            content.textContent = message.content || "";
            item.appendChild(content);
        }

        if (message.timestamp) {
            const time = document.createElement("span");
            time.className = "message-time";
            time.appendChild(document.createTextNode(
                new Date(message.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit"
                })
            ));

            if (message.sender === socketId) {
                const readAt = message.readAt ||
                    messageReadTimestamps.get(message.id) ||
                    null;
                const receipt = document.createElement("span");
                receipt.className = "message-receipt";
                receipt.textContent = readAt ? "✓✓ Visualizada" : "✓ Enviada";
                receipt.setAttribute(
                    "aria-label",
                    readAt ? "Mensagem visualizada" : "Mensagem ainda não visualizada"
                );
                receipt.classList.toggle("is-read", Boolean(readAt));
                time.appendChild(receipt);
                item.appendChild(time);
            } else {
                item.appendChild(time);
            }
        }

        const emptyMessage = messages.querySelector(".empty-message");
        if (emptyMessage) {
            emptyMessage.remove();
        }
        messages.appendChild(item);
        observeMessageForRead(message, item);
        messages.scrollTop = messages.scrollHeight;
    }

    async function renderEncryptedMessage(record) {
        try {
            if (!roomKey) {
                throw new Error("A chave desta conversa não está disponível.");
            }
            const payload = await E2EE.decryptJson(roomKey, record.envelope);
            if (roomEnded) return;
            if (!payload || !["text", "sticker", "files"].includes(payload.type)) {
                throw new Error("Formato de mensagem criptografada inválido.");
            }

            if (payload.type === "text") {
                if (typeof payload.content !== "string" || payload.content.length > 5000) {
                    throw new Error("Texto criptografado inválido.");
                }
            } else if (payload.type === "sticker") {
                if (typeof payload.sticker !== "string" || payload.sticker.length > 16) {
                    throw new Error("Figurinha criptografada inválida.");
                }
            } else {
                const refs = Array.isArray(record.files) ? record.files : [];
                if (
                    !Array.isArray(payload.files) ||
                    payload.files.length === 0 ||
                    payload.files.length !== refs.length ||
                    payload.files.some((file, index) =>
                        !file ||
                        file.filename !== refs[index]?.filename ||
                        file.url !== refs[index]?.url ||
                        typeof file.iv !== "string" ||
                        typeof file.mimeType !== "string" ||
                        !["image", "audio", "video"].includes(file.kind) ||
                        getMediaKind(file.mimeType) !== file.kind
                    )
                ) {
                    throw new Error("Anexos criptografados inválidos.");
                }
            }

            renderMessage({
                ...payload,
                id: record.id,
                sender: record.sender,
                timestamp: record.timestamp,
                readAt: record.readAt
            });
            encryptionStatus.textContent = "Criptografia ponta a ponta ativa";
        } catch (error) {
            showChatError(
                error.message || "Não foi possível descriptografar uma mensagem."
            );
        }
    }

    function queueEncryptedMessage(record) {
        messageRenderQueue = messageRenderQueue
            .then(() => renderEncryptedMessage(record))
            .catch(error => {
                showChatError(error.message || "Não foi possível abrir a mensagem.");
            });
    }

    function getCheckersAudioContext() {
        if (!checkersSoundEnabled) return null;
        if (!checkersAudioContext) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return null;
            checkersAudioContext = new AudioContext();
        }
        if (checkersAudioContext.state === "suspended") {
            checkersAudioContext.resume();
        }
        return checkersAudioContext;
    }

    function playCheckersTone(notes, duration = 0.07) {
        const context = getCheckersAudioContext();
        if (!context) return;

        const start = context.currentTime;
        notes.forEach((frequency, index) => {
            const oscillator = context.createOscillator();
            const gain = context.createGain();
            const noteStart = start + index * duration * 0.72;

            oscillator.type = "sine";
            oscillator.frequency.setValueAtTime(frequency, noteStart);
            gain.gain.setValueAtTime(0.0001, noteStart);
            gain.gain.exponentialRampToValueAtTime(0.09, noteStart + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, noteStart + duration);
            oscillator.connect(gain);
            gain.connect(context.destination);
            oscillator.start(noteStart);
            oscillator.stop(noteStart + duration);
        });
    }

    function playCheckersSound(eventName) {
        if (!checkersSoundEnabled) return;
        if (eventName === "select") playCheckersTone([520], 0.05);
        if (eventName === "move") playCheckersTone([260, 390], 0.08);
        if (eventName === "capture") playCheckersTone([220, 330, 520], 0.09);
        if (eventName === "turn") playCheckersTone([440, 660], 0.08);
        if (eventName === "win") playCheckersTone([392, 494, 587, 784], 0.14);
        if (eventName === "lose") playCheckersTone([392, 330, 220], 0.16);
    }

    checkersSoundButton.addEventListener("click", () => {
        checkersSoundEnabled = !checkersSoundEnabled;
        checkersSoundButton.setAttribute("aria-pressed", String(checkersSoundEnabled));
        checkersSoundButton.setAttribute(
            "aria-label",
            checkersSoundEnabled ? "Desativar sons" : "Ativar sons"
        );
        checkersSoundButton.title = checkersSoundEnabled ? "Desativar sons" : "Ativar sons";
        checkersSoundButton.querySelector("span").textContent =
            checkersSoundEnabled ? "🔊" : "🔇";
        if (checkersSoundEnabled) playCheckersTone([440], 0.07);
    });

    function enterCheckersFullscreen() {
        if (document.fullscreenElement || document.webkitFullscreenElement) return;
        const requestFullscreen =
            document.documentElement.requestFullscreen ||
            document.documentElement.webkitRequestFullscreen;
        if (requestFullscreen) {
            requestFullscreen.call(document.documentElement).catch?.(() => {});
        }
    }

    function exitCheckersFullscreen() {
        const exitFullscreen =
            document.exitFullscreen ||
            document.webkitExitFullscreen;
        if (document.fullscreenElement || document.webkitFullscreenElement) {
            exitFullscreen?.call(document);
        }
    }

    function exitGameToChat() {
        checkersEndOverlay.classList.add("hidden");
        socket.emit("set-exclusive-mode", { mode: "chat" }, response => {
            if (!response?.success) {
                exclusiveModeStatus.textContent =
                    response?.message || "Não foi possível sair do jogo.";
            }
        });
        exitCheckersFullscreen();
    }

    checkersExitButton.addEventListener("click", exitGameToChat);
    connectFourExitButton.addEventListener("click", exitGameToChat);
    checkersBackToChat.addEventListener("click", exitGameToChat);
    checkersLeaveConversation.addEventListener("click", () => leaveButton.click());

    function renderCheckersGame(game) {
        checkersBoard.innerHTML = "";
        checkersBoard.classList.toggle(
            "is-black-perspective",
            game.playerColor === "black"
        );

        const signature = JSON.stringify({
            turn: game.turn,
            status: game.status,
            winner: game.winner,
            lastMove: game.lastMove
        });
        if (previousCheckersSignature && previousCheckersSignature !== signature) {
            if (game.status === "finished") {
                playCheckersSound(game.winner === game.playerColor ? "win" : "lose");
            } else if (game.lastMove?.captured) {
                playCheckersSound("capture");
            } else if (game.lastMove) {
                playCheckersSound("move");
            } else if (game.turn === game.playerColor) {
                playCheckersSound("turn");
            }
        }
        previousCheckersSignature = signature;

        const flatBoard = game.board.flat();
        const whitePieces = flatBoard.filter(piece => piece?.color === "white").length;
        const blackPieces = flatBoard.filter(piece => piece?.color === "black").length;
        whitePieceCount.textContent = String(whitePieces);
        blackPieceCount.textContent = String(blackPieces);
        whitePlayerCard.classList.toggle("is-active", game.status === "playing" && game.turn === "white");
        blackPlayerCard.classList.toggle("is-active", game.status === "playing" && game.turn === "black");
        checkersScoreboard.classList.toggle("is-white-turn", game.status === "playing" && game.turn === "white");
        checkersScoreboard.classList.toggle("is-black-turn", game.status === "playing" && game.turn === "black");

        if (game.status === "finished") {
            checkersStatus.textContent = game.winner === game.playerColor
                ? "Você venceu! Para jogar outra partida, voltem ao chat e escolham Jogar > Damas."
                : "A outra pessoa venceu. Para jogar outra partida, voltem ao chat e escolham Jogar > Damas.";
            const playerWon = game.winner === game.playerColor;
            checkersEndIcon.textContent = playerWon ? "♛" : "♟";
            checkersEndTitle.textContent = playerWon ? "Você venceu!" : "Fim de partida";
            checkersEndMessage.textContent = playerWon
                ? "Excelente partida. Você pode voltar ao chat ou sair da conversa."
                : "A outra pessoa venceu esta partida. Você pode voltar ao chat ou sair da conversa.";
            checkersEndOverlay.classList.remove("hidden");
        } else {
            checkersEndOverlay.classList.add("hidden");
            const turnColor = game.turn === "white" ? "brancas" : "pretas";
            checkersStatus.textContent = game.turn === game.playerColor
                ? `Sua vez de jogar com as ${turnColor}`
                : `Vez das ${turnColor}; aguarde sua vez`;
        }

        for (let row = 0; row < 8; row += 1) {
            for (let col = 0; col < 8; col += 1) {
                const piece = game.board[row][col];
                const square = document.createElement("button");
                square.type = "button";
                square.className = `checkers-square ${
                    (row + col) % 2 === 1 ? "is-dark" : "is-light"
                }`;
                square.dataset.row = String(row);
                square.dataset.col = String(col);
                square.setAttribute("role", "gridcell");
                square.setAttribute(
                    "aria-label",
                    `Linha ${row + 1}, coluna ${col + 1}, ${
                        piece
                            ? `${piece.color === "white" ? "peça branca" : "peça preta"}${piece.king ? ", dama" : ""}`
                            : "vazia"
                    }`
                );
                const isSelected = selectedCheckersSquare &&
                    selectedCheckersSquare.row === row &&
                    selectedCheckersSquare.col === col;
                if (isSelected) {
                    square.classList.add("is-selected");
                }
                if (
                    game.lastMove &&
                    ((game.lastMove.to?.row === row && game.lastMove.to?.col === col) ||
                        (game.lastMove.from?.row === row && game.lastMove.from?.col === col))
                ) {
                    square.classList.add("is-last-move");
                }
                if (
                    selectedCheckersSquare &&
                    game.legalMoves.some(move =>
                        move.from.row === selectedCheckersSquare.row &&
                        move.from.col === selectedCheckersSquare.col &&
                        move.to.row === row &&
                        move.to.col === col
                    )
                ) {
                    square.classList.add("is-legal");
                }

                if (piece) {
                    const pieceElement = document.createElement("span");
                    pieceElement.className = `checkers-piece is-${piece.color}${
                        piece.king ? " is-king" : ""
                    }`;
                    square.appendChild(pieceElement);
                }

                checkersBoard.appendChild(square);
            }
        }
    }

    function renderConnectFourGame(game) {
        connectFourBoard.innerHTML = "";
        const colorNames = { red: "vermelhas", yellow: "amarelas" };
        const winningCells = new Set(
            (game.winningCells || []).map(cell => `${cell.row}:${cell.column}`)
        );

        if (game.status === "finished") {
            connectFourStatus.textContent = game.winner
                ? game.winner === game.playerColor
                    ? "Você venceu o Lig 4! Volte ao chat para jogar novamente."
                    : `As peças ${colorNames[game.winner]} venceram. Volte ao chat para jogar novamente.`
                : "Empate! Volte ao chat para iniciar outra partida.";
        } else {
            connectFourStatus.textContent = game.turn === game.playerColor
                ? `Sua vez — você joga com as peças ${colorNames[game.playerColor]}.`
                : `Vez das peças ${colorNames[game.turn]}; aguarde sua jogada.`;
        }

        for (let column = 0; column < 7; column += 1) {
            const columnButton = document.createElement("button");
            columnButton.type = "button";
            columnButton.className = "connect-four-column";
            columnButton.dataset.column = String(column);
            columnButton.disabled = game.status !== "playing" ||
                game.turn !== game.playerColor ||
                game.board[0][column] !== null;
            columnButton.setAttribute(
                "aria-label",
                `Soltar peça na coluna ${column + 1}${
                    game.board[0][column] !== null ? ", coluna cheia" : ""
                }`
            );

            for (let row = 0; row < 6; row += 1) {
                const slot = document.createElement("span");
                slot.className = "connect-four-slot";
                const pieceColor = game.board[row][column];
                if (pieceColor) {
                    const piece = document.createElement("span");
                    piece.className = `connect-four-piece is-${pieceColor}`;
                    piece.setAttribute("aria-hidden", "true");
                    slot.appendChild(piece);
                }
                if (
                    game.lastMove?.row === row &&
                    game.lastMove?.column === column
                ) {
                    slot.classList.add("is-last-drop");
                }
                if (winningCells.has(`${row}:${column}`)) {
                    slot.classList.add("is-winning");
                }
                columnButton.appendChild(slot);
            }
            connectFourBoard.appendChild(columnButton);
        }
    }

    function setGamePickerStatus(message) {
        gamePickerStatus.textContent = message;
        gamePickerStatus.classList.toggle("hidden", !message);
    }

    function getGameName(gameType) {
        return gameType === "connect-four" ? "Lig 4" : "Damas";
    }

    function updateExclusiveState(state) {
        if (!isExclusive || !state) return;

        exclusiveState = state;
        selectedCheckersSquare = null;
        checkersMovePending = false;
        connectFourMovePending = false;
        const otherPlayer = state.players.find(player => player.socketId !== socketId);
        const showGamePicker = !state.ready && (
            gameMenuOpen ||
            state.playerMode === "game" ||
            otherPlayer?.mode === "game"
        );
        exclusiveModeControls.querySelectorAll("[data-exclusive-mode]").forEach(button => {
            const selected = button.dataset.exclusiveMode === state.playerMode;
            button.setAttribute("aria-pressed", String(selected));
        });
        openGamesButton.setAttribute("aria-pressed", String(state.playerMode === "game"));
        chooseCheckersButton.setAttribute(
            "aria-pressed",
            String(state.playerMode === "game" && state.gameType === "checkers")
        );
        chooseConnectFourButton.setAttribute(
            "aria-pressed",
            String(state.playerMode === "game" && state.gameType === "connect-four")
        );
        checkersPanel.classList.toggle(
            "hidden",
            !state.ready || state.gameType !== "checkers"
        );
        connectFourPanel.classList.toggle(
            "hidden",
            !state.ready || state.gameType !== "connect-four"
        );
        gamePickerPanel.classList.toggle("hidden", !showGamePicker);
        openGamesButton.setAttribute("aria-expanded", String(showGamePicker));
        chatContent.classList.toggle("hidden", state.ready || showGamePicker);
        chatPage.classList.toggle(
            "is-game-active",
            state.ready || state.playerMode === "game"
        );
        if (state.ready) {
            gameMenuOpen = false;
        }
        if (!state.ready) {
            checkersEndOverlay.classList.add("hidden");
            exitCheckersFullscreen();
            connectFourBoard.innerHTML = "";
        }

        if (!state.ready) {
            if (!otherPlayer) {
                exclusiveModeStatus.textContent = "Aguardando a outra pessoa entrar.";
                checkersStatus.textContent = "A partida ficará disponível quando a outra pessoa entrar.";
                setGamePickerStatus(state.playerMode === "game"
                    ? `Aguardando a outra pessoa entrar em ${getGameName(state.gameType)}.`
                    : "");
            } else if (
                state.playerMode === "game" &&
                otherPlayer.mode === "game" &&
                otherPlayer.gameType !== state.gameType
            ) {
                exclusiveModeStatus.textContent = "Vocês escolheram jogos diferentes.";
                setGamePickerStatus(
                    `Você escolheu ${getGameName(state.gameType)} e a outra pessoa escolheu ${getGameName(otherPlayer.gameType)}. Escolham o mesmo jogo para começar.`
                );
            } else if (state.playerMode === "game") {
                exclusiveModeStatus.textContent =
                    `Aguardando a outra pessoa escolher ${getGameName(state.gameType)}.`;
                setGamePickerStatus(
                    `Aguardando a outra pessoa selecionar ${getGameName(state.gameType)}.`
                );
            } else if (otherPlayer.mode === "game") {
                exclusiveModeStatus.textContent =
                    `A outra pessoa quer jogar ${getGameName(otherPlayer.gameType)}.`;
                setGamePickerStatus(
                    `A outra pessoa está esperando. Selecione ${getGameName(otherPlayer.gameType)} para entrar.`
                );
            } else {
                exclusiveModeStatus.textContent = "Escolha conversar ou jogar.";
                setGamePickerStatus("");
            }
            checkersBoard.innerHTML = "";
            connectFourBoard.innerHTML = "";
            previousCheckersSignature = null;
            return;
        }

        setGamePickerStatus("");
        exclusiveModeStatus.textContent = `Partida de ${getGameName(state.gameType)} em andamento.`;
        if (state.gameType === "checkers" && state.game) {
            renderCheckersGame(state.game);
        } else if (state.gameType === "connect-four" && state.game) {
            renderConnectFourGame(state.game);
        }
    }

    openGamesButton.addEventListener("click", () => {
        if (exclusiveState?.ready) return;
        gameMenuOpen = true;
        gamePickerPanel.classList.remove("hidden");
        chatContent.classList.add("hidden");
        openGamesButton.setAttribute("aria-expanded", "true");
        const waitingPlayer = exclusiveState?.players.find(player =>
            player.socketId !== socketId && player.mode === "game"
        );
        setGamePickerStatus(waitingPlayer
            ? `A outra pessoa está esperando para jogar ${getGameName(waitingPlayer.gameType)}.`
            : "");
    });

    function chooseGame(gameType) {
        gameMenuOpen = true;
        enterCheckersFullscreen();
        setGamePickerStatus(
            `Aguardando a outra pessoa selecionar ${getGameName(gameType)}.`
        );
        socket.emit("set-exclusive-mode", { mode: "game", gameType }, response => {
            if (!response?.success) {
                setGamePickerStatus(
                    response?.message ||
                    `Não foi possível iniciar ${getGameName(gameType)}.`
                );
            }
        });
    }

    chooseCheckersButton.addEventListener("click", () => chooseGame("checkers"));
    chooseConnectFourButton.addEventListener(
        "click",
        () => chooseGame("connect-four")
    );

    exclusiveModeControls.addEventListener("click", event => {
        const button = event.target.closest("[data-exclusive-mode]");
        if (!button) return;

        gameMenuOpen = false;
        openGamesButton.setAttribute("aria-expanded", "false");
        socket.emit("set-exclusive-mode", {
            mode: button.dataset.exclusiveMode
        }, response => {
            if (!response?.success) {
                exclusiveModeStatus.textContent =
                    response?.message || "Não foi possível alterar o modo.";
            }
        });
    });

    checkersBoard.addEventListener("click", event => {
        const square = event.target.closest(".checkers-square");
        if (!square || !exclusiveState?.ready || !exclusiveState.game) return;
        if (checkersMovePending) return;

        const position = {
            row: Number(square.dataset.row),
            col: Number(square.dataset.col)
        };
        const game = exclusiveState.game;
        const selected = selectedCheckersSquare;
        const move = selected && game.legalMoves.find(candidate =>
            candidate.from.row === selected.row &&
            candidate.from.col === selected.col &&
            candidate.to.row === position.row &&
            candidate.to.col === position.col
        );

        if (move) {
            selectedCheckersSquare = null;
            checkersMovePending = true;
            checkersStatus.textContent = "Enviando jogada...";
            socket.emit("checkers-move", {
                from: move.from,
                to: move.to
            }, response => {
                checkersMovePending = false;
                if (!response?.success) {
                    checkersStatus.textContent =
                        response?.message || "Não foi possível realizar essa jogada.";
                    renderCheckersGame(game);
                }
            });
            return;
        }

        const piece = game.board[position.row][position.col];
        if (game.turn !== game.playerColor) {
            selectedCheckersSquare = null;
            renderCheckersGame(game);
            checkersStatus.textContent =
                `Aguarde a vez das ${game.turn === "white" ? "brancas" : "pretas"}.`;
            return;
        }
        if (!piece) {
            selectedCheckersSquare = null;
            renderCheckersGame(game);
            checkersStatus.textContent = "Selecione uma das suas peças.";
            return;
        }
        if (piece.color !== game.playerColor) {
            selectedCheckersSquare = null;
            renderCheckersGame(game);
            checkersStatus.textContent = "Você só pode mover suas próprias peças.";
            return;
        }

        selectedCheckersSquare = position;
        playCheckersSound("select");
        renderCheckersGame(game);
        if (
            selectedCheckersSquare &&
            !game.legalMoves.some(candidate =>
                candidate.from.row === position.row &&
                candidate.from.col === position.col
            )
        ) {
            checkersStatus.textContent = "Essa peça não tem jogadas disponíveis.";
        } else {
            checkersStatus.textContent = "Escolha uma das casas destacadas.";
        }
    });

    connectFourBoard.addEventListener("click", event => {
        const columnButton = event.target.closest(".connect-four-column");
        if (
            !columnButton ||
            !exclusiveState?.ready ||
            exclusiveState.gameType !== "connect-four" ||
            !exclusiveState.game ||
            connectFourMovePending
        ) {
            return;
        }

        const game = exclusiveState.game;
        const column = Number(columnButton.dataset.column);
        connectFourMovePending = true;
        connectFourStatus.textContent = "Enviando jogada...";
        socket.emit("connect-four-move", { column }, response => {
            connectFourMovePending = false;
            if (!response?.success) {
                renderConnectFourGame(game);
                connectFourStatus.textContent =
                    response?.message || "Não foi possível realizar essa jogada.";
            }
        });
    });

    joinRoomForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        loginError.textContent = "";

        if (!roomCode) {
            loginError.textContent = "Link de conversa inválido.";
            return;
        }
        await roomKeyReady;
        if (!roomKey || !roomKeyVerifier) {
            loginError.textContent =
                "Este convite está sem a chave E2EE. Solicite o link completo.";
            return;
        }
        sessionStorage.setItem(sessionPasswordKey, roomPassword.value);

        socket.emit("join-room", {
            roomCode,
            password: roomPassword.value,
            sessionToken: sessionStorage.getItem(sessionTokenKey),
            keyVerifier: roomKeyVerifier
        }, (response) => {
            if (!response.success) {
                loginError.textContent = response.message || "Não foi possível entrar.";
            }
        });
    });

    socket.on("room-joined", (data) => {
        token = data.token;
        socketId = data.socketId;
        isExclusive = data.isExclusive === true;
        isExclusiveOwner = isExclusive && data.isOwner === true;
        exclusiveModeControls.classList.toggle("hidden", !isExclusive);
        enablePushButton.hidden = !isExclusiveOwner;
        notifyOwnerButton.hidden = !isExclusive || isExclusiveOwner;
        sessionStorage.setItem(sessionTokenKey, data.token);
        encryptionStatus.textContent = "Chave E2EE carregada";
        copyInviteButton.classList.remove("hidden");
        revokeMediaUrls(messageMediaUrls);
        guestScreenProtectionEnabled = !data.isOwner && !data.isExclusive;
        leaveButton.textContent = data.isExclusive
            ? "Sair do chat"
            : data.isOwner
                ? "Encerrar conversa"
                : "Sair da conversa";
        chatHeader.classList.toggle(
            "hidden",
            !data.isOwner && !data.isExclusive
        );
        participantsCount.classList.toggle(
            "hidden",
            !data.isOwner && !data.isExclusive
        );
        copyInviteButton.classList.toggle("hidden", data.isExclusive);
        loginPanel.classList.add("hidden");
        conversationPanel.classList.remove("hidden");
        updateScreenShield();
        participantsCount.textContent = `${data.participants} / 2 participantes`;
        updateExclusiveState(data.exclusiveState);
        readObserver?.disconnect();
        pendingReadMessages.clear();
        sentReadReceipts.clear();
        messageReadTimestamps.clear();
        messages.innerHTML = "";
        messageRenderQueue = Promise.resolve();
        for (const message of data.history || []) {
            queueEncryptedMessage(message);
        }
        vaultCount = data.vaultCount;
        canCreateVault = data.canCreateVault;
        updateVaultCreateButton();
        document.getElementById("vaultDescription").textContent = vaultCount > 0
            ? "Digite o PIN do cofre que deseja abrir. Cada pessoa pode criar um cofre próprio."
            : "Crie seu cofre com um PIN de 4 dígitos e compartilhe o PIN para dar acesso.";
        document.getElementById("vaultUnlockButton").textContent = "Abrir cofre";
    });

    socket.on("vault-created", (data) => {
        vaultCount = data.vaultCount;
        if (data.createdBy === socketId) {
            canCreateVault = false;
        }
        updateVaultCreateButton();
        document.getElementById("vaultDescription").textContent =
            "Digite o PIN do cofre que deseja abrir. Cada pessoa pode criar um cofre próprio.";
    });

    socket.on("participant-joined", (data) => {
        participantsCount.textContent = `${data.participants} / 2 participantes`;
        typingIndicator.classList.add("hidden");
        clearChatError();
    });

    socket.on("participant-left", (data) => {
        participantsCount.textContent = `${data.participants} / 2 participantes`;
        typingIndicator.classList.add("hidden");
        showChatError("Um convidado saiu da conversa.");
    });

    socket.on("participant-disconnected", (data) => {
        showChatError(data.message || "Uma pessoa perdeu a conexão. Aguardando reconexão...");
    });

    socket.on("participant-typing", (data) => {
        if (data.socketId === socketId) return;
        typingIndicator.classList.toggle("hidden", data.isTyping !== true);
    });

    socket.on("exclusive-state", updateExclusiveState);
    socket.on("new-message", queueEncryptedMessage);
    socket.on("message-read", receipt => {
        if (receipt.reader === socketId) return;
        messageReadTimestamps.set(receipt.messageId, receipt.readAt);
        updateMessageReceipt(receipt.messageId, receipt.readAt);
    });
    socket.on("message-deleted", (data) => {
        const deleted = messages.querySelector(
            `[data-message-id="${CSS.escape(data.messageId)}"]`
        );
        if (deleted) {
            readObserver?.unobserve(deleted);
            pendingReadMessages.delete(data.messageId);
            sentReadReceipts.delete(data.messageId);
            messageReadTimestamps.delete(data.messageId);
        }
        deleted?.querySelectorAll("[data-object-url]").forEach(element => {
            URL.revokeObjectURL(element.dataset.objectUrl);
            messageMediaUrls.delete(element.dataset.objectUrl);
        });
        deleted?.remove();
        clearChatError();
    });

    document.addEventListener("click", (event) => {
        if (event.target.closest(".message, .sticker-control, .attachment-control")) return;

        document.querySelectorAll(".message-actions-menu").forEach(menu => {
            menu.hidden = true;
            menu.previousElementSibling.setAttribute("aria-expanded", "false");
        });
        closeAttachmentMenu();
        stickerPicker.classList.add("hidden");
        stickerButton.setAttribute("aria-expanded", "false");
    });

    stickerButton.addEventListener("click", () => {
        closeAttachmentMenu();
        const isOpening = stickerPicker.classList.contains("hidden");
        stickerPicker.classList.toggle("hidden", !isOpening);
        stickerButton.setAttribute("aria-expanded", String(isOpening));
    });

    attachmentButton.addEventListener("click", () => {
        const isOpening = attachmentMenu.classList.contains("hidden");
        stickerPicker.classList.add("hidden");
        stickerButton.setAttribute("aria-expanded", "false");
        attachmentMenu.classList.toggle("hidden", !isOpening);
        attachmentButton.setAttribute("aria-expanded", String(isOpening));
    });

    attachmentMenu.addEventListener("click", (event) => {
        const action = event.target.closest("[data-attachment-action]");
        if (!action) return;

        closeAttachmentMenu();
        if (action.dataset.attachmentAction === "camera") {
            cameraInput.click();
        } else if (action.dataset.attachmentAction === "gallery") {
            imageInput.click();
        } else if (action.dataset.attachmentAction === "vault") {
            openVaultModal();
        }
    });

    attachmentControl.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !attachmentMenu.classList.contains("hidden")) {
            closeAttachmentMenu();
            attachmentButton.focus();
        }
    });

    stickerControl.addEventListener("click", (event) => {
        const stickerButtonOption = event.target.closest("[data-sticker]");
        if (!stickerButtonOption) return;

        sendEncryptedMessage({
            type: "sticker",
            sticker: stickerButtonOption.textContent.trim()
        }).then(() => {
            clearChatError();
            stickerPicker.classList.add("hidden");
            stickerButton.setAttribute("aria-expanded", "false");
        }).catch(error => {
            showChatError(error.message || "Não foi possível enviar a figurinha.");
        });
    });

    stickerControl.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !stickerPicker.classList.contains("hidden")) {
            stickerPicker.classList.add("hidden");
            stickerButton.setAttribute("aria-expanded", "false");
            stickerButton.focus();
        }
    });
    socket.on("conversation-ending", showEnded);
    socket.on("conversation-destroyed", showEnded);
    socket.on("vault-file-added", (data) => {
        if (vaultUnlocked && data.vaultId === activeVaultId) {
            const files = Array.isArray(data.files) ? data.files : [];
            appendVaultFiles(files);
        }
    });

    function getReplyMetadata() {
        if (!replyingTo) return null;
        return {
            id: replyingTo.id,
            sender: replyingTo.sender,
            type: replyingTo.type,
            content: replyingTo.content || null,
            fileCount: Array.isArray(replyingTo.files)
                ? replyingTo.files.length
                : 0
        };
    }

    function sendEncryptedMessage(payload, files = []) {
        return E2EE.encryptJson(roomKey, payload).then(envelope => new Promise(
            (resolve, reject) => {
                socket.emit("send-message", { envelope, files }, response => {
                    if (!response?.success) {
                        reject(new Error(response?.message || "Erro ao enviar."));
                        return;
                    }
                    resolve(response.message);
                });
            }
        ));
    }

    copyInviteButton.title =
        "O convite inclui a chave E2EE; compartilhe a senha da sala separadamente.";
    copyInviteButton.addEventListener("click", async () => {
        try {
            const invite = new URL(`/chat?room=${encodeURIComponent(roomCode)}`, window.location.origin);
            invite.hash = `key=${encodedRoomKey}`;
            await navigator.clipboard.writeText(invite.href);
            copyInviteButton.textContent = "Convite copiado";
            setTimeout(() => {
                copyInviteButton.textContent = "Copiar convite";
            }, 2000);
        } catch (error) {
            showChatError("Não foi possível copiar o convite.");
        }
    });

    messageForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const content = messageInput.value.trim();
        if (!content) return;
        if (content.length > 5000) {
            showChatError("A mensagem ultrapassou o limite de caracteres.");
            return;
        }
        stopTyping();

        try {
            await sendEncryptedMessage({
                type: "text",
                content,
                replyTo: getReplyMetadata()
            });
            clearChatError();
            messageInput.value = "";
            voiceButton.classList.remove("send-mode");
            voiceButton.innerHTML = micIcon;
            voiceButton.title = "Gravar áudio de voz";
            clearReply();
        } catch (error) {
            showChatError(error.message || "Erro ao enviar.");
        }
    });

    cancelReply.addEventListener("click", clearReply);

    async function handleSelectedImages(input) {
        if (!input.files.length) return;

        const file = input.files[0];
        previewImage.hidden = !file.type.startsWith("image/");
        if (!previewImage.hidden) {
            previewImage.src = URL.createObjectURL(file);
        } else {
            previewImage.removeAttribute("src");
        }
        imagePreview.classList.remove("hidden");

        if (!token || !roomCode) {
            input.value = "";
            previewImage.removeAttribute("src");
            imagePreview.classList.add("hidden");
            return;
        }

        try {
            const encryptedFiles = await uploadEncryptedFiles(
                [...input.files],
                `/api/files/${roomCode}`
            );
            const fileRefs = encryptedFiles.map(({ filename, url }) => ({
                filename,
                url
            }));
            await sendEncryptedMessage({
                type: "files",
                files: encryptedFiles,
                replyTo: getReplyMetadata()
            }, fileRefs);
            clearChatError();
            clearReply();
        } catch (error) {
            showChatError(error.message);
        } finally {
            input.value = "";
            imagePreview.classList.add("hidden");
            if (previewImage.src.startsWith("blob:")) {
                URL.revokeObjectURL(previewImage.src);
            }
            previewImage.hidden = false;
            previewImage.removeAttribute("src");
        }
    }

    imageInput.addEventListener("change", () => handleSelectedImages(imageInput));
    cameraInput.addEventListener("change", () => handleSelectedImages(cameraInput));

    removeImage.addEventListener("click", () => {
        imageInput.value = "";
        cameraInput.value = "";
        previewImage.removeAttribute("src");
        imagePreview.classList.add("hidden");
    });

    async function sendVoiceRecording(blob) {
        if (!blob.size) return;

        const mimeType = blob.type || "audio/webm";
        const extension = mimeType.includes("ogg")
            ? "oga"
            : mimeType.includes("mp4")
                ? "m4a"
                : "weba";
        const file = new File([blob], `voice-${Date.now()}.${extension}`, {
            type: mimeType
        });
        try {
            const encryptedFiles = await uploadEncryptedFiles(
                [file],
                `/api/files/${roomCode}`
            );
            await sendEncryptedMessage({
                type: "files",
                files: encryptedFiles,
                replyTo: getReplyMetadata()
            }, encryptedFiles.map(({ filename, url }) => ({ filename, url })));
            clearChatError();
            clearReply();
        } catch (error) {
            throw error;
        }
    }

    function stopVoiceRecording() {
        if (!mediaRecorder || mediaRecorder.state === "inactive") return;

        mediaRecorder.stop();
        voiceButton.disabled = true;
        clearInterval(voiceTimer);
        voiceTimer = null;
        voiceRecordingLocked = false;
        voiceButton.classList.remove("recording", "recording-locked", "voice-dragging");
        voiceButton.style.removeProperty("transform");
        voiceButton.innerHTML = micIcon;
        voiceButton.title = "Mantenha pressionado para gravar; deslize para cima para bloquear";
        voiceButton.setAttribute(
            "aria-label",
            "Mantenha pressionado para gravar áudio; deslize para cima para bloquear"
        );
    }

    function updateVoiceRecordingLabel() {
        const status = voiceRecordingLocked
            ? "Gravação bloqueada; toque para parar."
            : "Solte para parar ou deslize para cima para bloquear.";
        voiceButton.title = status;
        voiceButton.setAttribute(
            "aria-label",
            `Gravando áudio: ${voiceSeconds} segundos. ${status}`
        );
    }

    async function startVoiceRecording() {
        if (
            voiceStartPending ||
            (mediaRecorder && mediaRecorder.state === "recording")
        ) {
            return;
        }
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
            showChatError(
                "O microfone exige HTTPS. No celular, abra a conversa por uma conexão segura."
            );
            return;
        }

        if (typeof MediaRecorder === "undefined") {
            showChatError("Este navegador não oferece suporte à gravação de áudio.");
            return;
        }

        voiceStartPending = true;
        let recordingStream;
        try {
            recordingStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            let options = {};

            if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
                options.mimeType = "audio/webm;codecs=opus";
            } else if (MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")) {
                options.mimeType = "audio/ogg;codecs=opus";
            } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
                options.mimeType = "audio/mp4";
            }

            const recorder = new MediaRecorder(recordingStream, options);
            mediaRecorder = recorder;
            voiceChunks = [];
            voiceSeconds = 0;

            recorder.addEventListener("dataavailable", (event) => {
                if (event.data.size) voiceChunks.push(event.data);
            });

            recorder.addEventListener("stop", () => {
                recordingStream.getTracks().forEach(track => track.stop());
                const blob = new Blob(voiceChunks, {
                    type: recorder.mimeType || "audio/webm"
                });
                if (blob.size) {
                    showVoicePreview(blob);
                } else {
                    voiceButton.disabled = false;
                    showChatError("A gravação ficou vazia. Tente novamente.");
                }
            });

            recorder.start(250);
            voiceStartPending = false;
            voiceButton.classList.add("recording");
            if (voiceRecordingLocked) {
                voiceButton.classList.add("recording-locked");
                voiceButton.innerHTML = voiceLockIcon;
            } else {
                voiceButton.textContent = "■";
            }
            voiceButton.disabled = false;
            updateVoiceRecordingLabel();
            voiceTimer = setInterval(() => {
                voiceSeconds += 1;
                updateVoiceRecordingLabel();
            }, 1000);
            if (stopVoiceWhenStarted) {
                stopVoiceWhenStarted = false;
                stopVoiceRecording();
            }
        } catch (error) {
            recordingStream?.getTracks().forEach(track => track.stop());
            voiceStartPending = false;
            stopVoiceWhenStarted = false;
            voiceRecordingLocked = false;
            voiceButton.classList.remove("recording-locked", "voice-dragging");
            voiceButton.style.removeProperty("transform");
            voiceButton.disabled = false;
            showChatError(
                error.name === "NotAllowedError"
                    ? "Permita o acesso ao microfone para gravar áudio."
                    : "Não foi possível acessar o microfone."
            );
        }
    }

    voiceButton.addEventListener("pointerdown", event => {
        if (
            voiceButton.classList.contains("send-mode") ||
            event.button !== 0 ||
            voiceButton.disabled ||
            voicePointerId !== null
        ) {
            return;
        }

        voicePointerId = event.pointerId;
        voicePointerStartY = event.clientY;
        voicePointerStartedLocked = voiceRecordingLocked;
        stopVoiceWhenStarted = false;
        voiceButton.classList.add("voice-dragging");
        voiceButton.setPointerCapture(event.pointerId);

        if (!voiceRecordingLocked) {
            startVoiceRecording();
        }
    });

    window.addEventListener("pointermove", event => {
        if (
            event.pointerId !== voicePointerId ||
            voiceRecordingLocked
        ) {
            return;
        }

        const upwardDistance = voicePointerStartY - event.clientY;
        if (upwardDistance >= 72) {
            voiceRecordingLocked = true;
            voiceButton.classList.add("recording-locked");
            voiceButton.classList.remove("voice-dragging");
            voiceButton.style.removeProperty("transform");
            voiceButton.innerHTML = voiceLockIcon;
            updateVoiceRecordingLabel();
            return;
        }

        if (upwardDistance > 0) {
            voiceButton.style.transform =
                `translateY(-${Math.min(upwardDistance / 3, 20)}px)`;
        }
    });

    function finishVoicePointer(event, canceled = false) {
        if (event.pointerId !== voicePointerId) return;

        const shouldStop = !voiceRecordingLocked ||
            (voicePointerStartedLocked && !canceled);
        voicePointerId = null;
        voicePointerStartedLocked = false;
        voiceButton.classList.remove("voice-dragging");
        voiceButton.style.removeProperty("transform");

        if (!shouldStop) return;
        if (mediaRecorder && mediaRecorder.state === "recording") {
            stopVoiceRecording();
        } else if (voiceStartPending) {
            stopVoiceWhenStarted = true;
        }
    }

    window.addEventListener("pointerup", event => finishVoicePointer(event));
    window.addEventListener("pointercancel", event => finishVoicePointer(event, true));

    voiceButton.addEventListener("click", event => {
        if (voiceButton.classList.contains("send-mode")) {
            messageForm.requestSubmit();
            return;
        }
        if (event.detail > 0) return;

        if (mediaRecorder && mediaRecorder.state === "recording") {
            stopVoiceRecording();
            return;
        }
        startVoiceRecording();
    });

    sendVoiceButton.addEventListener("click", async () => {
        if (!voiceBlob) return;

        sendVoiceButton.disabled = true;
        cancelVoiceButton.disabled = true;
        sendVoiceButton.textContent = "Enviando...";

        try {
            await sendVoiceRecording(voiceBlob);
            clearVoicePreview();
        } catch (error) {
            showChatError(error.message || "Erro ao enviar o áudio.");
        } finally {
            sendVoiceButton.textContent = "Enviar áudio";
            sendVoiceButton.disabled = false;
            cancelVoiceButton.disabled = false;
        }
    });

    cancelVoiceButton.addEventListener("click", () => {
        clearVoicePreview();
        clearChatError();
    });

    closeVaultModal.addEventListener("click", closeVault);
    vaultModal.addEventListener("click", (event) => {
        if (event.target === vaultModal) closeVault();
    });

    vaultPinForm.addEventListener("submit", (event) => {
        event.preventDefault();
        vaultError.textContent = "";

        if (!/^\d{4}$/.test(vaultPin.value)) {
            vaultError.textContent = "Digite exatamente 4 números.";
            return;
        }

        socket.emit("unlock-vault", { pin: vaultPin.value }, (response) => {
            if (!response.success) {
                vaultError.textContent = response.message || "Não foi possível abrir.";
                updateVaultCreateButton();
                return;
            }

            vaultPin.value = "";
            showVaultUnlocked(response.vaultId, response.files);
        });
    });

    createVaultButton.addEventListener("click", () => {
        vaultError.textContent = "";
        if (!/^\d{4}$/.test(vaultPin.value)) {
            vaultError.textContent = "Digite um PIN de 4 números.";
            return;
        }

        socket.emit("create-vault", { pin: vaultPin.value }, (response) => {
            if (!response.success) {
                vaultError.textContent = response.message || "Não foi possível criar.";
                return;
            }

            vaultPin.value = "";
            canCreateVault = false;
            updateVaultCreateButton();
            document.getElementById("vaultDescription").textContent =
                "Cofre criado. Compartilhe o PIN com quem deseja permitir acesso.";
            showVaultUnlocked(response.vaultId, response.files, true);
        });
    });

    lockVaultButton.addEventListener("click", () => {
        socket.emit("lock-vault", { vaultId: activeVaultId }, (response) => {
            if (response.success) showVaultLocked();
        });
    });

    vaultFileInput.addEventListener("change", async () => {
        if (!vaultFileInput.files.length || !vaultUnlocked) return;

        const files = [...vaultFileInput.files];
        const oversizedFile = files.find(file => file.size > maxVaultFileSizeBytes);
        if (oversizedFile) {
            vaultUploadError.textContent =
                `${oversizedFile.name} ultrapassa o limite de 250 MB por arquivo.`;
            vaultUploadError.classList.remove("hidden");
            vaultFileInput.value = "";
            return;
        }
        const unsupportedFile = files.find(file => {
            const mimeType = (file.type || "").split(";")[0].trim().toLowerCase();
            return !vaultAllowedFileTypes.has(mimeType);
        });
        if (unsupportedFile) {
            vaultUploadError.textContent =
                `${unsupportedFile.name} não é um formato de foto ou vídeo permitido.`;
            vaultUploadError.classList.remove("hidden");
            vaultFileInput.value = "";
            return;
        }

        vaultUploadError.textContent = "";
        vaultUploadError.classList.add("hidden");
        vaultFileInput.disabled = true;
        lockVaultButton.disabled = true;
        vaultUploadButton.classList.add("is-uploading");
        vaultUploadLabel.textContent = "Adicionando arquivos...";
        vaultUploadStatus.classList.remove("hidden");
        let completedCount = 0;
        try {
            for (let index = 0; index < files.length; index += 1) {
                const file = files[index];
                vaultUploadStatus.textContent =
                    `Criptografando e enviando ${index + 1} de ${files.length}: ${file.name}`;
                const [encryptedFile] = await uploadEncryptedFiles(
                    [file],
                    `/api/files/secret/${roomCode}/${activeVaultId}`
                );
                const fileToStore = {
                    filename: encryptedFile.filename,
                    url: encryptedFile.url,
                    envelope: await E2EE.encryptJson(roomKey, {
                        iv: encryptedFile.iv,
                        mimeType: encryptedFile.mimeType,
                        kind: encryptedFile.kind,
                        name: encryptedFile.name
                    })
                };

                const response = await new Promise((resolve, reject) => {
                    socket.emit("vault-files-added", {
                        vaultId: activeVaultId,
                        files: [fileToStore],
                        returnAddedFilesOnly: true
                    }, fileResponse => {
                        if (!fileResponse?.success) {
                            reject(new Error(
                                fileResponse?.message || "Erro ao salvar os arquivos."
                            ));
                        } else {
                            resolve(fileResponse);
                        }
                    });
                });
                if (!Array.isArray(response.files) || !response.files.length) {
                    throw new Error("A resposta do cofre é inválida.");
                }
                appendVaultFiles(response.files);
                completedCount += response.files.length;
            }

            vaultUploadStatus.textContent = completedCount === 1
                ? "1 arquivo adicionado ao cofre."
                : `${completedCount} arquivos adicionados ao cofre.`;
        } catch (error) {
            vaultUploadError.textContent =
                error.message || "Erro ao enviar arquivos.";
            vaultUploadError.classList.remove("hidden");
            vaultUploadStatus.textContent = completedCount
                ? `${completedCount} de ${files.length} arquivos foram adicionados; os demais não foram enviados.`
                : "Nenhum arquivo foi adicionado.";
        } finally {
            vaultFileInput.disabled = false;
            lockVaultButton.disabled = false;
            vaultUploadButton.classList.remove("is-uploading");
            vaultUploadLabel.textContent = "Adicionar fotos e vídeos";
            vaultFileInput.value = "";
        }
    });

    leaveButton.addEventListener("click", () => {
        socket.emit("leave-room", (response) => {
            if (!response.success) return;

            if (response.left) {
                sessionStorage.removeItem(sessionPasswordKey);
                sessionStorage.removeItem(sessionTokenKey);
                sessionStorage.removeItem(sessionEncryptionKey);
                window.location.assign("/");
            } else {
                sessionStorage.removeItem(sessionPasswordKey);
                sessionStorage.removeItem(sessionTokenKey);
                sessionStorage.removeItem(sessionEncryptionKey);
                showEnded();
            }
        });
    });
});
