# Planta da obra

Abra **Obras → detalhe → Planta da obra**. No cadastro também é possível marcar a abertura do editor após salvar. O holograma esquemático continua disponível nas obras de placas sem planta personalizada.

## Andares e salvamento

O desenho existente é o **Térreo**. No seletor de pavimento, use **+ Adicionar andar** para criar o próximo piso acima do último. Escolha **Em branco** para desenhar do zero ou **Copiar andar inferior** para reaproveitar paredes, ambientes e vãos. Ao copiar, a cobertura passa ao novo piso e a escada fica no piso original. O limite é de 30 pavimentos por projeto, sujeito ao tamanho máximo de 4 MB por envio.

Desenhe a **Escada** no piso de partida marcando dois cantos. A altura acompanha a parede mais alta desse piso. O andar seguinte mostra **Desce** e desconta o vão da área útil. Confira o alinhamento em **Dividida** ou **3D**. A geometria é ilustrativa e requer conferência técnica.

A edição e as exportações de planta e materiais usam o pavimento selecionado. A maquete, o JSON e a proposta de Casas 70% incluem o conjunto. Na proposta, cada pavimento tem prancha e quadro de medidas.

**Salvar** e **Salvar e sair** gravam todos os andares juntos. **Sair sem salvar** descarta as mudanças desde o último salvamento após confirmação. O rascunho automático fica no navegador, por usuário e obra, enquanto houver espaço. Se a sessão for interrompida, reabra a planta no mesmo navegador para recuperá-lo. Salve a planta antes de registrar a execução manual.

## Primeiro desenho

Para começar com um ambiente retangular, escolha **Cômodo por medidas**. Informe o nome, largura e comprimento entre eixos, altura e espessura das paredes. Confira a área livre estimada e confirme. Para começar em um canto específico, selecione **Cômodo**, toque no ponto da grade e use **Definir medidas**. A direção indica para onde o ambiente cresce.

### Medidas prontas (padrão de mercado)

Tudo já vem preenchido com as medidas mais usadas no mercado; basta clicar e, se precisar, ajustar depois no painel:

- **Paredes:** planta nova nasce com 2,80 m de altura e 0,15 m de espessura (o padrão publicado pela empresa vale por cima). Em **Desenho** há atalhos: parede externa 2,80 × 0,15, parede interna 2,80 × 0,12 e muro 2,00 × 0,15. Planta antiga sem medida mostra a janela de medidas já preenchida.
- **Cômodos:** em **Cômodo por medidas**, um clique preenche nome e tamanho — quarto 3,00 × 3,00, suíte 3,50 × 4,00, banheiro 1,50 × 2,40, cozinha 3,00 × 3,50, sala 4,00 × 5,00, lavanderia 1,80 × 2,00, garagem 3,00 × 5,50.
- **Portas** (peitoril 0): interna 0,80 × 2,10 (já vem escolhida), entrada 0,90 × 2,10, banheiro 0,70 × 2,10, de correr 1,20 × 2,10, dupla 1,60 × 2,10.
- **Janelas:** quarto e sala 1,20 × 1,20 com peitoril 1,00 (já vem escolhida), sala ampla 1,50 × 1,20 / 1,00, cozinha 1,20 × 1,00 / 1,10, banheiro basculante 0,60 × 0,60 / 1,50, porta-janela 1,50 × 2,10 / 0.
- **Aberturas:** passagem 0,80 × 2,10 (já vem escolhida), passagem larga 1,20 × 2,10, passa-pratos 1,00 × 0,60 com peitoril 1,10.

São pontos de partida usuais, não substituem o projeto: confira com o projeto arquitetônico e as normas da obra. Telhas continuam sem valor pronto (informadas pelo usuário).

Para desenhar por trechos, escolha **Desenhar perímetro** e marque o primeiro ponto. Digite o comprimento em metros (por exemplo, 3,20) na barra sobre a grade e toque numa seta. Repita para cada lado e use **Fechar traçado** para ligar ao início ou **Concluir** para deixar aberto. Para retomar, selecione uma parede e escolha uma das pontas.

Ao posicionar uma porta ou janela com o mouse, confira as folgas laterais e a largura na grade. Verde indica que o vão cabe. Em vermelho, ajuste a posição ou as medidas antes de inserir.

**Alinhamento automático de portas e janelas:** ao chegar perto, o vão se encaixa sozinho no **meio da parede**, a **10 cm do canto** ou **alinhado com a porta/janela da parede paralela** (este tem prioridade e mostra uma linha tracejada ligando os dois). O nome do encaixe aparece no balão de medidas. Segure **Alt** para soltar e posicionar livre. Vale ao inserir e ao arrastar um vão.

**iPad e telas de toque:** dois dedos fazem pinça (zoom) e arrastam a planta, no 2D e na maquete 3D, sem dar zoom na página inteira. Um toque só marca ponto ao tirar o dedo (se o dedo virou pinça, nada é desenhado). No trackpad e na roda do mouse o zoom é suave.

### Modelos de planta (galeria)

Em planta vazia, **Usar um modelo** abre a galeria (também em **Modelos → Abrir galeria de modelos**). Cada modelo aparece com a imagem da planta: clique na imagem para abrir. Os filtros mostram **1 andar**, **2 andares** e **3 ou mais**; quando o modelo tem mais de um andar, a galeria mostra a imagem de cada andar para escolher qual editar. Tudo chega editável (paredes, portas, janelas, aberturas e nomes dos cômodos) e só vira revisão da obra ao salvar.

- **Prontos:** 38 plantas lidas do PDF *Projeto 1* do magicplan (cada "Piso" do PDF é uma casa diferente, de 1 andar). Vêm com o desenho original de fundo para conferir (desmarque na galeria, ou oculte/remova depois em **Desenho → Referência**). Altura de parede 2,80 m, porta 2,10 m e janela 1,20 m com peitoril 1,00 m são padrão de mercado, porque o PDF não traz alturas; trecho aberto entre paredes alinhadas vira **Abertura**. A leitura é automática: confira e ajuste os detalhes finos sobre o desenho de fundo. Para gerar de outro PDF, veja `tools/modelos-planta/LEIAME.md`.
- **Da equipe:** **Modelos → Salvar cópia como modelo** guarda a planta atual como modelo novo ou como **novo andar** de um modelo já salvo (térreo, 1º andar, 2º andar…).

### Desenho com o cursor

1. Marque dois pontos com Parede, Cômodo ou Perímetro. Se faltarem medidas, informe a altura e a espessura na janela e confirme em **Aplicar e desenhar**. Para definir os valores antes de desenhar, em **Desenho**, informe a altura e a espessura das paredes em metros ou selecione uma placa cadastrada. Para preparar um catálogo, use **Projeto → Nova placa** e preencha os dados técnicos. Quem possui permissão de configuração pode publicar os padrões da empresa. Cada projeto guarda uma cópia.
2. Selecione **Parede**, clique no início, indique a direção com o cursor e digite a distância em metros. Enter confirma e Esc encerra. Shift trava o eixo e Alt suspende o encaixe. **Cômodo** usa dois cantos opostos.
3. Clique dentro de um ambiente fechado para nomeá-lo. Confira a classificação interna ou externa dos trechos. Selecione uma parede para alterar suas medidas ou arraste uma extremidade para deslocar o encontro.
4. Para inserir **Porta** ou **Janela**, escolha um modelo pronto (o mais comum já vem marcado) ou ajuste as dimensões e clique no centro do vão sobre a parede. Para mover um vão, arraste-o com **Selecionar**.
5. Em **Referência**, importe uma imagem ou uma página de PDF. Marque dois pontos e indique a distância entre eles em metros. A página é rasterizada. A escala depende dos pontos escolhidos.
6. Para comparar desenho e volume, clique em **Dividida**. Em 3D, arraste para girar e use Shift + arrastar para deslocar. A roda aproxima e afasta. Sem WebGL 2, use a vista 2D.
7. Ctrl/Cmd + Z desfaz, Ctrl/Cmd + Shift + Z refaz, Ctrl/Cmd + C e V copiam e colam. Ctrl/Cmd + S salva. O histórico de revisões fica em **Versões**.
8. Para duplicar, salve uma cópia em **Modelos** e aplique-a na outra obra. A imagem de referência e os registros de execução ficam na origem.

## Telhado

Há duas formas de cobrir a planta.

- **Telhado desenhado** (recomendado): aba **Telhado** ou ferramenta **Telhado**. Clique em **Cobrir a construção** para um retângulo sobre todo o perímetro, ou marque dois cantos para cobrir só uma parte. Para casas em L ou U, desenhe um retângulo por ala. Cada retângulo tem tipo (**Laje**, **Uma água**, **Duas águas**, **Quatro águas**), inclinação em %, beiral, altura da base (onde o beiral encosta na parede), lado mais alto (uma água), direção da cumeeira (duas águas), telha e cor.
- **Cobertura automática** (aba Projeto): cobre o perímetro retangular inteiro com um tipo só, sem telhas. Se houver telhados desenhados, ela é ignorada.

No 2D o telhado aparece como projeção tracejada, com cumeeira, espigões e o sentido da queda. No 3D vale a água mais alta onde dois telhados se encontram. Clique numa água no 3D para selecionar o telhado.

**Telhas.** Cadastre cada telha na aba Telhado com o comprimento e a largura úteis (o que fica exposto depois do encaixe, conforme a ficha do fabricante), a perda, o custo unitário (ou o material do estoque) e, se quiser, a inclinação mínima e o espaçamento dos caibros. O sistema não traz valores prontos: sem telha escolhida, as quantidades de telhas não são calculadas e há um aviso.

**O que sai nas medições e no PDF de materiais:** área real do telhado (projeção com beiral × √(1 + inclinação²)), projeção, cumeeira, espigões, calhas e beirais baixos, telhas (área ÷ comprimento útil × largura útil, mais a perda, arredondado para cima), ripas (área ÷ comprimento útil da telha), caibros (área ÷ espaçamento informado) e o custo das telhas.

**Limites.** Onde dois retângulos se sobrepõem, a área do encontro é estimada em grade e a cumeeira, os espigões e as calhas somam cada telhado inteiro, sem descontar encontros. Rincões, rufos, terças, tesouras e a conferência da inclinação mínima exigem projeto técnico. Os telhados valem como estimativa preliminar.

## Andamento

O modo automático lê as fases ponderadas de HOLO.estado. A apresentação é uma simulação dos percentuais. Sem placa definida, a visualização usa trechos de parede. O modo manual permite selecionar elementos no projeto final ou comparativo e registrar execução ou estorno. As medições físicas usam a fração de elementos executados de cada fase e os pesos do painel. A linha do tempo representa quatro fases sequenciais de igual duração e não grava medições.

As revisões mantêm a geometria e as configurações. Quando a geometria executada muda, a confirmação preserva os registros anteriores para conferência. Em conflito, exporte o rascunho JSON, reabra a revisão atual e reconcilie as alterações antes de salvar.

## Critérios e limites

- Medidas no eixo das paredes. A área útil corresponde às regiões fechadas delimitadas pelas faces internas. A estimativa construída soma área útil e união das paredes, sem varandas independentes. A fundação é ilustrativa.
- Modulação retangular por fiada. A opção entre pilares usa projeções dos pilares automáticos. Cada célula que mantém material após os recortes conta uma placa. As regras em texto precisam de conferência técnica. Sem otimização de sobras, dimensionamento estrutural ou geração de pedidos.
- O custo de placas usa o custo unitário informado ou o custo médio do material vinculado. Confira se a unidade do estoque representa uma placa. Mão de obra por m² líquido. Os valores são parciais e não alteram o orçamento, estoque ou financeiro.
- A cobertura automática exige contorno retangular para quatro águas e beiral. Em perímetros irregulares use a aba Telhado, com um retângulo por ala. Confira a cobertura antes de apresentar. Varandas e escadas são volumes simplificados.
- Limites de 500 trechos e 12 mil elementos de modulação por projeto. As exportações PDF usam a opção de salvar em PDF na impressão do navegador. A folha é ajustada à página, sem escala fixa.

## Ambiente

Instale com `npm ci`. A inicialização aplica `server/migrations/004_plantas.sql` automaticamente. Use um banco ou esquema separado por empresa, como no ERP atual. Acesso por obras:ver, edição por obras:editar e registros por andamento:ver e andamento:editar. O catálogo corporativo exige admin:config.

Rode `npm test`. Para validação de interface com Playwright, execute `node tests/e2e/planta.e2e.js`. Opcionalmente defina CHROMIUM com o caminho do navegador e SHOTS com um diretório de capturas existente. A casa de demonstração só existe nos testes.
