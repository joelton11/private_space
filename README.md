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