# Anthropic Private Chat

Aplicação de chat privado temporário para até duas pessoas, construída com Express e Socket.IO.

## Requisitos

- Node.js 18 ou superior

## Instalação

```powershell
npm install
Copy-Item .env.example .env
npm start
```

A aplicação ficará disponível em `http://localhost:3000`.

## Aplicativo instalável (PWA)

Em navegadores compatíveis, use **Instalar aplicativo** na página inicial ou a opção de instalação do navegador. No iPhone/iPad, abra o site no Safari, toque em **Compartilhar** e selecione **Adicionar à Tela de Início**. O app inclui ícones PNG de 192×192 e 512×512 para Android e um ícone de 180×180 para iOS.

O PWA exige HTTPS em produção (localhost é permitido para desenvolvimento). Sem conexão, o aplicativo mostra uma página de aviso; conversas, mensagens e arquivos não ficam disponíveis offline. O cache contém somente a página offline e recursos estáticos da interface — nunca APIs, Socket.IO, mensagens, arquivos ou chaves de criptografia.

Para habilitar o chat exclusivo, configure `EXCLUSIVE_CHAT_PASSWORD` no arquivo `.env` com uma senha forte (6 a 128 caracteres). Não use nem publique essa senha em `.env.example` ou no repositório. O chat exclusivo mantém a mesma sala entre desconexões, mas seu conteúdo é apagado quando o servidor reinicia.

Para notificações no celular, configure um par VAPID em `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY`. Você pode gerar o par com `node -e "console.log(require('web-push').generateVAPIDKeys())"`. Depois, abra o chat exclusivo no PWA do aparelho que deve receber o aviso e toque em **Ativar notificações**. Ao entrar na mesma sala em outro aparelho, use **Me chamar** para enviar o alerta.

## Desenvolvimento

```powershell
npm run dev
```

## Testes

```powershell
npm test
```

## Variáveis de ambiente

- `PORT`: porta HTTP do servidor. O padrão é `3000`.
- `EXCLUSIVE_CHAT_PASSWORD`: senha fixa (6 a 128 caracteres) para acessar o chat exclusivo. Configure um valor forte no `.env` local ou nos segredos do serviço de hospedagem; nunca coloque a senha no repositório.
- `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY`: par de chaves para notificações Web Push no chat exclusivo.
- `VAPID_SUBJECT`: contato usado pelo protocolo VAPID; use `mailto:...` ou uma URL.

## Funcionamento

- Crie uma sala informando uma senha com 6 a 128 caracteres.
- Compartilhe o link e a senha separadamente.
- A sala permite até dois participantes simultâneos.
- Cada participante pode criar um cofre secreto com PIN próprio de 4 dígitos e compartilhar o PIN para outra pessoa acessar.
- Cofres aceitam envio de várias fotos e vídeos (JPEG, PNG, WebP, GIF, MP4 e WebM), até 250 MB por arquivo e sem limite de quantidade configurado; o chat também permite gravar, pré-visualizar, enviar ou cancelar áudios de voz.
- Nas salas comuns, mensagens e arquivos são removidos quando o criador encerra a conversa.
- O chat exclusivo permanece disponível entre desconexões enquanto o servidor estiver ligado; suas mensagens e arquivos ficam em memória/armazenamento temporário e são apagados ao reiniciar o servidor.
- Mensagens, figurinhas, respostas e conteúdo dos arquivos (incluindo os do cofre) são criptografados no navegador com AES-GCM antes de chegar ao servidor.

## Criptografia ponta a ponta

- Cada sala recebe uma chave aleatória de 256 bits no navegador. A chave vai no fragmento (`#key=...`) do link de convite, que não é enviado nas requisições HTTP. Compartilhe a senha da sala por outro canal; ela é usada para autenticação e o servidor a recebe.
- Para impedir a entrada com um link sem a chave correta, o servidor guarda apenas um compromisso SHA-256 da chave, não a chave em si.
- O servidor armazena mensagens como texto cifrado e arquivos como bytes cifrados. Ele ainda pode ver metadados, como código da sala, participantes, horários, atividade de digitação, quantidade e tamanho dos arquivos, além de dados de conexão.
- O PIN do cofre continua sendo verificado pelo servidor e funciona como controle de acesso da interface; ele não é a chave de criptografia.
- A proteção não cobre um dispositivo comprometido ou código JavaScript adulterado pelo servidor antes de chegar ao navegador. Também não há sigilo futuro: quem obtiver o link completo da sala tem a chave daquela sala.
- Salas de versões anteriores não têm chave E2EE. Após atualizar, crie uma nova sala.