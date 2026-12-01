# Layout novo — guia para aplicar em outro app

Guia do layout criado no Fleethub (dez/2026), escrito para ser reaproveitado em outro produto com **outra identidade**. As regras de estrutura, card, tabela e espaçamento valem como estão; **cores, fonte e logo são da marca nova** e entram pelos tokens da seção 2.

A ideia em uma frase: **tela plana e silenciosa, onde só o dado e a cor da marca chamam atenção, com o símbolo da marca grande e apagado ao fundo.**

---

## 1. Princípios

1. **Fundo liso.** Uma cor só na página. Sem degradê, sem textura, sem moldura em volta do app, sem vidro (`backdrop-filter`), sem sombra.
2. **Tudo quadrado.** Cards, tabelas, botões de troca e menus com canto reto (`border-radius: 0`). Exceções: avatar e pílula de contagem.
3. **A separação é um filete de 1 px**, nunca sombra nem bloco de cor forte.
4. **Card quase transparente.** O card é só um leve degrau sobre o fundo, para o símbolo de trás continuar aparecendo através dele.
5. **Uma cor de destaque** (a da marca), usada em pouco lugar: subtítulo, item ativo, contagem, ícones do menu. Nunca em texto corrido nem em fundo de card.
6. **Verde e vermelho só para resultado**, e só na seta e no número do desvio. O valor principal fica sempre na cor do texto.
7. **Hierarquia por tamanho e peso**, não por cor: título 40 px, número do card 30 px, rótulo 13 px, apoio 11 px.
8. **A página não rola no desktop.** O conteúdo divide a altura disponível; quem rola, se precisar, é a tabela por dentro.
9. **Claro e escuro são o mesmo desenho** com os tokens trocados. Nada muda de lugar.

---

## 2. Tokens (trocar pelos da marca)

```css
:root{                         /* ESCURO */
  --bg:    #1B1B1B;            /* fundo da página */
  --side:  #232323;            /* menu lateral: um degrau acima do fundo, SÓLIDO */
  --card:  rgba(255,255,255,.045);   /* card: branco quase transparente */
  --brd:   rgba(255,255,255,.10);    /* filete de 1 px */
  --cab:   #2A2A2A;            /* cabeçalho e linha Total das tabelas */
  --txt:   #F2EFE8;            /* texto principal */
  --txt2:  #B8B4AC;            /* rótulos */
  --txt3:  #8C8880;            /* apoio, legenda, referência */
  --marca: #F97316;            /* cor de destaque — TROCAR */
  --ruim:  #E57A5C;            /* desvio contra */
  --bom:   #8DBF82;            /* desvio a favor */
  --pop:   #262626;            /* menus suspensos: sempre OPACOS */
}
body.claro{                    /* CLARO */
  --bg:    #F3F2EE;
  --side:  #E8E7E1;            /* um degrau ABAIXO do fundo */
  --card:  rgba(28,27,25,.05); /* card: CINZA translúcido (branco some no fundo claro) */
  --brd:   rgba(15,23,42,.12);
  --cab:   #E9E8E3;
  --txt:   #1C1B19;
  --txt2:  #4F4C47;
  --txt3:  #86827A;
  --ruim:  #C4553A;
  --bom:   #3E8E4A;
  --pop:   #FFFFFF;
}
```

Como adaptar para outra marca:

- **`--bg`**: um neutro levemente puxado para o tom da marca (aqui é um cinza quente). No claro, um off-white; no escuro, quase preto. Nunca branco puro nem preto puro.
- **`--side`**: o mesmo tom do fundo, um degrau de diferença (mais claro no escuro, mais escuro no claro).
- **`--card`**: no escuro, branco a ~4,5%; no claro, **escuro a ~5%**. Card branco sobre fundo claro fica invisível.
- **`--marca`**: uma cor só. Se a marca tem duas, a segunda entra apenas em gráfico.
- **`--ruim` / `--bom`**: tons um pouco dessaturados, para não brigarem com a cor da marca.

Fonte: uma família só, sem serifa, com pesos 500, 600, 700 e 800 (aqui, Montserrat).

---

## 3. Estrutura da tela

```
┌──────────┬───────────────────────────────────────────────┐
│          │  Título (40 px)                    filtros  ☼ │
│  menu    │  SUBTÍTULO NA COR DA MARCA                    │
│ lateral  │                                               │
│  264 px  │  [card] [card] [card] [card]        ╭──────╮  │
│          │                                     │ logo │  │
│          │  [ gráfico ]      [ gráfico ]       │ ao   │  │
│          │                                     │fundo │  │
│  voltar  │                                     ╰──────╯  │
│  usuário │                                               │
└──────────┴───────────────────────────────────────────────┘
```

- O app ocupa a janela inteira (`inset: 0`), sem borda e sem canto arredondado.
- **Margens do miolo: 28 px dos lados e 28 px embaixo**, iguais. Topo: 24 px.
- **Vão entre blocos: 12 px**, o mesmo entre cards e entre cards e gráficos. Não somar `gap` com `margin`: o vão dobra.
- Um respiro de ~10 px entre o subtítulo e a primeira fileira de cards.

### Título

```css
h1{font-size:40px;font-weight:600;letter-spacing:-.6px;line-height:1.1;color:var(--txt);}
.sub{font-size:12.5px;font-weight:500;letter-spacing:2px;color:var(--marca);margin-top:12px;}  /* período, atualização, fonte */
```

O subtítulo é o único texto na cor da marca. Ele carrega o contexto (período, data da atualização), não um slogan.

### Menu lateral

- Fundo `--side` sólido, com `border-right: 1px solid var(--brd)`. Sem blur, sem sombra.
- Topo: símbolo + nome. Seções com rótulo pequeno em caixa alta (9 px, espaçado).
- Item: ícone de 14–15 px + rótulo de 12,5 px peso 500. Ativo = fundo `--hover` (texto a 6–7% de opacidade) e peso 600. Sem barra colorida ao lado.
- Rodapé fixo: "Voltar" e o usuário (avatar redondo na cor da marca).
- Recolhe para uma coluna só de ícones.

---

## 4. Cards de número

Card = caixa quadrada, fundo `--card`, filete `--brd`, sem sombra.

```css
.card{background:var(--card);border:1px solid var(--brd);padding:16px 20px 14px;
      min-height:138px;display:flex;flex-direction:column;}
.card .t{font-size:13px;font-weight:500;color:var(--txt2);}            /* rótulo, caixa normal */
.card .v{font-size:30px;font-weight:800;color:var(--txt);line-height:1.1;padding:4px 0 3px;}
.card .s{font-size:11px;font-weight:500;color:var(--txt3);}            /* referência */
.card .d{margin-top:auto;padding-top:8px;font-size:12.5px;font-weight:600;color:var(--txt3);}  /* desvio, preso ao pé */
```

Ordem dentro do card, de cima para baixo:

1. **Rótulo** ("Receita líquida") — caixa normal, nunca CAIXA ALTA.
2. **Valor** grande, sempre na cor do texto.
3. **Referência** pequena logo abaixo ("Meta 1,20 mi", "Mês anterior 980 mil").
4. **Desvio** no pé: `▲ 396 mil · ▲ 7,6%` — só a seta e o número coloridos.

Regras:

- Fileira em grade de colunas iguais: `grid-template-columns: repeat(4, minmax(0,1fr))`. O `minmax(0,…)` impede um nome comprido de alargar o card.
- Todos os cards da fileira com a mesma altura; o desvio fica alinhado no pé pelo `margin-top:auto`.
- Altura fixa para a fileira; o que sobra da tela vai para os gráficos.
- Sem linha divisória dentro do card, sem ícone decorativo, sem fundo colorido.

---

## 5. Gráficos

- O gráfico mora num card igual ao dos números (mesmo fundo, mesmo filete), com `padding: 12px 16px 10px`.
- **Título 14 px peso 700**; legenda abaixo, **menor e mais fraca** (10,5 px, `--txt3`), com respiro de 7 px. Título e legenda nunca colados.
- Sem subtítulo que repete o título.
- Barras: preenchimento translúcido com contorno de 1 px na cor cheia, canto reto. Período em foco forte, os outros apagados.
- Eixo de valor ajustado aos dados (não parte do zero quando os valores são próximos). Pouca ou nenhuma grade.
- Rótulo de dado em cima da barra, na cor do texto. Cor de resultado só na barra.
- Gráfico de composição ou cascata pode ficar **sem card**, direto no fundo.
- Coluna de grade com gráfico: `minmax(0,1fr)` e `min-width:0` no card, senão o canvas não encolhe quando a janela diminui.

---

## 6. Tabelas

A tabela fica **direto no fundo**, sem card atrás.

```css
table{width:100%;border-collapse:collapse;font-size:12px;}
thead th{background:var(--cab);color:var(--txt2);font-size:11px;font-weight:700;
         padding:9px 12px;text-transform:uppercase;letter-spacing:.4px;white-space:nowrap;}
td{padding:9px 12px;border-bottom:1px solid var(--brd);color:var(--txt);white-space:nowrap;}
tr.total td{background:var(--cab);font-weight:700;}
td.num,th.num{text-align:right;}
```

Regras:

- **Cabeçalho alinhado com o conteúdo**: texto à esquerda, número à direita.
- Só filete horizontal entre as linhas. **Nenhuma linha vertical.**
- Linha Total no mesmo tom do cabeçalho.
- 1ª coluna (o nome) com peso maior; números com peso normal.
- Desvio: o valor na cor do resultado, ou só a seta colorida quando a célula já tem fundo.
- **Nunca barra de rolagem horizontal.** Coluna que não cabe sai da tabela ou vai para um detalhe.
- Botões de troca (por categoria, por loja…) ficam **acima da tabela, à direita, a 12 px dela** — nunca colados.
- Texto explicativo vai **embaixo** da tabela, nunca em cima.
- Título de tabela que repete o título da tela não aparece.

---

## 7. Filtros e botões

- Filtros no topo, à direita do título: **botões-texto fantasma** (ícone + rótulo, sem caixa), que abrem um menu com busca e opção "Todos". Quantos estão marcados aparece numa pílula pequena na cor da marca.
- Menu suspenso: fundo `--pop` **opaco**, filete, sombra discreta. É o único lugar com sombra.
- Botões de troca (toggle): pequenos e no padrão de card (quadrados, fundo `--card` translúcido, filete de 1 px); o ativo preenchido com a cor da marca (`--acc`) e texto escuro, nunca outra cor.
- Botão de tema (sol/lua) no fim da fileira de filtros.

---

## 8. O logo grande ao fundo

O símbolo da marca aparece **uma vez**, grande, atrás do conteúdo, à direita.

```css
.miolo{position:relative;}
.miolo::after{content:'';position:absolute;inset:0;pointer-events:none;z-index:0;
  opacity:.055;                                   /* 5 a 6%: presença, não leitura */
  background:url(simbolo-preto.svg) no-repeat right 36px center / auto 78%;
  filter:invert(1);}                              /* no escuro, o símbolo preto vira branco */
body.claro .miolo::after{filter:none;opacity:.06;}
.miolo>*{position:relative;z-index:1;}            /* o conteúdo fica por cima */
```

Regras:

- Usar o **símbolo**, não o logo com o nome. Uma cor só (preto), em SVG.
- **Traço grosso.** Símbolo de linha fina some a 5% de opacidade.
- Altura de ~78% da área, encostado à direita com ~36 px de folga, centrado na vertical.
- Opacidade entre 5% e 6%. Acima disso ele compete com os números.
- É por isso que os cards são translúcidos: o símbolo atravessa o card.
- O logo completo (com nome) fica só no topo do menu lateral e na tela de entrada.

---

## 9. Números e desvios

- Número compacto e sem símbolo de moeda quando o contexto já diz: `842` · `12,3 mil` · `468 mil` · `1,25 mi`.
- Desvio sempre com seta: `▲ 7,6%` / `▼ 3,1%`. A seta diz a direção; **a cor diz se é bom ou ruim** (num custo, ▲ é vermelho; numa receita, ▲ é verde).
- Valor e percentual do desvio separados por ponto médio: `▲ 396 mil · ▲ 7,6%`.
- Abreviações de referência com inicial maiúscula e ponto ("Rem.", "Orç.", "Ant.").
- Rótulos em caixa normal. CAIXA ALTA só em cabeçalho de tabela e rótulo de seção do menu.

---

## 10. Botão do assistente (se houver)

Ícone de brilhos cheios (um grande e dois pequenos) na cor da marca, ~34 px, fixo no canto de baixo à direita, sem fundo e sem círculo. Fica no vão entre o conteúdo e a borda, não em cima de um card.

---

## 11. O que não fazer

- Sombra em card, canto arredondado, degradê, vidro fosco, textura.
- Card branco chapado sobre fundo claro (some) ou card opaco (tapa o símbolo).
- Cor da marca em fundo de card, em número ou em texto corrido.
- Valor principal em vermelho ou verde.
- Linha vertical em tabela; tabela com rolagem lateral.
- Legenda colada no título do gráfico; texto explicativo acima da tabela.
- Vãos diferentes entre blocos da mesma tela.
- Página rolando no desktop.
- Elemento decorativo que não carrega informação.

---

## 12. Conferência antes de entregar

- [ ] Claro e escuro conferidos, com o card visível nos dois.
- [ ] Símbolo ao fundo aparece através dos cards e não atrapalha a leitura.
- [ ] Margens: 28 px dos lados e embaixo; vão de 12 px entre todos os blocos.
- [ ] Cards da fileira com a mesma altura e o desvio alinhado no pé.
- [ ] Cabeçalho de cada tabela alinhado com a sua coluna.
- [ ] Nenhuma barra de rolagem na página nem lateral nas tabelas (1366×768 e 1920×1080).
- [ ] Cor da marca só no subtítulo, item ativo, contagem e ícones.
- [ ] Verde e vermelho só em desvio.
