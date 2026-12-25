"use strict";

document.addEventListener("DOMContentLoaded", () => {
    const networkStatus = document.getElementById("networkStatus");
    const installButton = document.getElementById("installAppButton");
    const installMessage = document.getElementById("installAppMessage");
    const chatPage = document.querySelector(".chat-page");
    const visualViewport = window.visualViewport;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isInstalled = window.matchMedia("(display-mode: standalone)").matches ||
        navigator.standalone === true;
    let deferredInstallPrompt = null;
    let onlineMessageTimeout;

    if (chatPage) {
        function updateChatViewportHeight() {
            const height = visualViewport?.height || window.innerHeight;
            document.documentElement.style.setProperty(
                "--chat-viewport-height",
                `${Math.round(height)}px`
            );
        }

        updateChatViewportHeight();
        window.addEventListener("resize", updateChatViewportHeight);
        visualViewport?.addEventListener("resize", updateChatViewportHeight);
    }

    if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("/service-worker.js")
            .catch((error) => {
                console.error("Não foi possível registrar o service worker:", error);
            });
    }

    function showNetworkStatus(message) {
        if (!networkStatus) {
            return;
        }
        networkStatus.textContent = message;
        networkStatus.hidden = false;
    }

    function updateNetworkStatus() {
        if (!navigator.onLine) {
            window.clearTimeout(onlineMessageTimeout);
            showNetworkStatus(
                "Sem conexão com a internet. O chat não está disponível até a conexão voltar."
            );
            return;
        }

        if (networkStatus && !networkStatus.hidden) {
            showNetworkStatus("Conexão restaurada. Reconectando ao chat...");
            window.clearTimeout(onlineMessageTimeout);
            onlineMessageTimeout = window.setTimeout(() => {
                networkStatus.hidden = true;
            }, 4000);
        }
    }

    window.addEventListener("offline", updateNetworkStatus);
    window.addEventListener("online", updateNetworkStatus);
    updateNetworkStatus();

    if (!installButton || isInstalled) {
        return;
    }

    window.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault();
        deferredInstallPrompt = event;
    });

    window.addEventListener("appinstalled", () => {
        installButton.hidden = true;
        if (installMessage) {
            installMessage.hidden = true;
        }
    });

    async function promptToInstall() {
        if (isIos) {
            if (installMessage) {
                installMessage.textContent =
                    "No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.";
                installMessage.hidden = false;
            }
            return;
        }

        if (!deferredInstallPrompt) {
            if (installMessage) {
                installMessage.textContent =
                    "Abra o menu do navegador e escolha “Instalar aplicativo” ou “Adicionar à tela inicial”.";
                installMessage.hidden = false;
            }
            return;
        }

        const installPrompt = deferredInstallPrompt;
        deferredInstallPrompt = null;
        await installPrompt.prompt();
        const { outcome } = await installPrompt.userChoice;

        if (outcome === "accepted") {
            installButton.hidden = true;
        }
    }

    installButton.addEventListener("click", () => {
        promptToInstall().catch((error) => {
            console.error("Não foi possível iniciar a instalação:", error);
        });
    });
});
