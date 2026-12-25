# CLAUDE.md — Império ERP

## Regra principal: consultar o Cérebro do Brabo

Antes de atender **qualquer** pedido neste repositório, consulte o Segundo Cérebro
(`italoplaylist-maker/cerebro-do-brabo`).

1. Se o cérebro não estiver na sessão, anexe-o (`add_repo` italoplaylist-maker/cerebro-do-brabo)
   e clone-o ao lado deste repositório.
2. Siga o `CLAUDE.md` do cérebro: busque o projeto **Império ERP**, as decisões
   (`03 - Decisoes`, `00 - Inbox`), bugs e aprendizados relacionados ao pedido.
3. Respeite as decisões registradas. Se algo não estiver documentado, diga isso em vez de supor.
4. Ao terminar, registre no cérebro o que valer a pena preservar.

## Projeto

- Servidor **Node 22 + PostgreSQL** (driver `pg`; `DATABASE_URL`; PGlite embutido só em dev/testes) e interface em HTML/CSS/JS puro, multiusuário com perfis de acesso.
- Todo acesso ao banco é **assíncrono** (`await q.all/one/run/val`, `await tx(async () => ...)`): esquecer o `await` é bug silencioso. SQL com `?`/`@nome`, nomes camelCase sem aspas (o `db.js` cuida).
- Rodar: `npm start` (http://127.0.0.1:3000). Testar: `npm test` (205 testes; `TEST_DATABASE_URL` roda no Postgres real) e `npm run test:e2e`.
- Servidor em `server/` (rotas em `routes.js`, regras em `server/services/*`, cadastros declarados em `entities.js`, migrações em `server/migrations/`).
  Interface em `public/` (`core.js` núcleo, `pages.js`/`pages2.js`/`admin.js` telas, `bi.js` painel, `fin.js` financeiro, `holo.js` holograma).
- Regras que não se quebram: totais sempre derivados (nunca coluna), dinheiro em centavos, estorno em vez de apagar, status da obra derivado dos passos,
  permissão conferida no servidor. Veja o `README.md`.
- **Notas fiscais** (`server/services/fiscal*.js`, `idfiscal/`, `public/js/fiscal.js`): emissão SÓ pelo ID Fiscal, tributação sempre de uma *operação fiscal* escolhida por quem emite (nunca deduzida), só `authorized:true` vale como emitida, rede nunca dentro de transação, chave de API cifrada e fora do backup. Decisões no Cérebro (Inbox).
- **Orçamentos de materiais** (`server/services/orcamentos.js`, `orcamento-pdf.js`, `pdf.js`, `public/js/orcamentos.js`): a conta "quem compensa mais" mora só em `public/js/orcamento-calc.js` (tela e servidor usam o mesmo arquivo); preço ausente = não cotou (nunca zero); nada de total gravado.
- **Vendas de material** (`server/services/vendas-material.js`, `venda-material-pdf.js`, `public/js/vendas-material.js`): orçamento → confirmada → cancelada; confirmar dá saída tipo `Venda` no estoque (só por `estoque.gravar`) e cria contas a receber com `origemChave` `vmat:`; cancelar estorna as saídas e cancela as contas; totais e margem só de `public/js/venda-calc.js`; custo/margem só com `vendasmat:margem`, nunca no PDF. PDF em A4 cheio (empresa do emitente fiscal, entrega completa, fotos dos materiais, valor por extenso); foto do material em `materialFotos` (`server/services/fotos-materiais.js`, `public/js/fotos-materiais.js`).
- **Lançamento de despesas** (`server/services/despesas.js`, `public/js/despesas.js`): `valor` é o *valor total original* e `desconto`/`credito` ficam em `dados`; o líquido (`valor − desconto − crédito`) é sempre derivado e é ele que as parcelas e os títulos somam. **Retornar para edição** (`POST /api/despesas/:id/reabrir`, `financeiro:editar`): só de lançamento Enviado e sem baixa vigente; cancela os títulos (ficam no histórico, ligados à despesa, com `origemChave` renomeada) e volta para *Pendente de envio*; anexos mantidos. **Duplicar** é só na tela (cópia sem `id`, grava ao salvar, sem anexos); **Imprimir** = `GET /api/despesas/:id/pdf` (`despesa-pdf.js`).
- **Contratos em duas categorias**: *Terceirizados* (entidade `contratos`, módulo `contratos`, empreitadas/prestadores, medições) e *Vendas ou compras da imobiliária* (entidade `contratosImob`, módulo `contratosimob`, migração 032). Permissões separadas; a tela `#/contratos` mostra só as abas a que o perfil dá acesso. As oito opções de "Situação" foram definidas pelo cliente (migração 033). Anexos em `documentos` com `entidade='contratosImob'`, privados a `contratosimob:ver`.
- **Formas de pagamento** (`server/services/formas.js`, `public/js/formas.js`, migração 034): `id`, `ativo` e `versao`; `listar()` devolve só as ativas (escolhas), a tela usa `GET /api/financeiro/formas`. `liquidacoes.forma` é texto e nunca é reescrito; renomear atualiza só previsões em aberto; usada não se exclui, inativa-se; importação em lote por Excel mantida.
- **Destinação dos gastos** (entidade `destinos`, módulo `financeiro`, migração 036; `server/services/destinos.js`, `public/js/destinos.js`): `contas.destinoId` opcional, só em contas a pagar; cada conta conta uma vez (destinação → obra → sem identificação); pago pela data da baixa, a pagar pelo vencimento; `POST /api/contas/destinar` vale também para pagas e leva as parcelas irmãs e a despesa.
- **Forma/conta previstas e baixa em conjunto** (`salvarPrevisao`, `liquidarLote` em `financeiro.js`, `public/js/contas-lote.js`): previsão nunca é baixa; forma com conta vinculada define a conta; lote de até 200, saldo inteiro, tudo ou nada, 409 se o saldo mudou.
- **Campos de escolha com pesquisa** (`public/js/busca-select.js`): camada automática sobre o `<select>` nativo, que continua sendo a fonte da verdade (use `<select>` normal; `data-simples` deixa um de fora).
- **Funcionários** (CLT, terceiros e corretores; migração 035): importação por planilha em `server/services/funcionarios.js` + `public/js/funcionarios.js`; `simular:true` faz a prévia com a mesma conta da gravação; existente nunca é sobrescrito, só completado. Planilhas com dados pessoais não entram no repositório.
- **Local de armazenagem** do material (`materiais.local`): lista definida pelo cliente, *Fábrica* e *Almoxarifado* (`entities.js`, migração 037), opcional. Texto antigo fora da lista é mantido até alguém escolher; nunca se deduz o local. É um local por material: não há saldo separado por local.
- **Frota** (`server/services/frota.js`, entidade `veiculos` em `entities.js`, `public/js/frota.js`): cadastro em Cadastros; placa/RENAVAM/chassi validados e únicos; máquina pode não ter placa (nº da frota obrigatório); vencimentos (licenciamento, IPVA, seguro) viram alerta calculado na hora; documentos na tabela `documentos` com `entidade='veiculos'`, privados a `frota:ver` (como os de imóveis, em `PRIVADAS` de `documentos.js`).
- **Plantas** (`public/js/planta/*`, `server/services/plantas.js`, `PLANTAS.md`): a geometria mora só em `planta/motor.js` (navegador e servidor usam o mesmo arquivo). Telhado = itens `kind:'Telhado'` em `p.items` (um retângulo por parte) e telhas em `p.tiles`; quantidades só de medidas que o usuário informou (nada de valor padrão de telha); onde telhados se encontram vale a água mais alta. Modelos de planta: prontos em `server/dados/modelos-planta.json` (gerados do PDF do magicplan por `tools/modelos-planta`) + os salvos pela equipe (tabela `modelos`, `{andares:[{nome,p}]}`); galeria em `planta/modelos.js`.
- **Modelo padrão de obra** (`obterModelo`/`salvarModelo`/`distribuirPrazos` em `server/services/obras.js`, `public/js/modelo-obra.js`): lista de passos em `meta.modeloPassosObra` (nome, dias relativos, peso, mão de obra em centavos, materiais, obs); sem registro vale o original; prazos proporcionais ao início→previsão da obra; só obras Padrão (Placas seguem o holograma); alterar exige `andamento:editar`.
- **Busca e filtros das listas** (`public/js/filtros.js`, `buscaSql`/`filtrosSql`/`valores` em `server/crud.js`): busca sem acento (`sem_acento()`, migração 027) e por palavras, filtros de várias escolhas (`a|b`, `__vazio`), faixas `_min/_max`, datas `_de/_ate`, `_txt`; quem filtra é o servidor.
- Tela inicial = **Módulos** (`public/js/modulos.js`): lista as telas liberadas ao perfil, agrupadas.
- Dados de exemplo só por `npm run seed:demo` ou pelo botão do administrador; o sistema nasce vazio.
- Comunicação com o usuário em português, respostas curtas.

## Cérebro do João (ler antes, alimentar depois)
- O cérebro é o repositório MxTxDEV/cerebro-mota, pasta `cerebro/`. Ao abrir a sessão, o hook
  `.claude/cerebro.sh` mostra onde ele está e o índice curto. Se não aparecer, procure em
  `../cerebro-mota/`, `~/projetos/cerebro-mota/` ou `docs/cerebro/`.
- **Antes** de pesquisar na web, instalar biblioteca ou escrever do zero: veja se o cérebro já
  resolve (padrões fixos, receitas, integrações, a nota deste projeto em `por-projeto/`).
  Leia só as notas que o pedido usa; nunca o cérebro inteiro.
- **Depois** de terminar um trabalho que ensinou algo (decisão, erro resolvido, receita, passo do
  João): grave uma entrada curta em `cerebro-mota/diario/` no formato de `diario/LEIA-ME.md` e
  rode `bash .claude/cerebro.sh salvar <arquivo>`. O hook lembra uma vez por sessão.
- Nunca grave no cérebro senha, chave, token, URL de banco ou dado de cliente. Só o NOME da variável.
- Se o cérebro estiver errado ou velho, diga na entrada do diário; a rotina diária corrige a nota.
