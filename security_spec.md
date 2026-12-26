# Especificação de Segurança Firestore — NEXUS AI BETA 0.1

## 1. Invariantes de Dados
1. Cada conversa (`/users/{userId}/conversations/{conversationId}`) pertence exclusivamente ao usuário autenticado com `request.auth.uid == userId` e `ownerId == request.auth.uid`.
2. Cada mensagem (`/users/{userId}/conversations/{conversationId}/messages/{messageId}`) herda o isolamento estrito do usuário e exige que a conversa pai exista e pertença ao mesmo usuário (`get(...)`).
3. Nenhuma imagem base64 bruta é persistida no Firestore; apenas metadados leves (`name`, `mimeType`, `width`, `height`, `sizeBytes`).
4. Carimbos de data/hora (`createdAt`, `updatedAt`) devem coincidir exatamente com `request.time`.
5. Operações de escrita exigem autenticação Google com e-mail verificado (`request.auth.token.email_verified == true`).
6. Todos os IDs de caminho e chaves `ownerId` validam o padrão `^[a-zA-Z0-9_\-]+$` e tamanho `<= 128`.
7. Atualizações em conversas permitem apenas os campos mutáveis previstos (`title`, `mode`, `hasImages`, `lastMessagePreview`, `messageCount`, `updatedAt`), mantendo `ownerId` e `createdAt` imutáveis.
8. Mensagens criadas são imutáveis (`allow update: if false`), permitindo apenas leitura pelo dono e exclusão em limpeza de conversa.

## 2. "Dirty Dozen" — 12 Payloads Adversariais
1. **Cross-user read**: Usuário B tenta ler `/users/USER_A/conversations/c1` → `PERMISSION_DENIED`.
2. **Owner spoofing create**: Usuário A cria conversa com `ownerId: "USER_B"` → `PERMISSION_DENIED`.
3. **Shadow field create**: Usuário A cria conversa com campo extra `isAdmin: true` → `PERMISSION_DENIED`.
4. **ID poisoning**: Usuário A tenta criar conversa com ID contendo caracteres inválidos (`bad$id`) ou `> 128` chars → `PERMISSION_DENIED`.
5. **Unverified email write**: Token com `email_verified: false` tenta criar conversa → `PERMISSION_DENIED`.
6. **Client-spoofed timestamp**: `createdAt` divergente de `request.time` → `PERMISSION_DENIED`.
7. **Oversized title**: `title` com 81+ caracteres (acima de `TITLE_MAX = 80`) → `PERMISSION_DENIED`.
8. **Invalid mode enum**: `mode: "admin_mode"` fora de `["chat", "smartsolve"]` → `PERMISSION_DENIED`.
9. **Immutable ownerId update**: Update tenta alterar `ownerId` ou `createdAt` → `PERMISSION_DENIED`.
10. **Shadow update**: Update inclui campo extra `role: "owner"` fora da allowlist → `PERMISSION_DENIED`.
11. **Orphan message create**: Mensagem criada para `conversationId` inexistente → `PERMISSION_DENIED`.
12. **Message tampering update**: Tentativa de editar mensagem já gravada (`role` ou `content`) → `PERMISSION_DENIED`.
