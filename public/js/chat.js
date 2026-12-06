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
    const leaveButton = document.getElementById("leaveButton");
    const imageInput = document.getElementById("imageInput");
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
    const vaultButton = document.getElementById("vaultButton");
    const attachmentButton = document.getElementById("attachmentButton");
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

    let token = null;
    let socketId = null;
    let guestScreenProtectionEnabled = false;
    let replyingTo = null;
    let vaultUnlocked = false;
    let activeVaultId = null;
    let vaultCount = 0;
    let canCreateVault = false;
    let mediaRecorder = null;
    let voiceChunks = [];
    let voiceSeconds = 0;
    let voiceTimer = null;
    let voiceBlob = null;
    let voicePreviewUrl = null;
    let typingStopTimer = null;
    let isTyping = false;
    const sessionPasswordKey = `anthropic-room-password:${roomCode}`;
    const sessionTokenKey = `anthropic-room-token:${roomCode}`;

    const micIcon = `
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="9" y="3" width="6" height="11" rx="3"></rect>
            <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6"></path>
        </svg>`;
    const sendIcon = `
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 12h15M13 6l6 6-6 6"></path>
        </svg>`;

    messageInput.addEventListener("input", () => {
        const hasText = messageInput.value.trim().length > 0;
        voiceButton.classList.toggle("send-mode", hasText);
        voiceButton.innerHTML = hasText ? sendIcon : micIcon;
        voiceButton.title = hasText ? "Enviar mensagem" : "Gravar áudio de voz";
        voiceButton.setAttribute(
            "aria-label",
            hasText ? "Enviar mensagem" : "Gravar áudio de voz"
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

    function rejoinRoom() {
        const password = sessionStorage.getItem(sessionPasswordKey);
        const sessionToken = sessionStorage.getItem(sessionTokenKey);
        if (!roomCode || !password) return;

        socket.emit("join-room", {
            roomCode,
            password,
            sessionToken
        }, (response) => {
            if (!response.success) {
                showChatError(response.message || "Não foi possível reconectar.");
            } else {
                clearChatError();
            }
        });
    }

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
        guestScreenProtectionEnabled = false;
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

    function showVaultLocked() {
        vaultUnlocked = false;
        activeVaultId = null;
        vaultLockedView.classList.remove("hidden");
        vaultUnlockedView.classList.add("hidden");
        vaultFiles.innerHTML = "";
    }

    function vaultMediaUrl(file) {
        const separator = file.url.includes("?") ? "&" : "?";
        return `${file.url}${separator}token=${encodeURIComponent(token)}`;
    }

    function messageMediaUrl(file) {
        const separator = file.url.includes("?") ? "&" : "?";
        return `${file.url}${separator}token=${encodeURIComponent(token)}`;
    }

    function renderVaultFiles(files) {
        vaultFiles.innerHTML = "";

        if (!files.length) {
            const empty = document.createElement("p");
            empty.className = "vault-empty";
            empty.textContent = "Nenhum arquivo secreto ainda.";
            vaultFiles.appendChild(empty);
            return;
        }

        for (const file of files) {
            if (file.kind === "audio") {
                const audio = document.createElement("audio");
                audio.src = vaultMediaUrl(file);
                audio.controls = true;
                audio.className = "voice-message";
                vaultFiles.appendChild(audio);
            } else if (file.kind === "video" || file.url.includes(".mp4") || file.url.includes(".webm")) {
                const video = document.createElement("video");
                video.src = vaultMediaUrl(file);
                video.controls = true;
                video.className = "vault-media";
                vaultFiles.appendChild(video);
            } else {
                const image = document.createElement("img");
                image.src = vaultMediaUrl(file);
                image.alt = "Arquivo secreto";
                image.className = "vault-media";
                vaultFiles.appendChild(image);
            }
        }
    }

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
                link.href = messageMediaUrl(file);
                link.target = "_blank";

                if (file.kind === "audio" || /\.(ogg|webm|mp4)$/.test(file.filename) &&
                    file.kind !== "video") {
                    const audio = document.createElement("audio");
                    audio.src = messageMediaUrl(file);
                    audio.controls = true;
                    audio.className = "voice-message";
                    link.className = "voice-link";
                    link.appendChild(audio);
                } else if (file.kind === "video") {
                    const video = document.createElement("video");
                    video.src = messageMediaUrl(file);
                    video.controls = true;
                    video.className = "video-message";
                    link.appendChild(video);
                } else {
                    const image = document.createElement("img");
                    image.src = messageMediaUrl(file);
                    image.alt = "Imagem compartilhada";
                    image.style.maxWidth = "170px";
                    image.style.maxHeight = "170px";
                    image.style.borderRadius = "8px";
                    link.appendChild(image);
                }
                item.appendChild(link);
            }
        } else if (message.type === "sticker") {
            const sticker = document.createElement("div");
            sticker.className = "sticker-message";
            sticker.textContent = message.sticker;
            sticker.setAttribute("aria-label", "Figurinha");
            item.appendChild(sticker);

            if (message.timestamp) {
                const time = document.createElement("span");
                time.className = "message-time";
                time.textContent = new Date(message.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit"
                });
                item.appendChild(time);
            }
        } else {
            const content = document.createElement("div");
            content.className = "message-content";
            content.textContent = message.content || "";
            item.appendChild(content);

            if (message.timestamp) {
                const time = document.createElement("span");
                time.className = "message-time";
                time.textContent = new Date(message.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit"
                });
                item.appendChild(time);
            }
        }

        const emptyMessage = messages.querySelector(".empty-message");
        if (emptyMessage) {
            emptyMessage.remove();
        }
        messages.appendChild(item);
        messages.scrollTop = messages.scrollHeight;
    }

    joinRoomForm.addEventListener("submit", (event) => {
        event.preventDefault();
        loginError.textContent = "";

        if (!roomCode) {
            loginError.textContent = "Link de conversa inválido.";
            return;
        }
        sessionStorage.setItem(sessionPasswordKey, roomPassword.value);

        socket.emit("join-room", {
            roomCode,
            password: roomPassword.value,
            sessionToken: sessionStorage.getItem(sessionTokenKey)
        }, (response) => {
            if (!response.success) {
                loginError.textContent = response.message || "Não foi possível entrar.";
            }
        });
    });

    socket.on("room-joined", (data) => {
        token = data.token;
        socketId = data.socketId;
        sessionStorage.setItem(sessionTokenKey, data.token);
        guestScreenProtectionEnabled = !data.isOwner;
        leaveButton.textContent = data.isOwner
            ? "Encerrar conversa"
            : "Sair da conversa";
        chatHeader.classList.toggle("hidden", !data.isOwner);
        participantsCount.classList.toggle("hidden", !data.isOwner);
        loginPanel.classList.add("hidden");
        conversationPanel.classList.remove("hidden");
        updateScreenShield();
        participantsCount.textContent = `${data.participants} / 2 participantes`;
        messages.innerHTML = "";
        for (const message of data.history || []) {
            renderMessage(message);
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

    socket.on("new-message", renderMessage);
    socket.on("message-deleted", (data) => {
        const deleted = messages.querySelector(
            `[data-message-id="${CSS.escape(data.messageId)}"]`
        );
        deleted?.remove();
        clearChatError();
    });

    document.addEventListener("click", (event) => {
        if (event.target.closest(".message, .sticker-control")) return;

        document.querySelectorAll(".message-actions-menu").forEach(menu => {
            menu.hidden = true;
            menu.previousElementSibling.setAttribute("aria-expanded", "false");
        });
        stickerPicker.classList.add("hidden");
        stickerButton.setAttribute("aria-expanded", "false");
    });

    stickerButton.addEventListener("click", () => {
        const isOpening = stickerPicker.classList.contains("hidden");
        stickerPicker.classList.toggle("hidden", !isOpening);
        stickerButton.setAttribute("aria-expanded", String(isOpening));
    });

    stickerControl.addEventListener("click", (event) => {
        const stickerButtonOption = event.target.closest("[data-sticker]");
        if (!stickerButtonOption) return;

        socket.emit("send-sticker", {
            sticker: stickerButtonOption.dataset.sticker
        }, (response) => {
            if (!response.success) {
                showChatError(response.message || "Não foi possível enviar a figurinha.");
            } else {
                clearChatError();
                stickerPicker.classList.add("hidden");
                stickerButton.setAttribute("aria-expanded", "false");
            }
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
            const existing = [...vaultFiles.querySelectorAll("img,video,audio")]
                .map(element => element.src);
            for (const file of data.files || []) {
                if (existing.includes(new URL(file.url, window.location.origin).href)) continue;
                if (file.kind === "audio") {
                    const audio = document.createElement("audio");
                    audio.src = vaultMediaUrl(file);
                    audio.controls = true;
                    audio.className = "voice-message";
                    vaultFiles.querySelector(".vault-empty")?.remove();
                    vaultFiles.appendChild(audio);
                } else if (file.kind === "video" || file.url.includes(".mp4") || file.url.includes(".webm")) {
                    const video = document.createElement("video");
                    video.src = vaultMediaUrl(file);
                    video.controls = true;
                    video.className = "vault-media";
                    vaultFiles.querySelector(".vault-empty")?.remove();
                    vaultFiles.appendChild(video);
                } else {
                    const image = document.createElement("img");
                    image.src = vaultMediaUrl(file);
                    image.alt = "Arquivo secreto";
                    image.className = "vault-media";
                    vaultFiles.querySelector(".vault-empty")?.remove();
                    vaultFiles.appendChild(image);
                }
            }
        }
    });

    messageForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const content = messageInput.value.trim();
        if (!content) return;
        stopTyping();

        socket.emit("send-message", {
            text: content,
            replyToId: replyingTo?.id || null
        }, (response) => {
            if (!response.success) {
                showChatError(response.message || "Erro ao enviar.");
            } else {
                clearChatError();
                messageInput.value = "";
                voiceButton.classList.remove("send-mode");
                voiceButton.innerHTML = micIcon;
                voiceButton.title = "Gravar áudio de voz";
                clearReply();
            }
        });
    });

    cancelReply.addEventListener("click", clearReply);

    imageInput.addEventListener("change", async () => {
        if (!imageInput.files.length) return;

        const file = imageInput.files[0];
        previewImage.src = URL.createObjectURL(file);
        imagePreview.classList.remove("hidden");

        if (!token || !roomCode) return;

        const formData = new FormData();
        for (const image of imageInput.files) {
            formData.append("images", image);
        }

        try {
            const response = await fetch(`/api/files/${roomCode}`, {
                method: "POST",
                headers: { "X-Chat-Token": token },
                body: formData
            });
            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || "Erro ao enviar imagens.");
            }

            socket.emit("send-files", {
                files: data.files,
                replyToId: replyingTo?.id || null
            }, (fileResponse) => {
                if (!fileResponse.success) {
                    showChatError(fileResponse.message || "Erro ao compartilhar imagens.");
                } else {
                    clearChatError();
                    clearReply();
                }
            });
        } catch (error) {
            showChatError(error.message);
        } finally {
            imageInput.value = "";
            imagePreview.classList.add("hidden");
            URL.revokeObjectURL(previewImage.src);
        }
    });

    removeImage.addEventListener("click", () => {
        imageInput.value = "";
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
        const formData = new FormData();
        formData.append("images", file);

        try {
            const response = await fetch(`/api/files/${roomCode}`, {
                method: "POST",
                headers: { "X-Chat-Token": token },
                body: formData
            });
            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || "Erro ao enviar o áudio.");
            }

            await new Promise((resolve, reject) => {
                socket.emit("send-files", {
                    files: data.files,
                    replyToId: replyingTo?.id || null
                }, (fileResponse) => {
                    if (!fileResponse.success) {
                        reject(new Error(
                            fileResponse.message || "Erro ao compartilhar o áudio."
                        ));
                    } else {
                        resolve();
                    }
                });
            });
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
        voiceButton.classList.remove("recording");
        voiceButton.innerHTML = micIcon;
        voiceButton.title = "Gravar áudio de voz";
    }

    voiceButton.addEventListener("click", async () => {
        if (voiceButton.classList.contains("send-mode")) {
            messageForm.requestSubmit();
            return;
        }

        if (mediaRecorder && mediaRecorder.state === "recording") {
            stopVoiceRecording();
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

        voiceButton.disabled = true;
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
            voiceButton.classList.add("recording");
            voiceButton.disabled = false;
            voiceButton.textContent = "■";
            voiceButton.title = "Parar e enviar áudio";
            voiceTimer = setInterval(() => {
                voiceSeconds += 1;
                voiceButton.setAttribute(
                    "aria-label",
                    `Gravando áudio: ${voiceSeconds} segundos`
                );
            }, 1000);
        } catch (error) {
            recordingStream?.getTracks().forEach(track => track.stop());
            voiceButton.disabled = false;
            showChatError(
                error.name === "NotAllowedError"
                    ? "Permita o acesso ao microfone para gravar áudio."
                    : "Não foi possível acessar o microfone."
            );
        }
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

    vaultButton.addEventListener("click", openVaultModal);
    attachmentButton.addEventListener("click", openVaultModal);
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

        const formData = new FormData();
        for (const file of vaultFileInput.files) {
            formData.append("images", file);
        }

        try {
            const response = await fetch(
                `/api/files/secret/${roomCode}/${activeVaultId}`,
                {
                method: "POST",
                headers: { "X-Chat-Token": token },
                body: formData
                }
            );
            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || "Erro ao enviar arquivos.");
            }

            socket.emit("vault-files-added", {
                vaultId: activeVaultId,
                files: data.files
            }, (fileResponse) => {
                if (!fileResponse.success) {
                    vaultError.textContent = fileResponse.message || "Erro ao salvar.";
                } else {
                    renderVaultFiles(fileResponse.files);
                }
            });
        } catch (error) {
            vaultError.textContent = error.message;
        } finally {
            vaultFileInput.value = "";
        }
    });

    leaveButton.addEventListener("click", () => {
        socket.emit("leave-room", (response) => {
            if (!response.success) return;

            if (response.left) {
                sessionStorage.removeItem(sessionPasswordKey);
                sessionStorage.removeItem(sessionTokenKey);
                window.location.assign("/");
            } else {
                sessionStorage.removeItem(sessionPasswordKey);
                sessionStorage.removeItem(sessionTokenKey);
                showEnded();
            }
        });
    });
});
