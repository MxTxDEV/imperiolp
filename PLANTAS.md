# Planta da obra

Abra **Obras → detalhe → Planta da obra**. No cadastro também é possível marcar a abertura do editor após salvar. O holograma esquemático continua disponível nas obras de placas sem planta personalizada.

## Primeiro desenho

Para começar com um ambiente retangular, escolha **Cômodo por medidas**. Informe o nome, largura e comprimento entre eixos, altura e espessura das paredes. Confira a área livre estimada e confirme. Para começar em um canto específico, selecione **Cômodo**, toque no ponto da grade e use **Definir medidas**. A direção indica para onde o ambiente cresce.

Para desenhar por trechos, escolha **Desenhar perímetro** e marque o primeiro ponto. Digite o comprimento em metros (por exemplo, 3,20) na barra sobre a grade e toque numa seta. Repita para cada lado e use **Fechar traçado** para ligar ao início ou **Concluir** para deixar aberto. Para retomar, selecione uma parede e escolha uma das pontas.

Ao posicionar uma porta ou janela com o mouse, confira as folgas laterais e a largura na grade. Verde indica que o vão cabe. Em vermelho, ajuste a posição ou as medidas antes de inserir.

### Desenho com o cursor

1. Marque dois pontos com Parede, Cômodo ou Perímetro. Se faltarem medidas, informe a altura e a espessura na janela e confirme em **Aplicar e desenhar**. Para definir os valores antes de desenhar, em **Desenho**, informe a altura e a espessura das paredes em metros ou selecione uma placa cadastrada. Para preparar um catálogo, use **Projeto → Nova placa** e preencha os dados técnicos. Quem possui permissão de configuração pode publicar os padrões da empresa. Cada projeto guarda uma cópia.
2. Selecione **Parede**, clique no início, indique a direção com o cursor e digite a distância em metros. Enter confirma e Esc encerra. Shift trava o eixo e Alt suspende o encaixe. **Cômodo** usa dois cantos opostos.
3. Clique dentro de um ambiente fechado para nomeá-lo. Confira a classificação interna ou externa dos trechos. Selecione uma parede para alterar suas medidas ou arraste uma extremidade para deslocar o encontro.
4. Para inserir **Porta** ou **Janela**, informe as dimensões e clique no centro do vão sobre a parede. Para mover um vão, arraste-o com **Selecionar**.
5. Em **Referência**, importe uma imagem ou uma página de PDF. Marque dois pontos e indique a distância entre eles em metros. A página é rasterizada. A escala depende dos pontos escolhidos.
6. Para comparar desenho e volume, clique em **Dividida**. Em 3D, arraste para girar e use Shift + arrastar para deslocar. A roda aproxima e afasta. Sem WebGL 2, use a vista 2D.
7. Ctrl/Cmd + Z desfaz, Ctrl/Cmd + Shift + Z refaz, Ctrl/Cmd + C e V copiam e colam. Ctrl/Cmd + S salva. O histórico de revisões fica em **Versões**.
8. Para duplicar, salve uma cópia em **Modelos** e aplique-a na outra obra. A imagem de referência e os registros de execução ficam na origem.

## Andamento

O modo automático lê as fases ponderadas de HOLO.estado. A apresentação é uma simulação dos percentuais. Sem placa definida, a visualização usa trechos de parede. O modo manual permite selecionar elementos no projeto final ou comparativo e registrar execução ou estorno. As medições físicas usam a fração de elementos executados de cada fase e os pesos do painel. A linha do tempo representa quatro fases sequenciais de igual duração e não grava medições.

As revisões mantêm a geometria e as configurações. Quando a geometria executada muda, a confirmação preserva os registros anteriores para conferência. Em conflito, exporte o rascunho JSON, reabra a revisão atual e reconcilie as alterações antes de salvar.

## Critérios e limites

- Medidas no eixo das paredes. A área útil corresponde às regiões fechadas delimitadas pelas faces internas. A estimativa construída soma área útil e união das paredes, sem varandas independentes. A fundação é ilustrativa.
- Modulação retangular por fiada. A opção entre pilares usa projeções dos pilares automáticos. Cada célula que mantém material após os recortes conta uma placa. As regras em texto precisam de conferência técnica. Sem otimização de sobras, dimensionamento estrutural ou geração de pedidos.
- O custo de placas usa o custo unitário informado ou o custo médio do material vinculado. Confira se a unidade do estoque representa uma placa. Mão de obra por m² líquido. Os valores são parciais e não alteram o orçamento, estoque ou financeiro.
- Para perímetros irregulares, use laje, uma ou duas águas sem beiral. Quatro águas e beiral exigem contorno retangular. Confira a cobertura antes de apresentar. Varandas e escadas são volumes simplificados.
- Limites de 500 trechos e 12 mil elementos de modulação por projeto. As exportações PDF usam a opção de salvar em PDF na impressão do navegador. A folha é ajustada à página, sem escala fixa.

## Ambiente

Instale com `npm ci`. A inicialização aplica `server/migrations/004_plantas.sql` automaticamente. Use um banco ou esquema separado por empresa, como no ERP atual. Acesso por obras:ver, edição por obras:editar e registros por andamento:ver e andamento:editar. O catálogo corporativo exige admin:config.

Rode `npm test`. Para validação de interface com Playwright, execute `node tests/e2e/planta.e2e.js`. Opcionalmente defina CHROMIUM com o caminho do navegador e SHOTS com um diretório de capturas existente. A casa de demonstração só existe nos testes.
