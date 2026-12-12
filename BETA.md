# Smart Deck 1.5.0-beta.1 para Windows x64

Use o artefato SmartDeck-Windows-x64 do último build bem-sucedido da branch develop/v1.5. Extraia o ZIP e instale o EXE em uma pasta própria. Encerre a estável pela bandeja antes de conectar as contas. A beta tem perfil próprio e exige login inicial. As quatro partições persistem entre aberturas da beta. Não copie cookies. O servidor pode expirar uma sessão.

## Roteiro de teste

1. Abra Contas, entre em uma conta e reinicie pelo menu da bandeja para verificar a sessão. Confira depois as demais contas sem ultrapassar quatro por pessoa e por rede. Em Configurações, ajuste a largura e altura da grade.
2. Escolha uma conta e deixe uma hunt rodar por mais de um minuto. Abra Configurações, Rotas, Medir a hunt atual. Informe a região como no mapa, em letras minúsculas. Registre ao menos duas hunts liberadas, incluindo a atual. Para Outland use outland. Revise o XP medido antes de salvar. Se o histórico for refeito pelo jogo, a medição pode contar linhas repetidas. Atualize a tabela ao mudar de time ou de bônus.
3. Para RMT, informe a chance efetiva de um drop e o preço líquido unitário em gemas. Para vários drops, some os valores líquidos por hora na última coluna. O modo híbrido normaliza os três indicadores pelos máximos cadastrados. Teste primeiro Analisar hunt. Ative Auto Hunt, salve e clique em Ativar para viajar. Confira o destino no painel Contas.
4. Para Prey, abra a primeira cartela já rolada e escolha o bônus e orçamento de Coins em Configurações. A regra termina ao atingir o alvo, esgotar o limite, pausar ou expirar em cinco minutos. Uma nova tentativa exige aumento de custo visível. A regra não compra cartelas nem usa diamantes.
5. O Mercado é experimental. A regra só pode confirmar uma ordem unitária já preparada com item, quantidade e total em gemas legíveis no diálogo. Não procura ofertas nem preenche anúncios. Mantenha as regras desligadas até validar o formato da tela real. Nenhum depósito ou saque é automatizado.
6. Beta auto verifica e baixa atualizações do canal beta ao iniciar e a cada seis horas. A instalação exige confirmação no botão de atualização. O canal depende de releases beta no GitHub, separadas dos artefatos do Actions.

Para testar o código, execute npm test com Node 22. O instalador não é assinado. Não desative proteções do Windows. Não publique diagnósticos brutos nem informações de contas nos issues.
