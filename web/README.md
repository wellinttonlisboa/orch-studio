# Orch Studio (web)

O app de `orch serve`. React 19 + TypeScript, sem framework de estado: a aplicação expõe casos de uso e um store
observável, e a UI só chama os casos de uso.

```
src/
  domain/          regras puras: o card, as etapas, a decisão pendente, a árvore de arquivos
  application/     casos de uso (Studio), portas (StudioApi, LiveEvents) e o store
  infrastructure/  HTTP + SSE para o orch serve; schemas zod como camada anticorrupção
  ui/              shell, páginas e telas de cada etapa
  main.tsx         raiz de composição: escolhe os adaptadores
```

```bash
npm ci
npm run dev        # Vite na porta 5173 com proxy de /api → localhost:4317 (rode orch serve no backend)
npm run build      # gera scripts/orchstudio/interface/web (vai no pacote Python)
npm test           # testes de domínio (Vitest)
npm run typecheck
```
