# Smart Deck no site existente

O painel local demonstra o fluxo após o checkout. Ele não recebe pagamentos. Nunca publique painel.cjs, o servidor de demonstração ou o banco. O laboratório aceita referências escolhidas pelo operador para simular diferentes assinantes.

## 1. Serviço privado

Use a versão de api.cjs deste pacote. Ela acrescenta POST /admin/detail e /admin/list à API da branch feature/deck-keys. A primeira consulta por id, a segunda pagina por offset de 100 em 100, sem devolver chaves. Teste primeiro com banco e credenciais de homologação separados. Faça backup antes de trocar de versão. Preserve KEY_SEED, ambiente e banco ao atualizar a mesma instalação.

No pacote do GitHub a API fica na pasta licenses, acima de lab. No ZIP, todos os arquivos ficam juntos. Em Node 24, defina no ambiente do servidor ADMIN_TOKEN e KEY_SEED independentes (32 bytes aleatórios em hexadecimal cada), DB_PATH em volume privado persistente, STORE_NAME, SUPPORT_EMAIL, ACCOUNT_URL HTTPS na origem do Deck e BILLING_MODE=test. Inicie com node api.cjs. O padrão é 127.0.0.1:8080. Restrinja /admin/* ao backend. Para o Deck, encaminhe somente /api/redeem, /api/status e /api/manage por HTTPS. Limite tentativas e desative logs de chaves, cabeçalhos e corpos. Use uma instância do serviço com SQLite. Valide backup e restauração.

## 2. Backend do site em Node com Express

Copie site.cjs para o backend. Adapte os nomes de login, banco e sessão do exemplo. Use a sessão validada para buscar o dono da assinatura. Bloqueie CORS nessa rota e use a proteção CSRF do site.

```js
const deck = require('./site.cjs').connect('http://127.0.0.1:8080', process.env.ADMIN_TOKEN)
app.post('/minha-licenca', exigirLogin, deck.account(async req => {
  const assinatura = await buscarAssinaturaDoUsuario(req.session.userId)
  return assinatura?.deckId
}))
```

Nunca use id informado pelo navegador. Cada assinatura deve ter um deckId opaco único e estável, de até 96 letras ASCII, números, traços ou sublinhados. Não use e-mail. A rota responde exclusivamente com o estado, o vínculo e a validade. A chave só é entregue por solicitação explícita do titular com licença válida. Não envie ADMIN_TOKEN ou KEY_SEED ao cliente.

## 3. Área do assinante

Hospede somente conta.css e conta.js como arquivos públicos. Inclua no template autenticado

```html
<link rel="stylesheet" href="/conta.css">
<div id="licenca-deck"></div>
<script src="/conta.js"></script>
<script src="/iniciar-conta.js"></script>
```

Em iniciar-conta.js use `window.smartDeckConta(document.getElementById('licenca-deck'))`. Em aplicativos SPA remova o componente ao sair da conta e recrie ao entrar. O componente faz POST na mesma origem, exige contexto seguro para copiar e oculta a chave revelada após 20 segundos.

## 4. Pagamento

No backend, valide assinatura e origem do webhook com o SDK do provedor. Consulte a assinatura atual no provedor e confira comprador, produto, plano, moeda, valor e pagamento confirmado. Registre o evento de forma idempotente e serialize alterações por assinatura. Não confie no redirecionamento do checkout. Após confirmar a compra ou renovação, execute

```js
await deck.paid(assinatura.deckId, fimDoPeriodoPagoEmMilissegundos)
```

Repetir a mesma data não acumula dias. Cancelamento da próxima renovação deixa o período pago expirar. Para revogação definitiva aprovada pelo operador use `await deck.admin('revoke',{id:assinatura.deckId})`. Para transferência, confirme a identidade do titular e envie a versão corrente em `deck.admin('rotate',{id,version})`. Nunca exponha um proxy administrativo genérico.

## 5. Homologação

Verifique o isolamento entre dois usuários autenticados, acesso sem login, repetição de eventos, estorno, troca de computador, expiração e reativação com o instalador mensal de teste. O painel usa perfis simulados. A integração com o provedor, sessão, hospedagem e o instalador final dependem do ambiente do site.
