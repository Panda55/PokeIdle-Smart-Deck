# Smart Deck Mensal · operação comercial

## Situação

A edição mensal é separada da beta e da 1.4.1. O instalador de avaliação publicado como artefato de testes não é o produto pago. Não anuncie a beta como assinatura. As versões já distribuídas e o código público continuam acessíveis. A ativação online controla o instalador mensal oficial. Ela não impede alguém de compilar o código público por conta própria.

A oferta cobre um perfil de instalação Windows x64, com até quatro contas e suporte do vendedor. O uso simultâneo de quatro contas em mais de uma instalação pode violar as regras do jogo. A edição mensal inclui Auto Catch, rotas com dados cadastrados, estimativas de shiny e de rendimento, gestão das quatro janelas, recuperação visual e conferência de uma ordem aberta. Prey automático e ordens reais do Mercado continuam experimentais e fora da edição mensal. O produto não promete retorno financeiro, capturas ou disponibilidade do jogo.

## Preparar a venda

1. Confirme o uso comercial do nome e do material de divulgação. O produto é independente. A permissão para automação nos [termos do jogo](https://pokeidle.io/terms) não demonstra endosso comercial. Não inclua imagens ou conteúdo do jogo no anúncio sem os direitos necessários.
2. Defina o fornecedor, registro aplicável, endereço, suporte, contrato da assinatura, política de dados e procedimento para cancelamento, arrependimento, reembolso e transferência. Revise com o responsável pela loja antes de publicar. Consulte o [Decreto 7.962/2013](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/decreto/d7962.htm).
3. O conector implementado é Stripe Checkout. Crie em ambiente de testes um preço recorrente em BRL com uma cobrança por mês, sem teste gratuito e com valor positivo. Configure o portal do cliente para permitir cancelar a renovação ao fim do período e atualizar pagamentos. Não permita trocar para um preço que o servidor não reconhece.
4. Separe as bases, os volumes, o domínio e as credenciais de teste e produção. As chaves do provedor e o certificado do vendedor nunca devem entrar no repositório, no instalador, no chat ou em logs.

## Servidor

Use um host com Docker Compose e domínio HTTPS. Copie billing/config.example para um caminho privado fora do projeto. Restrinja a leitura ao operador. BILLING_ORIGIN recebe a origem externa, sem barra final nem caminho. STRIPE_PRICE_ID recebe o identificador do preço. STRIPE_SECRET_KEY fica somente no servidor. O valor exibido vem do provedor. Use BILLING_MODE=test antes de live. Preencha os textos e contatos reais do fornecedor. Preserve DB_PATH=/data/subscriptions.db no contêiner.

No host, defina DECK_ENV_FILE como caminho absoluto para o arquivo privado. Na raiz do projeto, execute:

```sh
docker compose -f billing/compose.yaml up -d --build
curl --fail http://127.0.0.1:8080/health
```

Coloque um proxy HTTPS na frente de 127.0.0.1:8080. Restrinja o tamanho das solicitações e a taxa por IP, principalmente em /api/start. Não registre cabeçalhos de autenticação. O serviço aceita uma réplica e usa um volume SQLite persistente. Monitore erros 5xx, espaço em disco e disponibilidade. Faça backup consistente do banco e teste a restauração. Não remova o volume ao atualizar.

O servidor não recebe cartão. Ele usa um identificador derivado de um segredo aleatório local, o ID de checkout e o ID de assinatura. O provedor recebe os dados de cobrança. Não há coleta de chat, inventário, senha ou cookies do jogo pelo serviço de assinatura. O operador define retenção e descarte de dados e trata pedidos de titulares.

## Compilar e homologar no Windows

Use Node 24 e uma cópia limpa da branch develop/v1.5. Execute no PowerShell:

```powershell
npm ci
npm test
npm run test:desktop
npm audit --omit=dev
node commercial.cjs --sandbox
node package-check.cjs dist-qa
```

Defina BILLING_ORIGIN no ambiente de compilação antes de executar o modo sandbox. Essa é a única informação do servidor incorporada ao aplicativo. O instalador de sandbox espera servidor em modo test. O modo --rehearsal usa um domínio inválido propositalmente e serve somente para conferir o pacote no CI.

Teste com duas instalações limpas e senhas de teste do provedor. Nenhum pagamento real é necessário. Confira todos os itens abaixo antes de iniciar a venda.

- [ ] Preço, fornecedor e termos visíveis antes de pagar. Checkout abre no navegador e o cliente pode desistir.
- [ ] A primeira verificação sem pagamento mantém o jogo fechado. Uma tentativa pendente abre a mesma sessão sem criar uma segunda assinatura.
- [ ] Pagamento aprovado em teste libera a instalação correta. Outro computador permanece bloqueado.
- [ ] No portal, simule falha, regularização, renovação e cancelamento com fim de período. Confirme a data limite no Deck após reabri-lo.
- [ ] Teste troca de computador, perda do servidor e recuperação do banco. A indisponibilidade não pode liberar uma nova assinatura.
- [ ] Faça uma sessão prolongada com as quatro contas reais permitidas. Confira memória, consumo de bolas, login, monitor apagado, pausa geral e recuperação da grade. Use uma conta por vez antes de estender o teste.
- [ ] Verifique os termos atuais e o fluxo de atendimento, exclusão de dados, cancelamento e reembolso. Confirme o que estará incluído no suporte mensal.

## Entrega

Com a homologação concluída, configure BILLING_MODE=live, preço e chave de produção no servidor isolado. No Windows de compilação defina BILLING_ORIGIN de produção e injete CSC_LINK e CSC_KEY_PASSWORD pelo gerenciador de segredos do assinador. O empacotamento comercial foi configurado para exigir assinatura do EXE. Essa é uma decisão de distribuição deste projeto.

```powershell
npm run build:pro
node package-check.cjs dist-individual
Get-ChildItem dist-individual/*.exe | Get-AuthenticodeSignature
Get-ChildItem dist-individual/*.exe | Get-FileHash -Algorithm SHA256
```

Confira se o status é Valid e se o editor é o esperado. Entregue o instalador mensal e o SHA256 pelo canal do vendedor. A versão mensal não baixa atualizações do canal público de betas. Para atualizar, use o novo instalador mensal sobre a instalação existente. A versão 1.4.1 e a beta usam outros perfis.

## Cobrança e suporte

O aplicativo consulta o servidor ao abrir, ao retomar e a cada 15 minutos durante a sessão. A autorização é obtida consultando diretamente a Stripe. Não há dependência de um evento de redirecionamento do navegador. Uma interrupção de rede durante o uso admite até uma hora após a última verificação válida, sem ultrapassar o fim do período pago. Em uma nova abertura é preciso conexão. Se o acesso não puder ser renovado, o Deck tenta pausar, salvar as sessões e encerrar.

Para suporte, solicite o diagnóstico local em Ajuda. Não peça senhas, perfis de navegador ou subscription.bin. Para transferir, verifique a titularidade do pagamento por canal seguro, confirme o ID de assinatura no provedor e peça o código em Troquei de computador na nova instalação. A transferência requer que a nova instalação ainda não tenha criado outra sessão de checkout. No host:

```sh
docker compose -f billing/compose.yaml exec billing node transfer.cjs ID_DA_ASSINATURA CODIGO_DA_NOVA_INSTALACAO
```

O cliente deve verificar a assinatura novamente. O dispositivo anterior perde acesso na próxima consulta. Não inicie nova cobrança para resolver um problema de ativação. Para estorno ou contestação, revise também o estado da assinatura no provedor. A validação consulta a assinatura e sua última fatura, não eventos independentes de chargeback ou reembolso.
