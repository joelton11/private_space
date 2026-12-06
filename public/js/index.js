
"use strict";

document.addEventListener("DOMContentLoaded", () => {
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
            createButton.textContent = "Criar conversa privada";
        }
    });

    copyButton.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(roomLink.value);

            copyButton.textContent = "Copiado!";

            setTimeout(() => {
                copyButton.textContent = "Copiar link";
            }, 2000);

        } catch (error) {
            roomLink.select();
            document.execCommand("copy");
            copyButton.textContent = "Copiado!";
        }
    });
});
