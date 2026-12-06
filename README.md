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

## Funcionamento

- Crie uma sala informando uma senha com 6 a 128 caracteres.
- Compartilhe o link e a senha separadamente.
- A sala permite até dois participantes simultâneos.
- Cada participante pode criar um cofre secreto com PIN próprio de 4 dígitos e compartilhar o PIN para outra pessoa acessar.
- Cofres aceitam fotos e vídeos; o chat também permite gravar, pré-visualizar, enviar ou cancelar áudios de voz.
- Mensagens e arquivos são temporários e removidos ao encerrar a conversa.
- Salas e mensagens são mantidas somente em memória RAM.
- Mensagens, figurinhas, respostas e conteúdo dos arquivos (incluindo os do cofre) são criptografados no navegador com AES-GCM antes de chegar ao servidor.

## Criptografia ponta a ponta

- Cada sala recebe uma chave aleatória de 256 bits no navegador. A chave vai no fragmento (`#key=...`) do link de convite, que não é enviado nas requisições HTTP. Compartilhe a senha da sala por outro canal; ela é usada para autenticação e o servidor a recebe.
- Para impedir a entrada com um link sem a chave correta, o servidor guarda apenas um compromisso SHA-256 da chave, não a chave em si.
- O servidor armazena mensagens como texto cifrado e arquivos como bytes cifrados. Ele ainda pode ver metadados, como código da sala, participantes, horários, atividade de digitação, quantidade e tamanho dos arquivos, além de dados de conexão.
- O PIN do cofre continua sendo verificado pelo servidor e funciona como controle de acesso da interface; ele não é a chave de criptografia.
- A proteção não cobre um dispositivo comprometido ou código JavaScript adulterado pelo servidor antes de chegar ao navegador. Também não há sigilo futuro: quem obtiver o link completo da sala tem a chave daquela sala.
- Salas de versões anteriores não têm chave E2EE. Após atualizar, crie uma nova sala.