
"use strict";

document.addEventListener("DOMContentLoaded", () => {
    const exclusiveForm = document.getElementById("exclusiveRoomForm");
    const exclusivePasswordInput = document.getElementById("exclusivePassword");
    const exclusiveButton = document.getElementById("exclusiveButton");
    const exclusiveError = document.getElementById("exclusiveError");
    const form = document.getElementById("createRoomForm");
    const passwordInput = document.getElementById("password");
    const createButton = document.getElementById("createButton");
    const result = document.getElementById("result");
    const roomLink = document.getElementById("roomLink");
    const copyButton = document.getElementById("copyLink");
    const errorMessage = document.getElementById("errorMessage");

    if (!form) {
        console.error("Formulário de criação não encontrado.");
        return;
    }

    exclusiveForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        exclusiveError.textContent = "";

        const password = exclusivePasswordInput.value;
        if (password.length < 6 || password.length > 128) {
            exclusiveError.textContent =
                "A senha do chat precisa ter entre 6 e 128 caracteres.";
            return;
        }

        exclusiveButton.disabled = true;
        exclusiveButton.textContent = "Entrando...";

        try {
            const response = await fetch("/api/rooms/exclusive/access");
            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.message || "O chat exclusivo não está disponível."
                );
            }

            const { key } = await E2EE.deriveExclusiveRoomKey(
                password,
                data.room.code
            );
            const link = new URL(
                `/chat?room=${encodeURIComponent(data.room.code)}&exclusive=1`,
                window.location.origin
            );
            link.hash = `key=${key}`;
            sessionStorage.setItem(
                `anthropic-room-password:${data.room.code}`,
                password
            );
            window.location.assign(link.href);
        } catch (error) {
            exclusiveError.textContent =
                error.message || "Erro de conexão com o servidor.";
        } finally {
            exclusiveButton.disabled = false;
            exclusiveButton.innerHTML = 'Entrar no chat exclusivo <span>→</span>';
        }
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        const password = passwordInput.value.trim();

        errorMessage.textContent = "";
        result.hidden = true;

        if (password.length < 6) {
            errorMessage.textContent =
                "A senha precisa ter pelo menos 6 caracteres.";
            return;
        }

        createButton.disabled = true;
        createButton.textContent = "Criando sala...";

        try {
            const roomKey = E2EE.generateRoomKey();
            const keyVerifier = await E2EE.createKeyVerifier(roomKey);
            const response = await fetch("/api/rooms/create", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ password, keyVerifier })
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.message || "Não foi possível criar a sala."
                );
            }

            const link = new URL(data.room.link, window.location.origin);
            link.hash = `key=${roomKey}`;

            roomLink.value = link.href;
            result.classList.remove("hidden");
            passwordInput.value = "";
            window.location.assign(link.href);

        } catch (error) {
            errorMessage.textContent =
                error.message || "Erro de conexão com o servidor.";

        } finally {
            createButton.disabled = false;
            createButton.innerHTML = 'Criar conversa privada <span>→</span>';
        }
    });

    copyButton.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(roomLink.value);

            copyButton.textContent = "Copiado!";

            setTimeout(() => {
                copyButton.textContent = "Copiar";
            }, 2000);

        } catch (error) {
            roomLink.select();
            document.execCommand("copy");
            copyButton.textContent = "Copiado!";
        }
    });
});
