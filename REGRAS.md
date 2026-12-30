# REGRAS DO FLEET HUB

Este arquivo é a lista curta do que NÃO se discute mais. Ele vale acima do diário do `CLAUDE.md`.
Antes de mexer em qualquer tela: ler a seção do assunto. Antes de publicar: passar o checklist do fim.
Regra nova do Renan entra AQUI no mesmo dia, na seção certa, em uma linha. Regra que mudou é trocada aqui, não acrescentada.

Referência máxima de desenho: **Visão Financeira** (`visao-financeira/index.html`). Na dúvida, abrir e copiar de lá.

---

## 0. Como trabalhar

1. **Fazer só o que foi pedido.** "Não está bonito" ou "ficou estranho" não é licença para redesenhar: corrigir o ponto apontado e perguntar o resto.
2. **Não inventar.** Nada de componente, indicador, texto, coluna ou agrupamento que ele não pediu e que não está no padrão.
3. **Não tirar o que ele já aprovou** ao refazer uma tela. Mexer em uma coisa por vez.
4. **Telas irmãs mudam juntas.** RPS e RPM são a mesma casca (palco, margens, lateral, slides). FCA · Admin e FCA da unidade também. Carta e Carta · API também. O que muda numa muda na outra, com as mesmas dimensões.
5. **Quando ele diz "todos", é todos.** Regra de layout vale em todo painel, não só no do print.
6. **Medir antes de afirmar.** Hipótese sobre dado ou causa se confere com os dados reais antes de virar resposta.
7. **Conferir na tela antes de publicar**, no Chromium, em 1366×768, 1600×900, 1920×1080 e na tela dele (1934×940), nos dois temas.
8. **Tudo que ele vai rodar (SQL, script, comando) vai colado no chat**, inteiro. Caminho de arquivo não conta.
9. **Arquivo para ele baixar** (planilha, PDF, deck) vai no chat e no OneDrive (pasta Arquivos do Claude), com o link de download direto. **Material é sempre PDF anexado no chat, na própria resposta, toda vez**: quando fica pronto, quando muda e quando ele aprova. Dizer que "está no chat" sem anexar de novo não conta. Documento do repositório (regras, guias, código) NÃO vai para o OneDrive.
10. **Nada de dado real no repositório** (placa, CPF, nome, valor, e-mail). Log do Actions é público: só contagem e forma. Sonda nova imprime só os campos escolhidos um a um, nunca o item inteiro de uma lista (uma lista de usuários traz nomes).
11. **Publicar direto no main e avisar.** Conferir o "pages build and deployment" antes de dizer que está no ar. Subir o `<meta name="build">` da página.
12. **Responder em português, direto, sem travessão.** Quando ele pergunta "por quê", responder o porquê antes de mexer.

---

## 1. Casca do portal (layout novo, "deck")

1. Fundo liso: escuro `#0B1116` (azul escuro), claro `#F3F2EE`. Sem moldura, sem grão, sem vidro.
2. Lateral sólida com filete: escuro `#070B0F` (azul mais escuro que o fundo), claro `#E8E7E1`. Largura 281 px (262 px até 1680 px de largura de janela).
3. Título da página 23 px. Subtítulo laranja, 11,5 px, letras espaçadas. Título e subtítulo não quebram linha. **Subtítulo curto**: só o que diz de quando é o dado (mês, hora da exportação); na Carta de Custos e na Carta · API, só unidade e vigência filtradas. Descrição da visão e "Tela carregada" vão na dica, não no texto.
4. Marca d'água do símbolo Fleethub à direita. Uma só (nunca duas sobrepostas).
5. Tudo quadrado: cards, nós, botões, caixas, tabelas. Sem cantos arredondados (só bolinha, avatar e farol são redondos).
6. A página não rola em desktop. Cada área resolve o próprio espaço; quem rola é a tabela, por dentro.
7. Dentro de iframe o deck não liga (app do celular, Check de Metas, embeds). `?estilo=classico` devolve o antigo.
8. Tema claro e escuro pelo botão sol/lua, chave `bi_theme`, classe `body.claro`.
9. Página nova inclui `assets/mobile.js`, `sortable-table.js`, `excel-export.js`, `pdf-export.js`, `modo-tv.js`, `deck.css`, `deck-cards.js`, `build-check.js`.

## 2. Cores

1. Laranja da marca `#F97316`. No tema claro, `#FF551F` (o `laranja-claro.js` troca sozinho).
2. Resultado: verde `#3BB33B` / vermelho `#FF5252` no escuro; `#00B300` / `#FF0000` no claro. Âmbar `#F4A100` (claro `#E9A400`; dentro de tabela no claro `#B37D00`).
3. Cabeçalho e linha de total de tabela: `#1C2128` no escuro, `#E1DFD9` no claro. Nos slides da RPS/RPM o cabeçalho do Gerot é `#1C2128` no escuro e `#2A2A2A` no claro.
4. Card: translúcido. Escuro `rgba(255,255,255,.045)`, claro `rgba(28,27,25,.05)`, filete de 1 px, sem sombra. Todos os cards da mesma cor (nada de card "de destaque" mais escuro ou mais claro).
5. Custo: gastou mais que a referência = vermelho. Em escala de cor de custo (ranking de grupo, placa, fornecedor), o que mais gasta é vermelho e o que menos gasta é verde, em % de quantidade e de valor. Indicador com meta (Erros de Abastecimento, meta 1% de erro): a letra do % e a BARRA do gráfico mensal são vermelhas acima da meta e verdes na meta ou abaixo, sem escala, e o gráfico leva a linha de meta tracejada. Gráfico com meta sempre pinta a barra pelo resultado; barra laranja só em série sem meta. Em Acessos é o contrário: quem mais acessa é verde. Receita: abaixo da referência = vermelho. Custo da DRE vem negativo: inverter o sinal antes de comparar.
6. Faixas de aderência: abaixo de 70% vermelho, 70 a 85% âmbar, 85% ou mais verde. Nota/score: abaixo de 75 vermelho, 75 a 84,9 amarelo, 85 ou mais verde (cada painel com régua própria mantém a sua).
7. Sem texto laranja em link, legenda ou explicação. Laranja é do subtítulo, do ícone do menu, do toggle ativo e do destaque do gráfico.
8. Verde e vermelho só para resultado. Série neutra de gráfico é cinza.
9. Menu suspenso e caixa são opacos (`--pop`), nunca translúcidos.

## 3. Fontes e tamanhos

1. Montserrat em tudo (pesos 400 a 800), inclusive nos gráficos.
2. Tamanhos de referência na tela: menu lateral 12,5 px; filtro do topo 12,5 px peso 500; tabela 12 px; cabeçalho de tabela 9,5 a 11 px em caixa alta; rótulo de card 12,5 px; texto pequeno de card 11 px.
3. Número grande de card e de hero nunca em px fixo: `clamp()` que acompanha a tela (cai uns 25% no notebook).
4. Nenhum texto do miolo maior que o do menu lateral, fora título e número de destaque.
5. Slides (RPS/RPM): o slide é uma folha 1280×720 ampliada. No Gerot: corpo 11 px, cabeçalho 10,5 px, e na tela grande a letra não passa de 12 px reais (cabeçalho 11,5).
6. Hierarquia vem do tamanho e do peso, não de cinza apagado. Texto secundário do escuro: `#C9D0DD`, `#A9B1C0`, `#7D8596`.
7. Nomes de pessoa em MAIÚSCULO. E-mail em minúsculo.

## 4. Menu lateral

1. Topo: símbolo Fleethub (gira a cada 9 s) + nome do painel + botão de recolher.
2. Seções com rótulo de 9 px em caixa alta (Visões, Atalhos, Ações). Itens com ícone laranja de 14 px, 12,5 px peso 500.
3. A primeira visão de todo painel chama-se **Resumo Gerencial**.
4. Atalhos: Gerar apresentação, Gerar PDF, Modo TV. Ações de reunião (Apresentar, Gerar PDF, Gerar PPT, Salvar reunião) ficam na lateral, não em cima do palco.
5. **Voltar ao Hub** fica no rodapé, logo acima do usuário, em todo painel. Sub-hub ganha antes dele o "Voltar a ...".
6. Toda linha do menu com a MESMA distância. Sem margem extra em um item solto.
7. O menu não rola: as linhas encolhem para caber (`ajustaLat`).
8. Só entra no menu o que tem uso. Item que "polui" sai.
9. Recolhido, vira ícones com dica no hover.
10. **O menu é um só em todo painel** (o `mobile.js` aplica): mesma distância entre todas as linhas, botão de recolher e expandir em laranja, e quando o menu não cabe na altura (notebook) as linhas encolhem juntas e a letra cai para 12 px (linha abaixo de 28 px) ou 11,5 px (abaixo de 23 px). Nunca rolar nem cortar.
11. Lista numerada no menu (slides das reuniões): número com ponto, em laranja (`1.`, `2.`). Capa é 1 e Sumário é 2; o conteúdo segue do 3.
12. Menu recolhido: os ícones ficam e a lista numerada mantém os números, clicáveis.

## 5. Topo e filtros

1. Filtros do topo SEMPRE numa linha, em toda largura (o `topoCabe()` do `mobile.js` aperta; nunca quebram para baixo nem passam por cima do título).
2. Desenho do filtro = Visão Financeira: ícone de 13 px na frente, nome 12,5 px peso 500, sem fundo, sem borda, sem caixa alta, sem setinha.
3. **Ano é o primeiro filtro** de todo painel. Vigência lista só os meses dos anos marcados.
4. Vigência: da mais recente para a mais antiga, só meses com realizado, abrindo no último mês com realizado e acompanhando o dado novo (`_vigAuto`).
5. Todo filtro é multi-select com busca, "Todos" e contagem laranja. As opções de um filtro seguem o que está marcado nos outros.
11. Cartas: filtro **Posse** (Próprias · Locadas · Não identificada) depois do Placa, pelo campo Empresa locadora do Freightech (CONLOG ou vazio = própria).
6. Unidade aparece só pela SIGLA (CBA, MCC), sem tier. O projeto separa o tier. Na tela, ANG aparece ANH e GNA aparece GOI. Exceção: FCA · Admin e Aderência ao Processo mostram CBA e MCC por tier (CBA T1, CBA T1 WH, CBA T2, MCC T1, MCC T2).
7. Filtro que só vale numa visão aparece só nela. Filtro de recorte dos dados (vigência, unidade, projeto, situação...) é UM conjunto só e vale em TODAS as visões do painel que mostram esses dados, com a mesma escolha (Compra de Pneus: Resumo Gerencial e Pedidos).
8. **Os filtros ficam na linha do título**: o centro dos filtros é o centro do título (não o do bloco título + subtítulo). O que fica ao lado deles (tema, ações) alinha ao mesmo centro.
9. Busca de tela não aceita preenchimento automático do navegador.
13. **Padrão em todo painel:** ranking ou tabela por unidade de um Resumo (ao lado do gráfico): com filtro de Unidade, mantém TODAS as unidades e a filtrada só fica em evidência (negrito, as outras apagadas); cards e gráfico seguem o filtro. Vale também nas visões de ranking por unidade, não só no Resumo: Scorecard (Destaques, Ranking e Evolução) e Aderência ao Processo (Destaques, Ranking e Mês a mês; a linha Rede é de todas). Hoje: esses dois, Frota de Elite (Ranking Geral), Rouba Margem e Erros de Abastecimento.
12. Topo SEM filtro (ou visão que esconde os filtros): o botão de tema e as ações ficam à DIREITA, no centro do título, como nos painéis com filtro. Nunca colados no título.
14. Filtro mínimo de todo painel, pelo que ele mostra: Ano e Vigência (tem mês) · Unidade (tem unidade) · Tier (tem T1 e T2) · Projeto · Placa (tem linha por placa) · Pacote antes de Conta (tem conta). Painel novo nasce com eles.
15. Filtro Unidade num ranking: a tabela mantém TODAS as unidades na posição real do ranking inteiro, com as marcadas em evidência (5.13), inclusive no Frota de Elite; pódio e premiação não seguem o filtro (ele some nessa visão).
16. Filtro que a fonte não abre (custo do DRE por placa, na Árvore Seara): o número fica com traço e a nota embaixo diz o porquê. Nunca ratear.
10. Gestão à Vista: Unidade, Projeto e Placa no topo, valendo em toda visão (tabelas e cards). As placas listadas seguem o projeto marcado. Com filtro de projeto ou placa o pé do card fica sem MoM, YTD e Evol. (a foto diária é por unidade).

## 6. Toggles (botões de troca)

1. Quadrados, translúcidos, filete de 1 px. Ativo: fundo laranja com texto escuro.
2. **Todos do mesmo tamanho**: grade de colunas iguais, da largura do maior rótulo. Vale para qualquer grupo de botões lado a lado.
3. Sem anel de foco (foco pelo teclado = filete laranja).
4. Toggles da visão ficam no topo, ao lado dos filtros. Ações de página ficam na lateral.
5. Etiqueta (situação, perfil) não é toggle e não leva o desenho de toggle.
6. Em caixa: grupo de escolha única vira botões do mesmo tamanho (status do FCA, situação do usuário).

## 7. Cards

1. **Nenhum número solto fora de card.** Hero vira card.
2. Anatomia fixa: título em cima, valor logo abaixo, linha pequena presa no pé, variação (▲▼) embaixo.
3. Número grande na cor do texto, com o **farol (bolinha) ao lado**. A cor não vai na letra. Só a seta é pintada.
4. Fileira de cards com todos do mesmo tamanho (colunas iguais, o principal não é mais largo). Altura da fileira no deck `clamp(150px,19.5vh,200px)`; card não estica para tapar buraco. Com mais de 8 cards, o principal ocupa a altura de duas linhas e os outros ficam ao lado em duas linhas, todos da mesma largura.
5. O que fica embaixo de uma fileira de cards usa as MESMAS colunas dos cards (bordas batendo, vão de 12 px).
6. Cards do Resumo Gerencial: dois com os componentes do número principal + Melhor e Pior unidade vs remunerado.
7. Sem card dentro de tabela e sem card dentro de card.
8. Nome longo corta com reticências e fica inteiro na dica.
9. Conteúdo do card sempre alinhado à esquerda, nunca centralizado. Card de indicador traz no pé a variação: `MoM` (último mês contra o anterior) e `Evol.` (último mês contra o primeiro do recorte), **lado a lado numa linha só, em % inteiro (sem casa decimal)**; se não cabe, a letra da linha encolhe, não quebra. **Todo item do pé tem seta** (▲ ou ▼): pintada quando variou, neutra quando arredonda a 0%; traço só quando não existe base para comparar (e aí se busca a base, não se deixa o traço). Esse é o padrão de cards de todo Resumo Gerencial. No Gestão à Vista (foto do dia) o pé é `MoM` (hoje contra o fechamento do mês anterior) e `YTD`; o card principal e os cards das visões levam `MoM · YTD · Evol.`. **O `YTD` é o VALOR acumulado do ano em % (média dos fechamentos mensais e de hoje) com a seta pela META: ▼ vermelho abaixo da meta, ▲ verde na meta ou acima.** A meta vai na dica do card.
12. Card em AV (% da receita): MoM e Evol. são a diferença em pontos percentuais (`▼ 0,43 pp`), não variação em %.
10. O mesmo valor não aparece duas vezes no card (ex.: o % ao lado do número e de novo embaixo).
11. Contagem por faixa (Bloquear · Recapar · Regular · Bom; Em dia · Atenção · Vencidas) é card na fileira, nunca fileira de etiquetas coloridas em cima da tabela. Legenda de faixas em pílulas coloridas também não.
13. Resumo com um número geral e contagens (FCA · Admin, FCA da unidade, Plano de Ação, Planner): o formato é o do Frota de Elite, cardzão do geral à esquerda com a altura de dois andares e os outros cards em duas linhas ao lado; os gráficos ficam com o resto da altura. Os cards têm todos a MESMA largura (4 colunas iguais, vão de 12 px), para a divisa do meio bater com a divisa entre os dois gráficos.

## 8. Tabelas

1. Padrão = `table.dre` da Visão Financeira: 12 px, cabeçalho no tom `--cabec`, filete entre as linhas, sem cantos, sem linha vertical.
2. **Tabela solta, sem card atrás.** Exceção: tabela ao lado de gráfico fica em card.
3. Cabeçalho alinhado com o conteúdo: texto à esquerda, número à direita.
4. **Nunca barra de rolagem horizontal.** A tabela se ajusta (aperta, quebra cabeçalho, reticências com dica).
5. Mesmo vão entre as colunas (`tabela-vao.js`); coluna com a largura do maior dado.
6. Linha Total no tom do cabeçalho, somando toda coluna numérica.
7. Título que repete o nome da visão fica escondido. Texto explicativo vai EMBAIXO da tabela, nunca em cima. Em cima só os botões de troca, à direita.
8. Pílula e etiqueta dentro de tabela viram texto (cor só na letra) ou farol redondo com texto preto. Sem fundo, a letra nunca fica na cor escura que ia sobre o fundo (some no tema escuro): cor do texto ou a do resultado.
9. Unidade e Projeto são sempre duas colunas, e Unidade e Placa também (nunca `Unidade · Placa` numa célula). Papel, situação e observação são coluna, nunca etiqueta colada no nome. Tabela agrupada (unidade com vários pacotes): o nome do grupo vai só na 1ª linha, em coluna própria, sem `rowspan`.
10. Linhas na altura padrão; não esticar linha para ocupar altura.
11. Ranking e bottom sempre do pior para o melhor.
16. Visão que é uma tabela com totais (Custos do Gestão à Vista) não repete os totais em cards: o total é a linha totalizadora da tabela, presa no pé.
12. Diferença se escreve **Δ** (Δ, Δ %, Δ pp, Δ YTD). ▲▼ só como seta de subiu/desceu ao lado de número.
13. **TODA tabela ordena clicando em QUALQUER cabeçalho**, com a ordem mantida no redesenho. Tabela em blocos (FCA, um `tbody.fg` por fato) ordena pelo bloco inteiro; tabela com linha de título no meio ordena dentro de cada grupo. `data-no-sort` só na matriz com subtotais (Projeção Orçamentária) e em tabela com ordenação própria. Página com tabela inclui o `sortable-table.js`. Conferir: `scripts/ordena-teste.mjs` (com dados reais: workflow Layout Check, `modo=ordena`).
14. Célula editável: fundo laranja 7%, borda tracejada.
15. Tabela com mais de 1.000 linhas no banco: ler paginado, nunca com um `select` só.
17. Matriz agrupada (Projeção Orçamentária: Unidade · Projeto · Pacote · Conta nas linhas): linha fina vertical CONTÍNUA (não pontilhada) depois de cada coluna de grupo e do Acum; o grupo não tem filete por dentro (a célula de Unidade, Projeto e Pacote só fecha quando o grupo acaba); totalizador de cada unidade no tom do cabeçalho, sem linha vertical por cima, e o Total geral preso no pé.
18. Matriz de desconto ou perda (Rouba Margem): débito (saiu da margem) aparece NEGATIVO em vermelho; crédito (a favor) aparece POSITIVO em verde. Negrito só nas totalizadoras (linha Total e coluna Acum); as células de mês não têm negrito.

## 9. Gráficos

1. Barra padrão (Km/L mensal, Painel KM): preenchimento translúcido .65, contorno sólido de 1 px, cantos de 3 px; mês em foco .85, fora do foco .2; rótulo em cima só no foco.
2. Eixo X dos mensais: os 12 meses do ano em foco, jan a dez.
3. Eixo Y se ajusta aos dados (régua do FCA: piso = min(menor − 45% da amplitude, 82% do menor); teto = max(maior + 18% da amplitude, 104% do maior)). Não partir do zero quando achata. Não travar em 100%.
4. Meta em linha tracejada. Realizado laranja sólido, Remunerado azul tracejado, Orçado cinza tracejado.
5. Barras empilhadas: 1ª série laranja, as outras em escala de cinza.
6. Série condicional (verde/vermelho) tem legenda neutra.
7. Legenda própria no card, não a do Chart.js. Dica escura com título laranja.
8. Gráfico tem teto de altura; a sobra de altura é dividida entre cards e gráficos, nunca despejada num só.
9. Grade de gráficos usa `minmax(0,1fr)` (senão o canvas segura a coluna e estoura a tela).
10. Gráfico e tabela grande não dividem a mesma visão: cada um na sua (salvo pedido). O Resumo Gerencial é cards e gráficos; a tabela de aderência (por conta, unidade, origem) mora na visão Ranking (FCA · Admin, FCA da unidade, Plano de Ação e Planner).
11. Lista de ranking "nome + valor" não precisa de barrinha nem badge. Limpo.
12. Rótulos de dinheiro: 842 · 12,3 mil · 468 mil · 1,25 mi. Sem "R$" e sem "k".
13. Gráfico com rótulo em todas as barras não tem linhas de grade nem eixo Y.
15. Rótulo do eixo X não fica colado: com menos de 80 px por mês sai só o mês (`JAN`, `FEV`), sem o ano.
14. Gráfico mensal de referência = Evolução mensal da Aderência ao Processo: UMA série de barra larga, pintada pela faixa (aderência) ou pelo resultado (vermelho/verde), mês em caixa alta (`AGO/26`), meta tracejada. Mais de um indicador: seletor do indicador no canto do card, nunca séries lado a lado em cor fixa.

## 10. Números e textos

1. Formato pt-BR. Dinheiro compacto: mil, mi, bi, sem "R$" e sem "k", em card, tabela e texto (842 · 12,3 mil · 468 mil · 1,25 mi). Percentual inteiro nos deltas, salvo pedido.
2. Mês na tela: `OUT/26` (ou `out/26` em subtítulo). Quinzena e semana como o painel já usa.
3. Real e Rem (não Realizado/Remunerado) em coluna e legenda; por extenso só no card principal.
4. "Dados até dd/mm" quando o dado é parcial. "Tela carregada" não é idade do dado.
5. Nada de texto explicativo solto na tela. Explicação vai na dica (`title`) ou embaixo.
6. Sem jargão estatístico na tela da operação (r, p, β).
7. Sem "IA", sem traço colorido na lateral de caixa, sem emoji.
8. Nomes curtos que ainda se entendem nos rótulos de gráfico; o nome inteiro na dica.

## 11. Caixas que abrem por cima

1. Desenho do deck (`caixa-deck.js`): quadrada, filete, opaca, sem cantos por dentro.
2. Clicar na linha abre a caixa; a tabela é só leitura. Edição é na caixa.
3. Grava sozinho, com "Salvo ✓" no rodapé. Excluir, + ação e + causa são links discretos à esquerda.
4. Ação do FCA e do Plano de Ação abrem sempre na mesma caixa (`FcaCaixa`): 1180 px, Causa e Ação lado a lado, responsável em lista, status em botões.
5. Lista de itens em caixa (participantes, agenda): uma linha por item, com os campos e o remover, sem marcador na frente (o "–" fica só no slide); nunca texto livre com "|".
6. Caixa grande o bastante para ver tudo sem rolar na tela dele. A caixa não ganha barra de rolagem por excesso de conteúdo: esconde o excedente com "+ N".
7. Esc fecha. O número da causa e da ação é travado.
9. **Tamanho da caixa**: a do FCA é 1180 px; a de lançamento (Carta de Custos e Carta · API) é 940 px. Pediu caixa maior: ela cresce na LARGURA e na ALTURA, na mesma proporção, com os campos nos MESMOS lugares; nunca só para os lados e nunca rearranjando.
10. Carta · API: o rateio é entre GRUPOS na mesma placa (freio e embreagem na mesma nota), nunca entre placas. O que não foi para outro grupo fica no primeiro.
11. Carta · API, custo retroativo: custo sem NF passa sozinho para o mês seguinte até a NF entrar (OC cancelada não passa). Nas tabelas de Custos a coluna "Retroativo" fica antes de Quantidade e de Valor; em Lançamentos, o mês da RC com farol (vermelho = falta justificar). Todo retroativo exige a justificativa do gestor no mês (de dez/26 em diante).
12. Carta · API: a conta se altera na caixa, à direita do Grupo. Toda conta alterada aparece na visão Contas Alteradas, com a conta antiga e a alterada.
8. Carta de Custos: digitar a placa escolhe sozinho o projeto do ativo (Ginfo); continua dando para trocar.

## 12. Slides e reuniões (RPS e RPM)

1. RPS e RPM têm o MESMO palco: 8 px de margem, slide 16:9 no meio da altura, tema ao lado do slide, ações na lateral. Mesmas dimensões nas duas.
2. O slide tem moldura. Nada flutuando por cima do slide.
3. Navegação: a lateral lista os slides e as setas do teclado passam. Na RPM a navegação "‹ 5 de 13 ›" fica na margem de baixo, acima da linha de aviso (nunca por cima dela).
4. Slides no estilo branco: sem card atrás, linhas finas separando blocos, sem cantos, fundo liso e marca d'água.
5. Slides de resumo no arranjo do Financeiro: card do resultado à esquerda, gráficos à direita; todo resumo tem YTD.
6. Cabeçalho de tabela de slide `#1C2128` no escuro e `#2A2A2A` no claro, sem linha vertical. Status e prazo = texto + farol redondo.
7. Gerot: linhas, cabeçalho e Score com a mesma altura; com a semana aberta só o cabeçalho cresce, o Score nunca. Dia = só a letra colorida; semana = só o fundo.
8. Gerot: numeração do book do DPO/VPO; cada linha classificada IC ou IV (IC = resultado; IV = causa, embaixo do IC). **A linha do IC é inteira em negrito; as dos IVs não têm negrito nenhum.** A meta do tempo do checklist e do tempo médio da conformidade é da unidade (Personalizar indicadores).
16. Gerot: unidade com até 24 linhas (com o Score) fica num slide só, com a letra em 11 px; acima disso, três slides (Gerot 1 · 2 · 3).
17. Gerot de unidade fora do Ginfo (Anhanguera): só os indicadores que ela já tem (nada de linha vazia para lançar à mão) e SEM a numeração do book do DPO/VPO; cada linha leva só IC ou IV e o nome. As Preventivas da Seara têm os IVs Montadora, Frio e Alinhamento (lidos do painel Preventivas Seara).
9. Filtros da reunião moram no cabeçalho do slide, com o Ano junto do período (RPS: `2026 · S51 · 14/12 a 20/12`; RPM: `Outubro / 2026`, o mês abre a Vigência e o ano abre o Ano).
10. Apresentar, PDF e PPT saem do mesmo desenho, no tema da tela. No Apresentar o cursor é o normal (mãozinha no que é clicável); o círculo do ponteiro só com a tecla P.
11. Capa, sumário, divisórias e encerramento: os aprovados. Não redesenhar. As divisórias de capítulo (entrecapas) e o Encerramento só entram no PDF, no PPT e no Salvar reunião; na tela (lateral, prévia, Apresentar) não aparecem.
12. Logo e marca: só arquivo oficial que ele mandar. Não desenhar logo.
13. Calendário de Manutenção e DTO: o item se arrasta para o dia (do "Sem dia definido" ou de outro dia). Todo dia do calendário mostra dia e mês (`22/12`), nunca uns só com o dia e outros com dia e mês. Na tela grande a letra do calendário não passa de 12 px reais (item 11,5).
14. Todo cabeçalho de grade nos slides (tabela ou calendário) usa o fundo dos cabeçalhos (`#1C2128` no escuro, `#2A2A2A` no claro), com a letra clara.
15. No tema escuro o slide tem o fundo da página (`#0B1116`); o menu ao lado é `#070B0F`.

## 13. Responsivo

1. Nada sai do lugar em tela nenhuma: sem texto por cima de texto, sem elemento fora do card, sem rolagem lateral.
2. O notebook (1366×768 e 1536×730 com escala 125%) é tão importante quanto o monitor. Conferir os dois.
3. Celular: `@media(max-width:860px)`, lateral vira fileira, gráfico e tabela com altura explícita.
4. Mesma largura do menu, mesma cor de texto e mesmos espaçamentos em todos os painéis.

## 14. Exportações

1. Todo painel exporta Excel, PNG e PDF. Botão direito na tabela, gráfico ou card abre o menu de exportar.
2. PDF na lateral (Atalhos): capa + uma página por visão, no tema da tela; tabela que não coube sai paginada.
3. Função que existia no painel antigo continua no novo.

## 15. Dados (resumo; detalhe no PADROES.md)

1. Painel lê do banco, não do Google Sheets.
2. Tabela nova com `unidade`: RLS com `fca_has_unit()`, nunca `= fca_my_unit()`.
3. Coluna de autoria: `references auth.users(id) on delete set null`.
4. Login vencido devolve lista vazia sem erro: renovar (`GvizCache.renova()`) antes de ler; lista vazia conta como falha.
5. Mês em aberto não entra em indicador que divide custo por km.
6. Robô que grava: aviso de falha e entrada na lista do painel Saúde.
7. Regra de negócio se mede com os dados reais antes de mudar.
8. Ação cancelada não entra na aderência (nem como não iniciada).
9. O Gerot só mostra o que a unidade TEM: indicador de outro tier (Empurrada em quem não é Empurrada), de equipamento que ela não tem (empilhadeira) ou sem nenhuma leitura dela não vira linha vazia; a linha não aparece. Vale no Gerot, nos KPIs da TOR e na lista de indicadores do DTO. O IV Disponibilidade DU só aparece quando a unidade também tem Disponibilidade WH (sem empilhadeira ele repete o IC).
10. O mesmo indicador em dois painéis usa a mesma conta. Na Aderência ao Processo o FCA conta no mês em que é preenchido, o seguinte ao da vigência (dez/26 lá = FCA de nov/26 do FCA · Admin).
11. Filtro não relê o que já leu: mês lido fica guardado (`CartaCalc.porMes`) e só o que falta vai ao banco; as leituras saem juntas. Fonte secundária (DRE) nunca segura a tela: ela aparece e o resto entra depois. Pedido ao banco tem prazo.
12. Dia útil = segunda a sexta, fora feriado nacional (`assets/feriados.js`). Feriado, sábado e domingo nunca contam contra a unidade em aderência de preenchimento.
13. Preventivas Seara: Alinhamento é de 6 em 6 meses, controlado na visão Alinhamento do painel; ele é IV das Preventivas e não entra na aderência geral (Montadora + Frio).
14. Unidade fora do Ginfo (Anhanguera) entra nos painéis de nota com o que ela TEM: no Scorecard, Disponibilidade (app), Preventivas (painel Seara), pneus (Prolog), Consumo e R$/L (Seara), FCA e Custos; o que ela não tem fica sem nota e o peso é repartido.
15. Quebra Grande = lançamento da Carta acima de 10% do valor do ativo no Freightech. Na Anhanguera, que não tem valor de ativo, é acima de 10% do orçado da conta no mês.
16. Nota do DPO (pilar Frota) = a "Jornada do Pilar" do checklist, COM a trava de nível: Sim de Entrega e Armazém somados; nível 0 exige 100%, níveis 1 e 2 exigem 80% e o nível 3 exige 70% para liberar o seguinte; os Sim de nível bloqueado não contam; o divisor é o total de requisitos aplicáveis. Nunca o % de todos os Sim sem a trava.
17. Erro de abastecimento (painel Erros de Abastecimento) sai de um motor só, `assets/erros-abast.js`: cada abastecimento de diesel das APIs é conferido contra o anterior da mesma placa e contra o tanque. Todo salto de hodômetro (rodou mais do que o tanque permite) é erro, mesmo quando o abastecimento seguinte continua do valor alto. O abastecedor é o motorista das APIs: grava-se só o nome, nunca o CPF. Unidade cujo tanque interno ainda não chega pelas APIs fica fora do % de erro até chegar: Campo Grande entra de 01/01/2027 em diante e só com o Gasola (`DESDE_UNI`); meia dúzia de abastecimentos de posto externo não representa a unidade.

## 16. Materiais (PDF e deck para mandar a alguém)

1. **O padrão de material é o layout Fleethub dos slides do Plano de Trabalho**, não o branco do DriverPro: folha 1920 × 1080, fundo escuro `#1B1B1B`, kicker laranja espaçado em caixa alta, título 62 px, cards quadrados translúcidos com filete, tabela solta com cabeçalho laranja espaçado e total no tom `#2A2A2A`, símbolo Fleethub de marca d'água à direita, logo Fleet Hub embaixo à esquerda, número da página à direita. Montserrat.
2. **Usar sempre o gerador pronto**: `docs/material-fleethub/material.mjs` (capa, slide, numeros, card, tabela, nota) e `node scripts/material-render.mjs entrada.html saida.pdf`. Não desenhar layout novo para material.
3. O layout branco do DriverPro (`docs/driverpro-apresentacao/`, `docs/analise-freightech/deck-base.mjs`) é só dos materiais do programa DriverPro e dos que já nasceram nele.
4. Valem as regras do portal: sem cantos arredondados, sem traço colorido na lateral de caixa, cards do mesmo tamanho, dinheiro sem "R$" (a unidade vai no rótulo ou no cabeçalho), texto direto, sem parágrafo explicativo solto.
5. Material calendarizado: uma página com os 12 meses (linha por item, barra no mês), separando o que tem mês definido do que é proposta a confirmar.
6. O script com os dados reais fica fora do repositório; o PDF vai no chat e no OneDrive. Guardar no OneDrive todo material entregue, para existir depois.
7. **Pediu um slide, entrega só o slide**: um PDF de uma página com ele, não o material inteiro gerado de novo.
8. Linha de total em material: soma toda coluna numérica, inclusive cada mês do calendário, e a grade vertical dos meses não passa por cima do fundo do total.

---

## CHECKLIST ANTES DE PUBLICAR UMA TELA

- [ ] Mexi só no que foi pedido? Nada inventado, nada aprovado removido?
- [ ] A tela irmã (RPS × RPM, Admin × unidade) recebeu a mesma mudança, com as mesmas dimensões?
- [ ] Toggles e botões lado a lado do mesmo tamanho?
- [ ] Filtros numa linha, no desenho da Visão Financeira, Ano primeiro?
- [ ] Nenhum número fora de card; cards do mesmo tamanho; farol ao lado do número?
- [ ] Tabela no padrão: solta, ordena em todo cabeçalho, cabeçalho alinhado, sem rolagem horizontal, Total, texto explicativo embaixo, Δ?
- [ ] Gráfico no padrão de barra, eixo ajustado, legenda neutra?
- [ ] Mesma distância entre as linhas do menu; Voltar ao Hub no rodapé?
- [ ] Nenhuma letra do miolo maior que a do menu?
- [ ] Medido em 1366×768, 1600×900, 1920×1080 e 1934×940, claro e escuro, sem rolagem e sem nada fora do lugar?
- [ ] Teste do painel verde, build subido, deploy conferido?
- [ ] Material (PDF/deck): feito pelo gerador `docs/material-fleethub/material.mjs`, no layout Fleethub escuro?
- [ ] Regra nova dele registrada neste arquivo?
