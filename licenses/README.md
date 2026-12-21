# API de chaves do Smart Deck

Serviço independente para o site existente. Não processa pagamentos. O backend do site confirma a assinatura no provedor antes de emitir ou renovar. Nunca envie ADMIN_TOKEN ou KEY_SEED ao navegador ou ao Deck.

## Implantação

Use Node 24, uma instância e um volume SQLite persistente. Execute `node licenses/api.cjs` como usuário sem privilégios. Configure no ambiente privado do serviço

- ADMIN_TOKEN e KEY_SEED com dois valores independentes. Gere cada um com `openssl rand -hex 32`. Guarde a semente com o backup protegido do banco. Trocar a semente altera a recuperação das chaves.
- DB_PATH apontando para um arquivo exclusivo em diretório privado. Separe bancos e segredos de produção e teste.
- STORE_NAME, SUPPORT_EMAIL, BILLING_MODE (test ou live) e ACCOUNT_URL (URL HTTPS da área do assinante no site).
- Por padrão o serviço escuta em 127.0.0.1 na porta 8080. Publique apenas as rotas /api/status, /api/redeem e /api/manage por proxy HTTPS no domínio do site. Reserve /admin/ para a rede privada do backend. Limite requisições, desative cache e não registre cabeçalhos de autenticação, corpos ou respostas. GET /health serve para monitoramento interno.

Compile o Deck mensal com BILLING_ORIGIN igual à origem HTTPS de ACCOUNT_URL, sem caminho ou barra final. Consulte [o procedimento Windows](../COMERCIAL.md) para gerar o instalador sandbox ou assinado. Este serviço substitui o servidor Stripe nessa origem. Não direcione clientes Stripe existentes para ele sem migrar as assinaturas. A beta gratuita não pede chave.

## Backend do site

POST JSON com Authorization Bearer seguido do ADMIN_TOKEN. Use como id uma referência opaca e estável da assinatura, até 96 caracteres alfanuméricos, hífen ou sublinhado. until é o fim do período pago em milissegundos Unix, no futuro e até 370 dias. Use a data informada pelo provedor.

```js
async function emitir(id, until) {
  const r = await fetch('http://127.0.0.1:8080/admin/issue', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: {Authorization: 'Bearer ' + process.env.ADMIN_TOKEN, 'Content-Type': 'application/json'},
    body: JSON.stringify({id, until})
  })
  if (!r.ok) throw Error('Falha de emissão ' + r.status)
  return r.json()
}
```

- /admin/issue recebe id e until. Retorna id, key, version e until. Repetir recupera a chave atual sem estender o prazo. Mostre a chave somente na área autenticada do titular. Obtenha id e prazo no backend, nunca do formulário do comprador.
- /admin/renew recebe id e until após nova confirmação. Mantém a chave e só amplia o prazo. Se cancelar a renovação, deixe vencer.
- /admin/rotate recebe id e version atual após verificar o titular na troca de PC. Devolve uma chave nova, libera o vínculo e invalida a anterior. Em caso de resposta perdida recupere com issue.
- /admin/revoke recebe id e encerra definitivamente essa licença. Use para estorno confirmado conforme sua política. Uma nova venda requer outro id.
- 400 indica entrada inválida, 401 autenticação inválida, 404 rota ou licença ausente, 409 conflito e 503 falha temporária. Valide assinatura, ordem e duplicidade dos eventos de pagamento no site antes de chamar a API.

## Deck

O cliente usa um segredo aleatório local protegido pelo sistema como Bearer. /api/redeem recebe key e live (booleano). A primeira ativação vincula a chave a um perfil de instalação. /api/status consulta o vínculo sem reenviar a chave. Só state active com until futuro libera o aplicativo. /api/manage abre a área do assinante. A verificação ocorre ao iniciar e periodicamente em uso, normalmente a cada 15 minutos. Em falha de rede a tolerância existente vai até uma hora da última validação, limitada ao vencimento. Revogação é percebida na próxima consulta bem-sucedida. O vínculo não é identificação física do computador.

Execute `node --test licenses.test.js subscription.test.js billing.test.js` na raiz. Antes da produção valide o fluxo completo com o site de homologação e duas instalações Windows isoladas.
