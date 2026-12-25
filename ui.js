const $=id=>document.getElementById(id);let page='game',seq=0;const fields=[['capture','Auto Catch ao abrir'],['wave','Fila rápida · Spawn'],['cd','Intervalo normal (s)',0.5,60],['cl','Tentativas por alvo',1,10],['sh','Pausar ao shiny'],['be','Pausar se o estoque de Beast diminuir'],['exclusive','Regra antiga desativada'],['auto','Auto Hunt'],['interval','Recalcular (s)',60,3600],['gain','Ganho mínimo (%)',0,100],['retry','Cooldown (s)',3,60],['max','Máximo de cliques',1,24]];const msg=s=>$('message').textContent=s;const idx=()=>Number($('account').value);function button(t,f){const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=()=>Promise.resolve().then(f).catch(e=>msg(e.message));return b}for(const [i,[id,label,min,max]] of fields.entries()){const l=document.createElement('label');l.className='field';l.textContent=label;const e=document.createElement('input');e.id=id;e.type=min===undefined?'checkbox':'number';if(min!==undefined){if(id==='cd')e.step='0.1';e.min=min;e.max=max;e.required=true}if(id==='exclusive')l.hidden=true;l.append(e);$(i<7?'captureFields':'huntFields').append(l)}function values(){return Object.fromEntries(fields.map(([id])=>[id,$(id).type==='checkbox'?$(id).checked:Number($(id).value)]))}async function read(){const n=++seq,i=idx();$('form').hidden=true;$('actions').hidden=true;try{const r=await deck.command(i,'read');if(n!==seq)return;for(const [id,v] of Object.entries(r.settings)){if($(id).type==='checkbox')$(id).checked=v;else $(id).value=v}$('status').textContent=[r.status,r.current,r.best,r.counts].join('\n');$('log').textContent=r.log;$('form').hidden=false;$('actions').hidden=false;msg('Configurações da conta '+(i+1))}catch(e){if(n===seq)msg(e.message)}}
let compact=localStorage.getItem('deck.compact')==='1',destination='game'
function paintRail(){
  document.body.classList.toggle('compact',compact)
  $('collapse').setAttribute('aria-expanded',String(!compact))
  $('collapse').title=compact?'Expandir menu':'Recolher menu'
  $('collapse').setAttribute('aria-label',$('collapse').title)
}
paintRail()
$('collapse').onclick=async()=>{
  compact=!compact
  paintRail()
  localStorage.setItem('deck.compact',compact?'1':'0')
  await deck.layout(page,Number($('focus').value),compact)
}
let huntRequest=0,changingHunt=false
function paintHunt(on,text){
  const b=$('huntSwitch')
  b.dataset.running=String(on)
  b.textContent=on?'■ Parar Hunt':'▶ Iniciar Hunt'
  b.disabled=changingHunt
  $('huntState').textContent=text
  $('huntState').title=text
}
let readingHunt=0
async function refreshQuickHunt(reset=false){
  if(readingHunt&&!reset)return
  if(changingHunt||page!=='game'||(!reset&&document.hidden))return
  const i=Number($('huntAccount').value),request=++huntRequest
  if(reset){$('huntSwitch').disabled=true;$('huntState').textContent='Consultando conta…'}
  readingHunt=request
  let x
  try{x=await deck.farmSnapshot(i)}catch{x=null}
  finally{if(readingHunt===request)readingHunt=0}
  if(request!==huntRequest||page!=='game'||changingHunt||i!==Number($('huntAccount').value))return
  if(!x){$('huntSwitch').disabled=true;$('huntState').textContent='Aguardando jogo';return}
  paintHunt(x.hunting,x.hunting||x.recommendation?.startsWith('Busca interrompida')?x.recommendation:'XP · '+(x.hunt||'Entre em uma hunt'))
}
$('huntAccount').onchange=()=>refreshQuickHunt(true)
$('huntSwitch').onclick=async()=>{
  if(changingHunt)return
  const i=Number($('huntAccount').value),on=$('huntSwitch').dataset.running==='true'
  changingHunt=true
  huntRequest++
  $('huntSwitch').disabled=$('huntAccount').disabled=true
  try{
    await deck.strategy(i,on?'huntStop':'huntStart')
    paintHunt(!on,'Conferindo estado da Hunt…')
  }catch(e){paintHunt(on,e.message)}
  finally{
    changingHunt=false
    $('huntAccount').disabled=$('huntSwitch').disabled=false
    await refreshQuickHunt(true)
  }
}
setInterval(()=>refreshQuickHunt(),2500)
async function go(key,f=Number($('focus').value)){
  const p=['opt','stats'].includes(key)?'settings':key
  const changed=page!==p
  destination=key
  $('quickHunt').hidden=p!=='game'
  if(f>=0)$('huntAccount').value=String(f)
  page=p
  if(p==='game')refreshQuickHunt(true)
  msg('')
  $('focus').value=String(f)
  await deck.layout(p,f,compact)
  if(destination!==key)return
  $('content').hidden=p==='game'
  for(const id of ['accounts','help','settings'])$(id).hidden=p!==id
  document.querySelectorAll('[data-page]').forEach(b=>{
    const active=b.dataset.page===key
    b.classList.toggle('selected',active)
    if(active){
      b.setAttribute('aria-current','page')
      $('title').textContent=$('where').textContent=b.title
    }else b.removeAttribute('aria-current')
  })
  if(key==='opt')$('dividers').querySelector('summary').after($('viewTools'))
  else $('visualBar').append($('viewTools'))
  $('content').scrollTop=0
  if(p==='settings'){
    sections.hidden=key!=='settings'
    Array.from(sections.children).forEach((el,i)=>el.hidden=i>=4)
    showSection(key==='stats'?5:key==='opt'?4:0)
    if(key==='opt')displayUsage()
    if(key==='stats')refreshFarm()
    if(changed){await read();loadPlan()}
  }else if(p==='accounts')dashboard()
}
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>go(b.dataset.page).catch(e=>msg(e.message)));$('focus').onchange=()=>go('game').catch(e=>msg(e.message));$('account').onchange=read;$('refresh').onclick=read;$('form').onsubmit=async e=>{e.preventDefault();try{await deck.command(idx(),'save',values());await read()}catch(e){msg(e.message)}};$('all').onclick=async()=>{if(!$('form').reportValidity()||!confirm('Aplicar estas configurações às quatro contas?'))return;const s=values(),results=await Promise.allSettled([0,1,2,3].map(i=>deck.command(i,'save',s)));msg(results.map((r,i)=>`Conta ${i+1}: ${r.status==='fulfilled'?'salva':r.reason.message}`).join(' | '))};for(const [a,t] of [['start','Ativar automações'],['stop','Pausar tudo'],['scan','Analisar hunt']])$('actions').append(button(t,async()=>{await deck.command(idx(),a);await read()}));for(let i=0;i<4;i++){const a=document.createElement('article'),h=document.createElement('h2'),p=document.createElement('p');h.textContent='Conta '+(i+1);p.textContent='Sessão independente. Use o botão Google do próprio jogo. Se o Google bloquear o navegador incorporado, o login não poderá ser concluído aqui.';h.id='name'+i;const name=document.createElement('input');name.maxLength=40;name.id='rename'+i;name.placeholder='Nome da conta';const health=document.createElement('p');health.id='health'+i;const edit=document.createElement('details'),summary=document.createElement('summary')
summary.textContent='Editar nome e ajuda de login'
edit.append(summary,p,name,button('Salvar nome',async()=>{prefs.names[i]=name.value.trim()||'Conta '+(i+1);await deck.preferences(prefs);applyPrefs();edit.open=false}));a.append(h,health,button('Abrir jogo / login',()=>go('game',i)),button('Farm Automático',()=>{$('account').value=i;return go('settings')}),button('Recarregar',()=>deck.reload(i)),edit);$('accounts').append(a)}go('game').catch(e=>msg(e.message));

let prefs={names:['Conta 1','Conta 2','Conta 3','Conta 4'],theme:'dark'};function applyPrefs(){$('updateChannel').value=prefs.channel||'stable';document.body.classList.toggle('light',prefs.theme==='light');prefs.names.forEach((n,i)=>{$('name'+i).textContent=n;$('rename'+i).value=n;$('account').options[i].textContent=n;$('focus').options[i+1].textContent=n})}deck.prefs().then(x=>{prefs=x;applyPrefs()}).catch(e=>msg(e.message));$('appearance').onclick=async()=>{try{prefs.theme=prefs.theme==='dark'?'light':'dark';await deck.preferences(prefs);applyPrefs()}catch(e){msg(e.message)}};async function healthRefresh(){try{const h=await deck.health();h.forEach((x,i)=>{$('health'+i).textContent=[x.state,x.event].filter(Boolean).join(' · ')})}catch{}}setInterval(()=>{if(page==='accounts')healthRefresh()},5000);healthRefresh();

$('updateCheck').onclick=async()=>{try{const d=await deck.updateCheck();if(d.ready){if(confirm('Instalar a atualização beta e reiniciar?'))await deck.updateInstall()}else alert(d.status)}catch(e){msg(e.message)}};

let visualPrefs={mode:'grid',gap:8,zoom:[70,70,70,70],auto:true};function syncVisual(){syncSplits();if($('perfMode'))$('perfMode').value=visualPrefs.performance||'balanced';$('visualMode').value=visualPrefs.mode;$('visualGap').value=visualPrefs.gap;$('visualAuto').checked=visualPrefs.auto;$('visualZoom').value=visualPrefs.zoom[Math.max(0,Number($('visualAccount').value))];$('visualZoom').disabled=visualPrefs.auto}async function saveVisual(){try{visualPrefs=await deck.visual(visualPrefs);syncVisual()}catch(e){msg(e.message)}}deck.prefs().then(x=>{if(x.visual)visualPrefs=x.visual;syncVisual()});$('visualMode').onchange=()=>{visualPrefs.mode=$('visualMode').value;saveVisual()};$('visualGap').onchange=()=>{visualPrefs.gap=Number($('visualGap').value);saveVisual()};$('visualAuto').onchange=()=>{visualPrefs.auto=$('visualAuto').checked;saveVisual()};$('visualAccount').onchange=syncVisual;$('visualZoom').onchange=()=>{const i=Number($('visualAccount').value),z=Number($('visualZoom').value);if(i<0)visualPrefs.zoom.fill(z);else visualPrefs.zoom[i]=z;saveVisual()};$('visualReset').onclick=()=>{visualPrefs={mode:'grid',gap:8,zoom:[70,70,70,70],auto:true};saveVisual()};$('visualFull').onclick=()=>deck.fullscreen().catch(e=>msg(e.message));

$('updateChannel').onchange=async()=>{try{prefs.channel=$('updateChannel').value;prefs=await deck.preferences(prefs);applyPrefs()}catch(e){alert(e.message)}};

const farmPanel=document.createElement('article');const farmTitle=document.createElement('h2');farmTitle.textContent='Telemetria de farm';const farmText=document.createElement('pre');farmPanel.append(farmTitle,farmText);$('settings').append(farmPanel);
const overview=document.createElement('section')
overview.id='farmOverview'
overview.innerHTML=`<h2>Rendimento das quatro contas</h2>
<div id="farmMetrics"></div><div id="farmRows"></div>
<p id="farmCoverage"></p><small>Os totais somam as sessões disponíveis. Cada conta começa do zero quando a tela do jogo é recarregada. O ritmo usa até 5 minutos de combate.</small>`
farmPanel.prepend(overview)
const ranking=document.createElement('section')
ranking.id='huntRanking'
ranking.innerHTML=`<h2>Melhores Hunts</h2><p id="rankCaption"></p>
<div class="bar" role="group" aria-label="Ordenar medições">
<button id="rankXP" aria-pressed="true">XP por hora</button>
<button id="rankKills" aria-pressed="false">Abates por hora</button></div>
<ol id="rankList"></ol><p id="rankEmpty">Aguardando medições.</p>`
farmPanel.append(ranking)
let rankBy='xp',rankSeq=0,rankRows=[],rankKey=''
function drawRanking(){
  const key=JSON.stringify([idx(),prefs.names[idx()],rankBy,rankRows.map(r=>[r.name,r.level,r.xp,r.kills])])
  if(key===rankKey)return
  rankKey=key
  $('rankCaption').textContent=prefs.names[idx()]+' · Últimos 30 min · até 5 mapas medidos'
  $('rankXP').setAttribute('aria-pressed',String(rankBy==='xp'))
  $('rankKills').setAttribute('aria-pressed',String(rankBy==='kills'))
  $('rankEmpty').hidden=rankRows.length>0
  const sorted=[...rankRows].sort((a,b)=>b[rankBy]-a[rankBy]).slice(0,5)
  $('rankList').replaceChildren(...sorted.map((r,n)=>{
    const li=document.createElement('li'),title=document.createElement('strong'),details=document.createElement('span')
    title.textContent=(n+1)+' · '+r.name+' Nv '+r.level
    details.textContent=r.xp.toLocaleString('pt-BR')+' XP/h · '+r.kills.toLocaleString('pt-BR')+' abates/h · '+(3600/r.kills).toFixed(1)+' s/abate'
    li.append(title,details)
    return li
  }))
}
$('rankXP').onclick=()=>{rankBy='xp';drawRanking()}
$('rankKills').onclick=()=>{rankBy='kills';drawRanking()}
$('account').addEventListener('change',()=>{rankSeq++;rankRows=[];drawRanking()})
async function readRanking(i){
  const seq=++rankSeq
  try{
    const rows=await deck.strategy(i,'ranking')
    if(seq!==rankSeq||i!==idx()||destination!=='stats')return
    rankRows=rows.filter(r=>r.kills>0&&Number.isFinite(r.xp))
    $('rankEmpty').textContent='Aguardando medições. Mantenha uma Hunt por ao menos 60 segundos e 3 abates.'
    drawRanking()
  }catch{if(seq===rankSeq&&i===idx()){rankRows=[];drawRanking();$('rankEmpty').textContent='Histórico indisponível'}}
}
farmTitle.textContent='Detalhes da conta selecionada'
function updateLabel(node,value){
  if(node.textContent!==value)node.textContent=value
}
function showFarmOverview(rows){
  const t=farmTotals(rows),fmt=n=>n.toLocaleString('pt-BR')
  const tiles=[['XP Pokémon',t.sessionXP],['XP treinador',t.sessionTrainer],['Abates',t.sessionKills],['XP Pokémon/h',t.measured?t.xp:null]]
  const metrics=$('farmMetrics'),list=$('farmRows')
  tiles.forEach(([label,value],i)=>{
    let cell=metrics.children[i]
    if(!cell){
      cell=document.createElement('div')
      const title=document.createElement('small')
      title.textContent=label
      cell.append(title,document.createElement('b'))
      metrics.append(cell)
    }
    updateLabel(cell.lastElementChild,value===null||!t.online?'—':fmt(value))
  })
  const peak=Math.max(1,...rows.map(x=>x?.xp||0))
  rows.forEach((x,i)=>{
    let row=list.children[i]
    if(!row){
      row=document.createElement('div')
      row.append(document.createElement('b'),document.createElement('progress'),document.createElement('span'))
      list.append(row)
    }
    const [title,bar,detail]=row.children
    updateLabel(title,prefs.names[i]+' · '+(x?x.hunt||'Sem hunt':'Sem dados'))
    if(bar.max!==peak)bar.max=peak
    const xp=x?.xp||0
    if(!bar.hasAttribute('value')||bar.value!==xp)bar.value=xp
    const label='XP por hora de '+prefs.names[i]+' em relação ao maior ritmo'
    if(bar.getAttribute('aria-label')!==label)bar.setAttribute('aria-label',label)
    updateLabel(detail,x?(x.kills?fmt(x.xp)+' XP/h · '+fmt(x.kills)+' abates/h':'Medindo ritmo')+
      ' · '+fmt(x.sessionXP)+' XP Pokémon · '+fmt(x.sessionKills)+' abates na sessão':'—')
  })
  $('farmCoverage').textContent=t.online+'/4 contas com dados · '+t.measured+' com ritmo calculado · '+(t.measured?fmt(t.kills):'—')+' abates/h · '+new Date().toLocaleTimeString('pt-BR')
}
let farmReading=false;
async function refreshFarm(){if(page!=='settings'||destination==='opt'||farmReading||document.hidden)return
  farmReading=true
  const i=idx()
  try{
    const rows=destination==='stats'?await Promise.all([0,1,2,3].map(n=>deck.farmSnapshot(n).catch(()=>null))):null
    if(rows&&destination==='stats'){showFarmOverview(rows);void readRanking(i)}
    const x=rows?rows[i]:await deck.farmSnapshot(i)
    if(i!==idx()||page!=='settings')return;$('huntNote').textContent=x?.recommendation||'';farmText.textContent=x?['Hunt: '+x.hunt,'Estado: '+(captureStates[x.reason]||'Aguardando'),rateSummary(x),'Cliques de captura: '+x.captureClicks,'Tentativas com Beast: '+x.beastClicks,'Anúncios shiny: '+x.shinyAnnouncements,'Viagens confirmadas: '+x.confirmedTrips].join('\n'):'Telemetria indisponível';}catch(e){farmText.textContent='Telemetria indisponível';}finally{farmReading=false}}
setInterval(refreshFarm,3000);$('account').addEventListener('change',()=>{farmText.textContent='Aguardando dados da conta';refreshFarm()});

const planPanel=document.createElement('article')
planPanel.id='plan'
planPanel.innerHTML=`
<details open><summary>Rotas e rendimentos</summary>
<p>O Deck usa o ranking do /hunt se o painel estiver visível para o Pokémon e nível atuais. Sem o painel, estima XP pelos tipos de golpe e pelo ritmo observado. Após 60 segundos e pelo menos 3 abates, compara as opções da região sem visitar cada mapa. Faz no máximo uma viagem por busca, com ganho previsto de pelo menos 10% ou o mínimo configurado, se maior. Pare e reinicie para recalcular. A busca ativa as automações desta conta, incluindo a captura se habilitada.</p>
<div class="bar"><button id="discover">Iniciar busca automática de XP</button><button id="haltHunt">Pausar tudo nesta conta</button></div>
<output id="huntNote"></output>
<details><summary>Outros objetivos e rotas manuais</summary>
<p>Uma hunt liberada por linha, incluindo a atual. Use os rendimentos horários medidos para seu time. O híbrido dá peso igual a cada indicador em relação ao melhor valor cadastrado.</p>
<label>Objetivo <select id="goal"><option value="smart">XP automático sem cadastro</option><option value="xp">XP</option><option value="shiny">Shiny</option><option value="outland">Outland · RMT líquido</option><option value="hybrid">Híbrido</option></select></label>
<label><input type="checkbox" id="learn"> Usar XP medido no Auto Hunt (objetivo XP)</label>
<p>Visite duas rotas salvas nesta conta. O Deck compara o XP/h do Pokémon nos últimos 5 minutos de cada visita. As medições valem por 30 minutos nesta sessão. Para viajar, ative o Auto Hunt. Ao trocar de time ou bônus, recarregue a conta para reiniciar as medições.</p>
<p>Região; espécie; nível da hunt; XP/h; shinies esperados/h; gemas líquidas/h</p>
<details><summary>Medir a hunt atual e estimar o retorno de um drop</summary>
<p>Observe a mesma hunt por pelo menos um minuto e três abates. O cálculo usa o XP do Pokémon nas novas linhas de combate. Confira a região antes de incluir a rota.</p>
<div class="bar"><input id="region" placeholder="Região, ex. kanto"><button id="measure">Ler XP e abates</button></div>
<output id="rates"></output>
<div class="bar">
<label>Abates/h <input type="number" min="0" id="kills"></label>
<label>Drop efetivo (%) <input type="number" min="0" max="100" id="drop" value="0"></label>
<label>Gemas líquidas por drop <input type="number" min="0" id="net" value="0"></label>
<label>Shinies esperados/h <input type="number" min="0" id="expected" value="0"></label>
<button id="include">Incluir medição</button></div></details>
<textarea id="routes" rows="5" placeholder="kanto;Charmander;20;300000;0,04;0&#10;outland;Ancient Dragonair;150;250000;0,03;2"></textarea>
<button id="savePlan">Salvar rotas nesta conta</button>
</details><output id="planMsg"></output>
</details><details open><summary>Shiny Tracker</summary>
<p>Abra os números da sessão no jogo para ler os shinies da conta. Os cliques do Deck desde o carregamento podem incluir tentativas rejeitadas ou espécies sem shiny.</p>
<button id="readTracker">Atualizar conta</button><p id="sessionData"></p>
<h3>Simular lançamentos elegíveis</h3>
<div class="bar"><label>1 em <input id="den" value="24000" type="number" min="1"></label><label>Tentativas <input value="100" id="tries" type="number" min="0"></label></div>
<div class="bar"><button id="dexRead">Ler Pokédex aberta</button><select id="dexBalls" aria-label="Bola da Pokédex"><option value="">Bola manual</option></select>
<label>Captura (%) <input type="number" min="0" max="100" id="catchPct" step="any" placeholder="%"></label>
<label><input type="checkbox" id="lure"> Isca ×2</label></div>
<output id="dexInfo"></output><p>Encontrar ao menos um shiny · <output id="chance"></output></p><output id="joint"></output>
<label>Lançamentos elegíveis/h <input id="pace" type="number" min="1" placeholder="Opcional"></label>
<p id="timing"></p><div id="compareBalls"></div>
<p>Sorteios independentes com taxa fixa. Use a taxa sem isca ao marcar ×2. A simulação não prevê o próximo lançamento. A ficha pode incluir bônus.</p>
<h3>Beast por espécie · opcional</h3>
<p>Pode gastar Beast em Pokémon comuns. O sorteio ocorre no lançamento. Uma tentativa por alvo reconhecido, com retorno à bola normal. A regra termina em 1 h, ao pausar tudo ou recarregar. A proteção de estoque pode interromper a captura. Desative a Beast no Auto Catch do jogo, que é separado.</p>
<div class="bar"><label>Espécie <input id="speciesRule" maxlength="60" placeholder="Nome exato"></label>
<label>Máximo em 1 h <input id="rareLimit" type="number" min="1" max="100" value="1"></label>
<label>Reserva mínima <input id="reserve" type="number" min="1" value="10"></label></div>
<div class="bar"><button id="armRare">Autorizar Beast nesta conta</button><button id="stopRare">Cancelar regra Beast</button></div>
<p id="rareState" role="status"></p>
</details><details open><summary id="marketHeading">Prey e Mercado</summary>
<p id="ruleGuide">Abra a tela correspondente no jogo. A regra funciona sem ativar o Auto Hunt. Por até 5 minutos, caça e captura ficam suspensas. Auto Prey confirma gastos reais em Coins apenas para o bônus da primeira cartela. Faça o giro grátis e escolha o Pokémon no jogo. Teste o orçamento antes de ativar. O preço dobra a cada giro. O Mercado não busca ofertas. Confirma uma única ordem de 1 unidade já preparada no jogo, se os dados estiverem completos.</p>
<div class="bar"><select id="rule"><option value="prey">Prey · orçamento em Coins</option><option value="buy">Compra · máximo em gemas</option><option value="sell">Venda · mínimo em gemas</option></select>
<select id="bonus"><option>spawn</option><option>captura</option><option>dano</option><option>defesa</option></select>
<input id="item" hidden placeholder="Nome exato do item">
<input id="limit" type="number" min="1" placeholder="Limite por regra" aria-label="Limite por regra">
<div id="preyCaps"><label>Teto diário (Coins) <input id="daily" type="number" min="1"></label>
<label>Saldo mínimo após giro <input id="floor" type="number" value="0" min="0"></label>
<p>Por perfil local, até meia-noite. Cada confirmação fica reservada mesmo se falhar. O teto inclui reservas anteriores do Deck neste perfil. Não inclui gastos manuais.</p>
<pre id="preyHistory"></pre></div>
<button id="preview">Testar sem gastar</button><button id="arm">Ativar Auto Prey</button><button id="cancel">Cancelar regra</button></div>
<output id="previewResult" aria-live="polite"></output><output id="ruleState"></output><output id="ruleMsg"></output></details><details id="dividers" open><summary>Desempenho e divisórias</summary>
<label>Renderização <select id="perfMode"><option value="balanced">Equilibrado · 30 FPS</option><option value="eco">Economia · 20 FPS</option><option value="night">Noturno · 10 FPS</option><option value="ultra">Ultraleve · 5 FPS</option><option value="original">Original do jogo</option></select></label>
<p>Na grade, a conta em uso ganha prioridade por 1,5 s após cada interação. No modo Noturno, a grade usa 10 FPS, o foco individual usa 30 e as telas ocultas usam 5. Equilibrado e Economia usam o ritmo original em foco e 15 FPS nas telas ocultas. Com o Deck minimizado ou na bandeja, Equilibrado, Economia e Noturno usam 5 FPS. Ultraleve é experimental e usa 5 FPS na grade, 20 no foco e 2 nas telas ocultas. Se o jogo atrasar, volte ao modo anterior. Se o jogo atrasar, selecione Original do jogo. Os limites se aplicam às animações JavaScript e podem variar conforme o PC.</p><p>Com Segundo plano ligado, o Smart Deck pede ao Windows que mantenha o PC acordado mesmo na bandeja. A tela pode apagar. Para liberar a suspensão automática, desmarque a opção na barra superior ou use Sair na bandeja.</p>
<h3>Consumo do Deck</h3>
<p>CPU e memória residente por processo a cada 15 s. A CPU do processo gráfico não mede uso da GPU. Memória compartilhada pode aparecer mais de uma vez.</p>
<button type="button" id="usageRefresh">Atualizar medições</button>
<div id="usageRows"></div></details>`
async function displayUsage(){
  const box=$('usageRows')
  try{
    const rows=await deck.usage()
    const fmt=m=>m?m.cpu.toLocaleString('pt-BR')+'% CPU · '+m.ram+' MB':'Indisponível'
    box.replaceChildren()
    for(const mode of ['Minimizado','Grade','Foco','Painel']){
      const samples=rows.filter(x=>x.mode===mode)
      if(!samples.length)continue
      const x=samples.at(-1),card=document.createElement('article')
      const line=(tag,value)=>{const el=document.createElement(tag);el.textContent=value;card.append(el)}
      line('strong',mode+' · '+new Date(x.at).toLocaleTimeString('pt-BR')+' · '+fmt(x.total))
      x.accounts.forEach((m,i)=>line('div',prefs.names[i]+' — '+fmt(m)))
      line('div','Processo gráfico — '+fmt(x.graphics))
      if(samples.length>1)line('small','Memória total desde '+new Date(samples[0].at).toLocaleTimeString('pt-BR')+' · '+samples[0].total.ram+' → '+x.total.ram+' MB')
      box.append(card)
    }
    if(!rows.length)box.textContent='Mantenha o Deck na grade ou minimizado por 45 segundos e volte para atualizar.'
  }catch{box.textContent='Medições indisponíveis.'}
}
$('settings').append(planPanel)
$('usageRefresh').onclick=displayUsage
$('perfMode').onchange=()=>{visualPrefs.performance=$('perfMode').value;saveVisual()}
syncVisual()
const supplies=document.createElement('article')
supplies.innerHTML=`<h2>Reposição automática · loja NPC</h2>
<p>Meta de 20.000 Ultra Balls e até 9.000 unidades da poção escolhida. Prioridade para Ultra Balls. Só usa Coins. Válida por 12 h ou até pausar tudo ou recarregar a conta.</p>
<div class="bar"><button id="stockRead">Consultar loja sem comprar</button><select id="stockPotion" aria-label="Poção da loja"><option value="">Escolha a poção</option></select></div>
<div class="bar"><label>Orçamento total em Coins <input type="number" min="1" id="stockMax"></label><label>Saldo a preservar <input type="number" min="0" id="stockKeep" value="0"></label></div>
<p id="stockPreview"></p><div class="bar"><button id="stockOn" disabled>Autorizar compras</button><button id="stockOff">Desativar reposição</button></div>
<p id="stockStatus" role="status"></p>`
$('actions').after(supplies)
let stockQuote=null,stockSeq=0
function stockReset(){
  stockQuote=null
  $('stockOn').disabled=true
  $('stockPotion').replaceChildren(new Option('Escolha a poção',''))
  $('stockPreview').textContent=''
}
function stockPlan(){
  const q=stockQuote,p=q?.potions.find(x=>x.id===$('stockPotion').value)
  const limit=$('stockMax').valueAsNumber,reserve=$('stockKeep').valueAsNumber
  const valid=p&&Number.isSafeInteger(limit)&&limit>0&&Number.isSafeInteger(reserve)&&reserve>=0
  $('stockOn').disabled=!valid
  if(!q)return
  let free=valid?Math.max(0,Math.min(q.gold-reserve,limit)):0
  const line=(x,target)=>{
    const qty=Math.max(0,Math.min(target-x.stock,Math.floor(free/x.price)))
    free-=qty*x.price
    return x.name+' · estoque '+x.stock+' · '+x.price+' Coins/un.'+(valid?' · comprar até '+qty:'')
  }
  $('stockPreview').textContent='Saldo '+q.gold.toLocaleString('pt-BR')+' Coins · '+line(q.ball,20000)+(p?' · '+line(p,9000):'')
  return {item:p?.id,limit,reserve,quoteAt:q.at}
}
for(const id of ['stockPotion','stockMax','stockKeep'])$(id).oninput=stockPlan
async function supplyRequest(action){
  const i=idx(),seq=++stockSeq
  let params={}
  if(action==='supplyOn'){
    params=stockPlan()
    if(!params||$('stockOn').disabled||!confirm(prefs.names[i]+' · '+$('stockPreview').textContent+'\nAutorizar reposições por 12 h até gastar '+params.limit.toLocaleString('pt-BR')+' Coins no total, preservando '+params.reserve.toLocaleString('pt-BR')+' Coins? Inclui saldo ganho depois.'))return
  }
  if(action!=='supplyStatus')stockReset()
  try{
    const x=await deck.strategy(i,action,params)
    if(i!==idx()||seq!==stockSeq)return
    if(action==='supplyRead'){
      stockQuote=x
      for(const p of x.potions)$('stockPotion').add(new Option(p.name,p.id))
      stockPlan()
      $('stockStatus').textContent='Preços válidos por 2 minutos. Nenhum pedido enviado.'
    }else $('stockStatus').textContent=x.text
  }catch(e){if(seq===stockSeq)$('stockStatus').textContent=e.message}
}
$('stockRead').onclick=()=>supplyRequest('supplyRead')
$('stockOn').onclick=()=>supplyRequest('supplyOn')
$('stockOff').onclick=()=>supplyRequest('supplyOff')
$('account').addEventListener('change',()=>{
  stockReset();stockSeq++;$('stockMax').value='';$('stockKeep').value='0';$('stockStatus').textContent=''
  if(supplies.getClientRects().length)supplyRequest('supplyStatus')
})
setInterval(()=>{if(!document.hidden&&!stockQuote&&supplies.getClientRects().length)supplyRequest('supplyStatus')},10000)
const ranked=document.createElement('article')
ranked.innerHTML=`<h2>Auto PvP · Ranqueado</h2>
<p>Entra na fila da conta selecionada quando o jogo libera o botão. Desativar impede novas entradas e mantém a fila atual. Pausar tudo ou recarregar desliga o Auto PvP.</p>
<div class="bar"><button id="pvpOn">Ativar Auto PvP</button><button id="pvpOff">Desativar</button></div>
<p id="pvpState" role="status"></p>`
supplies.before(ranked)
let pvpSeq=0
let pollingPvp=0
async function syncPvp(action='pvpState',automatic=false){
  if(automatic&&pollingPvp)return
  const i=idx(),seq=++pvpSeq
  pollingPvp=seq
  try{
    const result=await deck.strategy(i,action)
    if(i!==idx()||seq!==pvpSeq)return
    $('pvpOn').disabled=result.enabled
    $('pvpOff').disabled=!result.enabled
    updateLabel($('pvpState'),prefs.names[i]+' · '+result.text+' · Solicitações nesta sessão: '+result.clicks)
  }catch(e){if(seq===pvpSeq)$('pvpState').textContent=e.message}
  finally{if(pollingPvp===seq)pollingPvp=0}
}
for(const action of ['pvpOn','pvpOff'])$(action).onclick=()=>syncPvp(action)
$('account').addEventListener('change',()=>{
  $('pvpState').textContent=''
  $('pvpOn').disabled=$('pvpOff').disabled=false
  syncPvp()
})
setInterval(()=>{if(!document.hidden&&ranked.getClientRects().length)syncPvp('pvpState',true)},3000)
const sections=document.createElement('nav')
sections.id='sections'
const groups=[
  ['Captura e Hunt',[$('form'),$('actions'),ranked,supplies]],
  ...Array.from(planPanel.children).map((el,i)=>[['Rotas','Shiny','Prey e Mercado','Layout'][i],[el]]),
  ['Atividade',[farmPanel,$('log').closest('article')]]
]
function showSection(selected){
  groups.forEach(([,nodes],i)=>{
    sections.children[i].setAttribute('aria-pressed',String(i===selected))
    for(const node of nodes)node.classList.toggle('offSection',i!==selected)
  })
  planPanel.hidden=selected===0||selected===5
  if(!planPanel.hidden)planPanel.children[selected-1].open=true
  if(selected===0&&page==='settings')syncPvp()
  if(selected===0&&page==='settings'&&!stockQuote)supplyRequest('supplyStatus')
  if(selected===2){calculateShiny();readTracker()}
  if(selected===3)refreshRule()
}
groups.forEach(([name],i)=>sections.append(button(name,()=>showSection(i))))
$('status').after(sections)
showSection(0)
function syncSplits(){
  for(const key of ['splitX','splitY'])if($(key))$(key).value=visualPrefs[key]??50
}
for(const [key,label] of [['splitX','Largura à esquerda'],['splitY','Altura superior']]){
  const l=document.createElement('label')
  l.textContent=label+' · grade (%) '
  const e=document.createElement('input')
  Object.assign(e,{type:'range',min:20,max:80,id:key})
  e.onchange=()=>{visualPrefs[key]=Number(e.value);saveVisual()}
  l.append(e)
  $('dividers').append(l)
}
async function loadPlan(){
  resetPreview()
  ruleSeq++;$('ruleState').textContent='';$('arm').disabled=false;$('cancel').disabled=false
  measurement=null
  $('rates').textContent=$('region').value=$('kills').value=''
  for(const key of ['net','drop','expected'])$(key).value='0'
  const i=idx()
  $('routes').value=$('limit').value=$('item').value=$('planMsg').textContent=$('ruleMsg').textContent=''
  $('savePlan').disabled=true
  try{
    const data=await deck.strategy(i,'read')
    if(i!==idx())return
    $('routes').value=data.table
    $('goal').value=data.mode
    $('learn').checked=data.learn===true
    $('savePlan').disabled=false
    refreshRule()
  }catch(e){if(i===idx())$('planMsg').textContent=e.message}
}
$('account').addEventListener('change',loadPlan)
$('refresh').addEventListener('click',loadPlan)
$('discover').onclick=async()=>{
  const i=idx()
  try{
    const old=await deck.strategy(i,'read')
    await deck.strategy(i,'plan',{mode:'smart',table:old.table||'',learn:old.learn})
    await deck.command(i,'save',{auto:true})
    await deck.command(i,'start')
    if(i===idx()){$('goal').value='smart';$('planMsg').textContent='Busca iniciada';await read()}
  }catch(e){if(i===idx())$('planMsg').textContent=e.message}
}
$('haltHunt').onclick=async()=>{await deck.command(idx(),'stop');await read()}
$('savePlan').onclick=async()=>{
  const i=idx()
  try{
    const table=$('routes').value
    const count=routes(table).length
    await deck.strategy(i,'plan',{table,mode:$('goal').value,learn:$('learn').checked})
    if(i===idx())$('planMsg').textContent=count===1?'1 rota salva':count+' rotas salvas'
  }catch(e){if(i===idx())$('planMsg').textContent=e.message}
}
let trackerSeq=0
async function readTracker(action='tracker'){
  const i=idx(),seq=++trackerSeq
  try{
    const x=await deck.strategy(i,action,{item:$('speciesRule').value.trim(),limit:$('rareLimit').valueAsNumber,reserve:$('reserve').valueAsNumber})
    if(i!==idx()||seq!==trackerSeq)return
    $('sessionData').textContent=prefs.names[i]+' · '+(x.session?'Vistos: '+x.session.seen+' · Capturados: '+x.session.caught:'Contadores do jogo indisponíveis')+
      ' · Deck: '+x.clicks+' cliques · '+(x.rate===null?'Medindo ritmo':x.rate+' cliques/h')+' · Beast: '+x.rare
    $('rareState').textContent=x.plan&&x.plan.left?'Regra ativa para '+x.plan.species+' · Restam '+x.plan.left+' · Reserva '+x.plan.reserve+' · Até '+new Date(x.plan.until).toLocaleTimeString('pt-BR'):'Regra Beast inativa'
  }catch(e){if(seq===trackerSeq){$('rareState').textContent=e.message;$('sessionData').textContent=''}}
}
$('readTracker').onclick=()=>readTracker()
$('armRare').onclick=()=>readTracker('beastPlan')
$('stopRare').onclick=()=>readTracker('beastOff')
$('pace').oninput=calculateShiny
function calculateShiny(){
  $('timing').textContent=''
  $('compareBalls').replaceChildren()
  $('joint').textContent=''
  try{
    const rate=$('pace').valueAsNumber
    const forecast=pct=>shinyForecast($('den').valueAsNumber,$('tries').valueAsNumber,pct,$('lure').checked)
    const options=Array.from($('dexBalls').options).slice(1).map(o=>({name:o.textContent,p:forecast(Number(o.value))}))
    for(const row of options.sort((a,b)=>b.p.caught-a.p.caught)){
      const line=document.createElement('div')
      line.textContent=row.name+' · chance acumulada de captura shiny '+(100*row.p.caught).toFixed(4)+'%'
      $('compareBalls').append(line)
    }
    if($('catchPct').value===''){
      const p=shinyForecast($('den').valueAsNumber,$('tries').valueAsNumber,0,$('lure').checked)
      $('chance').textContent=p.seen.toLocaleString('pt-BR',{style:'percent',maximumFractionDigits:6})
      $('joint').textContent='Escolha a bola ou informe a chance de captura.'
      return
    }
    const p=shinyForecast($('den').valueAsNumber,$('tries').valueAsNumber,$('catchPct').valueAsNumber,$('lure').checked)
    const pct=n=>n.toLocaleString('pt-BR',{style:'percent',maximumFractionDigits:6})
    const count=n=>n==null?'inalcançável':n.toLocaleString('pt-BR')
    $('chance').textContent=pct(p.seen)
    $('joint').textContent='Capturar ao menos um shiny · '+pct(p.caught)+' | Média esperada · '+p.expected.toLocaleString('pt-BR',{maximumFractionDigits:4})+
      ' | Tentativas para 50% · '+count(p.median)+' | Para 90% · '+count(p.p90)+' | Para 99% · '+count(p.p99)
    if(rate>0&&p.median)$('timing').textContent='Tempo estimado para 50%, 90% e 99% de captura · '+[p.median,p.p90,p.p99].map(n=>(n/rate).toLocaleString('pt-BR',{maximumFractionDigits:2})+' h').join(' / ')
  }catch(e){$('chance').textContent=e.message;$('joint').textContent=''}
}
for(const id of ['den','tries','catchPct','lure'])$(id).oninput=calculateShiny
$('dexRead').onclick=async()=>{
  const i=idx()
  try{
    const data=await deck.strategy(i,'dexOdds')
    if(i!==idx())return
    $('lure').checked=false;$('den').value=data.den
    $('catchPct').value=''
    $('dexBalls').replaceChildren(new Option('Bola manual',''))
    for(const b of data.balls)$('dexBalls').add(new Option(b.name,String(b.pct)))
    $('dexInfo').textContent='Taxa arredondada da ficha aberta. Confira a bola.'
    calculateShiny()
  }catch(e){if(i===idx())$('dexInfo').textContent=e.message}
}
$('dexBalls').onchange=()=>{if($('dexBalls').value!=='')$('catchPct').value=$('dexBalls').value;calculateShiny()}
$('catchPct').oninput=()=>{$('dexBalls').value='';calculateShiny()}
$('account').addEventListener('change',()=>{
  $('dexBalls').replaceChildren(new Option('Bola manual',''))
  for(const id of ['den','catchPct','chance','joint','dexInfo']){if($(id).tagName==='INPUT')$(id).value='';else $(id).textContent=''}
  $('lure').checked=false
  $('den').value='24000'
  $('speciesRule').value=$('pace').value=''
  $('rareLimit').value='1';$('reserve').value='10'
  $('rareState').textContent=$('sessionData').textContent=''
  calculateShiny()
  if(sections.children[2].getAttribute('aria-pressed')==='true')readTracker()
})
const caps=()=>({daily:$('daily').valueAsNumber,floor:$('floor').valueAsNumber})
$('account').addEventListener('change',()=>{
  $('daily').value=$('limit').value=$('preyHistory').textContent=''
  $('floor').value='0'
  resetPreview()
  refreshRule()
})
let previewSeq=0
function resetPreview(){
  previewSeq++
  $('previewResult').textContent=''
  $('previewResult').removeAttribute('data-state')
}
for(const id of ['item','limit','bonus','daily','floor'])$(id).addEventListener('input',resetPreview)
$('preview').onclick=async()=>{
  resetPreview()
  const request=previewSeq,i=idx()
  const rule={...caps(),kind:$('rule').value,item:$('rule').value==='prey'?$('bonus').value:$('item').value.trim(),limit:$('limit').valueAsNumber}
  try{
    const check=await deck.strategy(i,'preview',rule)
    if(request!==previewSeq||i!==idx())return
    $('previewResult').dataset.state=check.ok?'pass':'block'
    $('previewResult').textContent=new Date().toLocaleTimeString('pt-BR')+' · '+(check.ok?'Compatível':'Bloqueado')+' — '+check.text+' Nenhum clique enviado pelo teste.'
  }catch(e){
    if(request===previewSeq&&i===idx())$('previewResult').textContent=e.message
  }
}
$('rule').onchange=()=>{
  resetPreview()
  $('preview').hidden=false
  $('arm').textContent=$('rule').value==='prey'?'Ativar Auto Prey':'Ativar ordem real'
  $('preyCaps').hidden=$('rule').value!=='prey'
  $('bonus').hidden=$('rule').value!=='prey'
  $('item').hidden=!$('bonus').hidden
  $('limit').value=''
}
let ruleSeq=0
function presentRule(result){
  if('daily' in result){
    const d=result.daily
    $('preyHistory').textContent=d?'Reservado hoje · '+d.total.toLocaleString('pt-BR')+' Coins'+
      d.events.slice(0,10).map(e=>'\n'+new Date(e.at).toLocaleTimeString('pt-BR')+' · '+e.item+' · '+e.cost.toLocaleString('pt-BR')).join(''):'Orçamento indisponível'
  }
  $('preview').disabled=result.running
  $('ruleState').textContent=result.text
  $('arm').disabled=result.running
  $('cancel').disabled=!result.running
}
let pollingRule=false
async function refreshRule(){
  if(pollingRule)return
  if(page!=='settings'||document.hidden||!$('rule').getClientRects().length)return
  const i=idx(),seq=++ruleSeq
  pollingRule=true
  try{
    const result=await deck.strategy(i,'ruleStatus')
    if(i===idx()&&seq===ruleSeq)presentRule(result)
  }catch(e){if(i===idx()&&seq===ruleSeq)$('ruleState').textContent=e.message}
  finally{pollingRule=false}
}
setInterval(refreshRule,2000)
for(const action of ['arm','cancel'])$(action).onclick=async()=>{
  const i=idx(),kind=$('rule').value,limit=$('limit').valueAsNumber
  const item=kind==='prey'?$('bonus').value:$('item').value.trim()
  const seq=++ruleSeq,params={kind,limit,item,...caps()}
  resetPreview()
  $('ruleMsg').textContent=''
  $(action).disabled=true
  try{
    if(action==='arm'&&kind==='prey'){
      const check=await deck.strategy(i,'preview',params)
      if(i!==idx()||seq!==ruleSeq)return
      if(!check.ok)throw Error(check.text)
      if(!confirm('Conta '+(i+1)+' · Primeira cartela · '+check.text+' Autorizar até '+limit.toLocaleString('pt-BR')+' Coins reais do jogo?'))return
    }
    const result=await deck.strategy(i,action,params)
    if(i===idx()&&seq===ruleSeq)presentRule(result)
  }catch(e){
    if(i===idx()){$('ruleMsg').textContent=e.message;refreshRule()}
  }finally{if(i===idx())refreshRule()}
}
const captureStates={
  ball:'Escolha uma bola normal',running:'Auto Catch ligado', disabled:'Auto Catch desligado', paused:'Tudo pausado',
  rule:'Prey ou Mercado em andamento',travel:'Analisando hunt ou viajando',
  shiny:'Pausa de segurança · shiny',beast:'Pausa de segurança · Beast Ball',
  error:'Falha na captura · confira a atividade'
}
function rateSummary(x){
  const fmt=n=>n.toLocaleString('pt-BR')
  if(!x.kills)return 'Medindo · '+(x.seconds||0)+' s (mín. 60) · '+(x.count||0)+' abates (mín. 3)'
  return 'XP/h · Pokémon '+fmt(x.xp)+' · Treinador '+fmt(x.trainer)+' · Total '+fmt(x.total)+
    '\n'+fmt(x.kills)+' abates/h · '+fmt(x.perKill)+' XP Pokémon/abate · Em 30 min ≈ '+fmt(Math.round(x.xp/2))+' XP Pokémon'
}
let dashboardBusy=false
async function dashboard(){
  if(page!=='accounts'||document.hidden||dashboardBusy)return
  dashboardBusy=true
  try{
    await Promise.all([0,1,2,3].map(async i=>{
      const node=$('farm'+i),state=$('state'+i)
      const x=await deck.farmSnapshot(i).catch(()=>null)
      state.textContent=x?captureStates[x.reason]||'Aguardando dados':'Aguardando o jogo'
      state.dataset.live=String(!!x?.captureOn)
      node.textContent=x?[x.hunt||'Sem hunt',rateSummary(x),'Último clique: '+(x.lastThrow?new Date(x.lastThrow).toLocaleTimeString('pt-BR'):'nenhum nesta sessão')+' · Alvos: '+(x.targets||0),x.captureClicks+' tentativas · '+x.beastClicks+' com Beast',x.shinyAnnouncements+' anúncios shiny · '+x.confirmedTrips+' viagens'].join('\n'):''
      const toggle=$('catch'+i)
      toggle.disabled=!x||['rule','travel'].includes(x.reason)
      toggle.textContent=x?.captureOn?'Pausar Auto Catch':'Retomar Auto Catch'
      toggle.dataset.action=x?.captureOn?'catchOff':'catchOn'
    }))
  }finally{dashboardBusy=false}
}
for(let i=0;i<4;i++){
  const node=document.createElement('pre'),state=document.createElement('span')
  node.id='farm'+i
  state.id='state'+i
  state.className='captureState'
  const toggle=button('Auto Catch',async()=>{
    const action=toggle.dataset.action
    toggle.disabled=true
    try{
      await deck.strategy(i,action)
      await dashboard()
    }finally{toggle.disabled=false}
  })
  toggle.id='catch'+i
  toggle.disabled=true
  $('health'+i).after(state,node,toggle)
}
setInterval(dashboard,3000)
let measurement=null
$('measure').onclick=async()=>{
  const i=idx()
  try{
    const result=await deck.strategy(i,'read')
    if(i!==idx())return
    measurement=result.sample
    $('rates').textContent=measurement?measurement.name+' · '+measurement.xp+' XP/h':'Aguardando amostra de combate'
    $('kills').value=measurement?.kills??''
  }catch(e){$('rates').textContent=e.message}
}
$('include').onclick=()=>{
  try{
    if(!measurement)throw Error('Leia a amostra primeiro')
    const amount=id=>{
      const v=$(id).valueAsNumber
      if(!Number.isFinite(v)||v<0)throw Error('Confira os valores')
      return v
    }
    const {net}=outland({killsPerHour:amount('kills'),multiplier:1,drops:[{baseProbability:amount('drop')/100,price:amount('net')}]})
    const line=[$('region').value.trim(),measurement.name,measurement.level,measurement.xp,amount('expected'),net.toFixed(3)].join(';')
    const next=[$('routes').value.trim(),line].filter(Boolean).join('\n')
    routes(next)
    $('routes').value=next
    $('rates').textContent='Confira e salve as rotas para aplicar'
  }catch(e){$('rates').textContent=e.message}
}

async function backgroundMode(value){
  const control=$('background')
  control.disabled=true
  try{
    const state=await deck.background(value)
    control.checked=state.enabled
    $('backgroundLabel').textContent=state.enabled&&!state.held?'Segundo plano · verificar energia':'Segundo plano'
  }catch{
    if(value!==undefined)control.checked=!value
    $('backgroundLabel').textContent='Segundo plano · falha'
  }finally{control.disabled=false}
}
$('background').onchange=e=>backgroundMode(e.target.checked)
backgroundMode()

$('repairGrid').onclick=()=>deck.restoreGrid().catch(e=>msg(e.message))
deck.onGridRestored(()=>go('game',-1).catch(e=>msg(e.message)))

const guideKey='deck.guide.dismissed'
function displayGuide(show,save=false){
  $('firstGuide').hidden=!show
  $('showGuide').hidden=show
  if(save){
    try{localStorage.setItem(guideKey,show?'0':'1')}catch{msg('Preferência válida apenas nesta janela.')}
    $(show?'openAccounts':'showGuide').focus()
  }
}
try{displayGuide(localStorage.getItem(guideKey)!=='1')}catch{displayGuide(true)}
$('showGuide').onclick=()=>displayGuide(true,true)
$('hideGuide').onclick=()=>displayGuide(false,true)
for(const [id,key,target] of [
  ['openAccounts','accounts','title'],['guideCapture','settings','account'],
  ['guideHunt','game','huntAccount'],['guideOpt','opt','perfMode']
]){
  $(id).onclick=async()=>{
    try{
      await go(key)
      if(destination!==key)return
      if(target==='title')$('title').tabIndex=-1
      $(target).focus()
    }catch(e){msg(e.message)}
  }
}
deck.version().then(v=>{$('buildVersion').textContent=v||''})
$('report').onclick=async()=>{
  $('reportText').textContent=await deck.report()
  $('reportText').hidden=$('copyReport').hidden=false
  $('reportNote').textContent='Revise o conteúdo antes de compartilhar.'
}
$('copyReport').onclick=async()=>{
  try{await navigator.clipboard.writeText($('reportText').textContent);$('reportNote').textContent='Copiado.'}
  catch{$('reportNote').textContent='Selecione o relatório e use Ctrl + C.'}
}
$('stopAll').onclick=async()=>{
  $('stopAll').disabled=true
  $('stopNote').textContent='Pausando…'
  try{
    const states=await deck.stopAll()
    const missed=states.flatMap((ok,i)=>ok?[]:[i+1])
    $('stopNote').textContent=missed.length?'Sem confirmação em '+missed.join(', '):'4 contas pausadas'
    if(page==='accounts')dashboard()
    if(page==='settings'){refreshRule();refreshFarm()}
  }catch{$('stopNote').textContent='Confira as contas'}
  finally{$('stopAll').disabled=false}
}

deck.edition().then(edition=>{
  if(edition!=='monthly')return
  supplies.hidden=true
  $('edition').textContent='Mensal'
  $('subscription').hidden=false
  $('manage').onclick=()=>deck.manage()
  const badge=$('edition'),info=$('subscriptionInfo')
  badge.setAttribute('aria-live','polite')
  const preview=document.createElement('button'),sample=document.createElement('p')
  preview.type='button'
  preview.textContent='Testar aviso de vencimento'
  sample.setAttribute('role','status')
  $('subscription').append(preview,sample)
  preview.onclick=()=>{
    sample.textContent=sample.textContent?'':'Simulação • '+deckExpiry(Date.now()+86400000).text
  }
  async function refreshExpiry(){
    try{
      const x=await deck.subscription(),warning=deckExpiry(x.until)
      const date=new Date(x.until).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})
      const text=x.store+' · '+x.support+' · '+(x.cancels?'Renovação cancelada. Acesso até '+date:warning?.text||'Período pago até '+date)
      const label=x.offline?'⚠ Offline':warning?'⚠ '+warning.short:'Mensal'
      const status=x.lastCheck?' · Última validação '+new Date(x.lastCheck).toLocaleTimeString('pt-BR'):''
      const full=text+status+(x.offline?' · Sem confirmação do servidor. Verifique sua conexão.':'')
      if(badge.textContent!==label)badge.textContent=label
      badge.title=full
      badge.setAttribute('aria-label',full)
      if(info.textContent!==full)info.textContent=full
    }catch{info.textContent='Não foi possível consultar a assinatura.'}
  }
  refreshExpiry()
  setInterval(refreshExpiry,60000)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshExpiry()})
  $('updateChannel').hidden=$('updateCheck').hidden=true
  $('updateNotice').textContent='O servidor de assinatura recebe um identificador aleatório e verifica o acesso periodicamente. As atualizações são entregues pelo vendedor.'
  $('marketNotice').textContent='O Mercado funciona em modo de leitura. A edição mensal não executa compras, vendas ou rolagens de Prey.'
  $('marketHeading').textContent='Conferir ordem do Mercado'
  $('sections').children[3].textContent='Mercado'
  $('ruleGuide').textContent='Abra uma confirmação de uma unidade no jogo e confira se a ordem corresponde ao limite. O teste não envia cliques nem busca ofertas.'
  $('rule').querySelector('[value="prey"]').remove()
  $('rule').value='buy'
  $('rule').onchange()
  for(const name of ['arm','cancel','ruleState'])$(name).hidden=true
})








function deckExpiry(until,now=Date.now()){
  const left=until-now
  if(!Number.isSafeInteger(until)||left<=0||left>72*3600000)return null
  const unit=left<=3600000?60000:left<=86400000?3600000:86400000
  const n=Math.ceil(left/unit)
  const short=n+(unit===60000?' min':unit===3600000?' h':' d')
  const date=new Date(until).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})
  return {short,text:'Período pago até '+date+' (restam até '+short+'). Confira a renovação para manter o acesso.'}
}
