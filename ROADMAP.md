# Smart Deck v1.3

## Desenvolvimento
- Integrar electron-updater com GitHub Releases.
- Compilar Windows x64 via GitHub Actions e validar artefatos NSIS e latest.yml.
- Melhorar watchdog, reconexão e Auto Hunt respeitando cooldown.
- Separar interface do motor de automação.
- Medir CPU, RAM e eficiência minimizada (meta: 50%).
- Preservar identificador, diretório de dados e partições persistentes.
- Revisar dependências, gerar lockfile e verificar regras do jogo.

## Critérios de lançamento
- Testar quatro contas no Windows, inclusive login Google e reinicialização.
- Testar atualização entre duas versões instaladas.
- Não publicar cookies, tokens, cache ou dados de usuários.
- Validar instalador e metadados antes de publicar uma release estável.
