# Smart Deck

Gerenciador independente de até quatro contas de PokeIdle no Windows x64. Esta branch prepara a versão 1.5.0-beta.35. A estável 1.4.1 permanece separada.

## Escolha a edição

| Função | Beta pública | Smart Deck Mensal |
| --- | --- | --- |
| Perfil | Quatro sessões da beta | Quatro sessões em perfil comercial separado |
| Acesso | Sem cobrança | Consulta ao servidor da assinatura ao abrir |
| Auto Catch e fila rápida | Sim | Sim |
| Rotas | Requer rendimentos cadastrados | Requer rendimentos cadastrados |
| Cálculo de shiny e retorno estimado | Sim | Sim |
| Prey e Mercado | Regras experimentais | Conferência de ordem em leitura |
| Entrega de atualizações | Canal beta do GitHub | Instalador do vendedor |

A edição mensal está em homologação. A publicação do código não abre uma loja e não significa que exista uma assinatura à venda. A pasta billing contém o serviço de autorização. Nenhuma credencial do operador integra esta distribuição.

## Uso e operação

- [Guia da beta](BETA.md)
- [Preparação da loja, cobrança, implantação e suporte](COMERCIAL.md)
- [Regras do jogo](https://pokeidle.io/terms)

## Verificação local

Em Windows x64 com Node 24, use npm ci, npm test e npm run test:desktop. O último comando usa um perfil temporário, quatro telas locais e um provedor simulado. Não requer login no jogo ou cartão. Use npm run build para a beta. O botão de pausa geral deve confirmar cada conta que respondeu.

O fluxo de integração gera o instalador da beta para avaliação. Testa a montagem do pacote mensal com um domínio inválido e sem segredos. Não publica versões nem envia cobranças.
