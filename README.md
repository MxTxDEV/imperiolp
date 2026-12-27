# Império ERP

Gestão de obras e empreendimentos: obras e andamento (com holograma), estoque, compras, contratos e medições,
contas a pagar e a receber, vendas e unidades, folha, diário de obra, documentos e um painel de inteligência (BI).

Servidor **Node.js + PostgreSQL** e interface em HTML/JS/CSS puro. Multiusuário, com perfis de acesso.

Use **Módulos** no topo para navegar entre as telas. Em **Obras**, abra **Planta da obra** para editar o desenho em metros, ver a maquete e comparar a execução. Consulte o [guia de plantas](PLANTAS.md) para configurar placas, telhados (aba **Telhado**, com telhas e quantidades) e medições.

## Como rodar

Requisitos: **Node 22.13 ou mais novo** e um **PostgreSQL 14+** (`DATABASE_URL`).

```bash
npm install
DATABASE_URL=postgres://usuario:senha@localhost:5432/imperio npm start    # http://127.0.0.1:3000
```

Para só experimentar, sem instalar Postgres: `npm install` (traz o PGlite, um Postgres embutido, só em desenvolvimento) e `npm start` **sem** `DATABASE_URL` —
o banco fica na pasta `data/pgdata`. Em produção use sempre um PostgreSQL de verdade.

No primeiro acesso o sistema pede para criar o **administrador**. Os demais usuários e os **perfis de acesso** são criados na tela
*Administração* (o perfil Administrador é fixo; os outros você monta escolhendo o que cada um pode ver e fazer).

O sistema começa **vazio**. Para conhecer com dados fictícios: `npm run seed:demo` (cria um administrador se não houver) ou o botão
*Administração → Backup → Dados de exemplo*. Só funciona em sistema vazio.

### Hospedar (Coolify, Docker, VPS)

O repositório tem `Dockerfile` e healthcheck em `/api/saude`. No **Coolify**: aponte para o repositório (build pack *Dockerfile*), porta **3000**,
crie um serviço **PostgreSQL** no Coolify (ou use um que já tenha), adicione um **armazenamento persistente montado em `/data`** (anexos e backups em arquivo) e defina as variáveis abaixo.

| Variável | Obrigatória? | Para quê |
|---|---|---|
| `DATABASE_URL` | **sim** | Conexão do PostgreSQL, ex.: `postgres://usuario:senha@host:5432/imperio` (no Coolify: a *Postgres URL (internal)* do serviço de banco). As tabelas são criadas sozinhas na primeira subida. |
| `PUBLIC_URL` | **sim** | Endereço público, ex.: `https://imperio.seudominio.com`. Com ela o sistema escuta em `0.0.0.0`, liga o cookie seguro, aceita essa origem e lê o IP real do cliente atrás do proxy. |
| `ADMIN_EMAIL` + `ADMIN_SENHA` | recomendada no 1º deploy | Cria o administrador sozinho se ainda não houver usuário (senha temporária: pede troca no 1º login). Sem elas, **o primeiro visitante cria o administrador** pela tela. Senha: mínimo 10, letras e números. Depois do 1º login podem ser removidas. |
| `ADMIN_NOME` | não | Nome do administrador inicial (padrão "Administrador"). |

Não precisa de mais nada. Os padrões do código já assumem: porta `3000`, dados em `/data`, fuso `America/Sao_Paulo`, sessão de 12 h.
Ajustes opcionais: `PG_POOL` (conexões, padrão 10), `PGSSL=1` (banco que exige TLS), `PORT`, `HOST`, `DATA_DIR`, `TZ_EMPRESA`, `SESSION_HOURS`, `COOKIE_SECURE`, `TRUST_PROXY`, `LOG_QUIET`.

Faça o backup do **PostgreSQL** pelo próprio Coolify (backup agendado do serviço de banco) e do volume `/data`. Além disso o sistema grava sozinho uma cópia
compactada (`.json.gz`) a cada 6 h em `/data/backups` e permite baixar/restaurar um backup completo em *Administração → Backup*.
Rode **uma única réplica** do app: os caches de painel ficam na memória do processo (mais de uma réplica pode mostrar números atrasados). As gravações já são
serializadas também no banco (trava consultiva), então estoque e saldos não furam.

## Notas fiscais (NF-e de material e NFS-e de serviço)

### Notas recebidas pelo CNPJ

Em **Módulos → Fiscal → Certificado A1**, informe o CNPJ e a UF. As consultas são sempre em produção. Selecione um arquivo PFX ou P12 com chave privada RSA e digite a senha. A raiz do CNPJ no nome comum do titular deve coincidir com a empresa. Agendamentos antigos em homologação ficam desativados até a reativação pelo responsável. Essa configuração é independente da emissão. Existe uma configuração de consulta ativa por instalação.

Em **Recebidas**, use **Buscar NF-e** para a distribuição da SEFAZ ou **Buscar NFS-e** para o ADN nacional, conforme a integração do município. O sistema guarda o último NSU por CNPJ, tipo e ambiente. A primeira consulta começa em zero e depende dos documentos ainda disponíveis na origem. Evite consultar o mesmo CNPJ simultaneamente por outros sistemas. A opção automática continua em segundo plano, com pelo menos 62 minutos de espera após a fila ficar em dia. O servidor verifica a cada minuto se pode consultar. Se ainda houver documentos após cinco lotes, a busca continua após um minuto. Falhas, incluindo a rejeição 656, suspendem as tentativas por 65 minutos. A trava vale também para consultas manuais.

**Aguardando XML** mostra os resumos distribuídos pela SEFAZ. O recebimento de um XML completo com a mesma chave atualiza a linha. A aplicação não envia manifestação do destinatário. **Importar XML** aceita NF-e e NFS-e nacional, confere o CNPJ de destino e o ambiente, mas não valida a assinatura nem consulta a autorização de arquivos manuais. As notas recebidas não geram lançamentos no financeiro ou no estoque.

A permissão `fiscal:ver` dá acesso à listagem e aos arquivos. Use `fiscal:importar` para buscar ou enviar XML e `fiscal:config` para gerenciar o A1. A senha do PFX é descartada. A identidade de consulta é cifrada com AES-256-GCM, usando a chave-mestra do servidor. Use HTTPS e mantenha a chave-mestra fora do banco. Os backups exportados incluem notas e NSUs, sem o segredo do A1. Após restaurar, cadastre novamente o certificado. Se necessário, configure a cadeia de confiança oficial pelo `NODE_EXTRA_CA_CERTS`, mantendo a verificação TLS ativa.

### Emissão

Módulo **Fiscal** (tela de Módulos). A emissão é **só pelo ID Fiscal** (serviço externo que assina e transmite à SEFAZ/prefeitura): o Império guarda o cadastro, o rascunho, o histórico e o estado devolvido; não há motor próprio nem plano B. Notas **avulsas** (formulário livre, sem vínculo com estoque, compras ou financeiro).

1. *Configuração*: endereço e chave de API do ID Fiscal (ficam **cifradas no banco**, a chave-mestra é um arquivo gerado sozinho em `/data/fiscal.key` — ou `FISCAL_KEY`, opcional), dados do emitente e "Cadastrar emitente no ID Fiscal" (envia o certificado A1 direto ao ID Fiscal; **ele não fica guardado aqui**). Nenhuma variável de ambiente é obrigatória.
2. *Operações fiscais*: a tributação (códigos, alíquotas, CST/CSOSN, CFOP, IBS/CBS) vem do seu contador e é cadastrada aqui. **O sistema nunca sugere nem deduz imposto**; sem operação completa não emite.
3. *Emitidas*: rascunho → "Enviar ao ID Fiscal" → situação. Só **Autorizada** (confirmada pelo ID Fiscal) vale como emitida; "recebida/processando" é "aguardando retorno". Resultado incerto (queda de rede) nunca duplica: consulta antes de repetir, com a mesma chave. Cancelamento exige justificativa e só vale quando o ID Fiscal confirma. XML baixável.
4. Começa em **homologação** (sem valor fiscal). Produção exige confirmação digitada e a liberação do próprio ID Fiscal.

Limites declarados: nunca foi exercitado contra o ID Fiscal real nem contra SEFAZ/prefeitura (os testes usam um ID Fiscal simulado, `tests/helpers/idfiscal-fake.js`, com o contrato lido do cliente do Construsil); não há DANFE/DANFSe em PDF (só XML e a tela da nota); a chave de API não entra em backup — depois de restaurar, digite-a de novo.

## Orçamentos de materiais (cotação entre fornecedores)

Menu **Orçamentos**: (1) escolha os **materiais** e as quantidades, (2) escolha os **fornecedores** (até 6) e informe frete, prazo e condição de pagamento de cada um, (3) lance o **preço unitário** de cada fornecedor por material. A tela mostra ao vivo **quem compensa mais**, e o **PDF** (A4 paisagem, com a marca) traz o comparativo completo: preço e total por item, subtotal, frete, total com frete, diferença para o menor, prazo, condição, ranking e a melhor combinação.

- **Compensa mais** = menor **total com frete** entre os fornecedores que cotaram **todos** os itens e informaram o frete (0 = frete grátis; vazio = não informado). Quem não cotou tudo aparece como "incompleto" e fica fora do ranking.
- **Melhor combinação** = comprar cada material de quem cobra menos, pagando o frete de **cada** fornecedor usado; testa todas as combinações (resultado exato, não aproximado) e mostra a economia sobre o melhor fornecedor único e quantos pedidos isso exige.
- Preço ausente é "não cotou", nunca zero. Nenhum total é gravado: tudo sai de `public/js/orcamento-calc.js`, o mesmo arquivo na tela e no servidor. Nome do material e do fornecedor ficam como estavam ao salvar; orçamento **fechado** não se edita (dá para reabrir).
- Permissões: `orcamentos:ver/criar/editar/excluir`. O PDF é gerado no servidor, sem biblioteca (`server/services/pdf.js`).

## Vendas de material

Menu **Vendas de material** (grupo Comercial): a empresa vende material do próprio estoque, com quantos materiais quiser na mesma venda.

1. **Orçamento**: cliente do cadastro (ou só o nome, para venda de balcão), materiais com quantidade e preço de venda (sugere o *preço de venda* do cadastro do material), desconto, frete, validade, condição e entrega. Os totais e a margem aparecem ao vivo; o **PDF** (A4) sai como *Orçamento*. Orçamento não mexe no estoque nem no financeiro.
2. **Confirmar**: confere o estoque de todos os itens de uma vez (diz tudo o que falta), dá **saída tipo "Venda"** de cada material pelo custo médio (sem obra) e cria as **contas a receber** — à vista (recebida na hora, exige `financeiro:liquidar`), a receber numa data, ou entrada + parcelas mensais / a cada N dias. O PDF passa a ser *Pedido de venda*, com as parcelas e as assinaturas.
3. **Cancelar**: orçamento só muda de situação; venda confirmada devolve o material ao estoque (estorno das saídas) e cancela as contas em aberto. Se já houve recebimento, estorne-o antes no Financeiro.

- Nada de total gravado: tudo sai de `public/js/venda-calc.js` (tela e servidor usam o mesmo arquivo). Total = materiais − desconto + frete; margem = (materiais − desconto) − custo (frete fora).
- A saída de uma venda não se estorna pelo Estoque: o botão leva à venda, que é cancelada lá. Contas criadas com `origemChave` `vmat:<id>:…` (não duplicam).
- Permissões: `vendasmat:ver/criar/editar/excluir`, mais `vendasmat:confirmar`, `vendasmat:cancelar` (venda confirmada) e `vendasmat:margem` (ver custo e margem). O PDF nunca mostra custo nem margem.
- Nota fiscal não é emitida daqui: continua avulsa no módulo Notas fiscais.
- **PDF da venda (A4 cheio)**: cabeçalho com os dados da empresa (vêm do emitente da configuração fiscal, se preenchido), faixa com data, validade, vendedor e situação, cliente (CPF/CNPJ, contato, endereço) ao lado da **entrega** (endereço completo, referência, quem recebe, previsão, combinado — ou retirada), materiais **com foto** e categoria, pagamento (condição ou parcelas), **valor por extenso**, totais, condições, observações e assinaturas no pé da folha. Campo vazio não aparece; nada é inventado.
- **Foto do material**: no formulário do material (Estoque › editar), uma por material; o navegador reduz e o servidor confere o JPEG e guarda foto + miniatura (`materialFotos`, entra no backup). Trocar/remover exige `estoque:editar`; ver exige `estoque:ver` ou `vendasmat:ver`.

## Lançamento de despesas: retorno para edição e desconto/crédito

- **Resumo financeiro** no lançamento: *valor total original*, *desconto*, *crédito / abatimento* e *valor líquido a pagar*. O líquido é calculado na hora (original − desconto − crédito), nunca gravado; as parcelas e os títulos de Contas a Pagar somam o líquido, e os itens continuam somando o valor original.
- **Retornar para edição**: depois de enviado, o lançamento pode voltar para conferência (botão na lista, ao lado de *Abrir* e *Anexos*, e no rodapé do lançamento aberto). Os títulos em Contas a Pagar são cancelados e ficam no histórico, os anexos são mantidos, e dá para corrigir datas, valores, favorecido e forma de pagamento e enviar de novo. Se alguma parcela já tiver baixa, estorne a baixa antes. Exige a permissão de editar o Financeiro.
- **Duplicar**: abre uma cópia do lançamento (favorecido, itens, valores, parcelas, histórico) como despesa nova. Nada é gravado até salvar, o original não muda e os anexos não são copiados.
- **Imprimir**: gera o PDF do lançamento em qualquer situação, com itens, resumo financeiro, parcelas (e o que já foi pago), histórico, nomes dos anexos e espaço para assinaturas.

## Contratos: terceirizados e da imobiliária

A tela **Contratos** tem duas abas, cada uma com a própria permissão (a pessoa só vê a aba a que tem acesso):
- **Terceirizados**: empreitadas e prestadores de serviço, com medições, retenção e contas (permissão *Contratos e medições*).
- **Vendas ou compras da imobiliária**: comprador, vendedor, objeto da compra, telefone do comprador, valor, data, situação e observações (permissão *Contratos da imobiliária*). Arquivar e excluir valem para cada categoria separadamente. Situações: Contrato Assinado, Contrato Pendente, Venda Não Concluída, Escritura Realizada, Pendente Testemunhas, Pendente Vendedor, Pendente Comprador e Pendente Interveniente. Aceita anexos no próprio cadastro e na lista, visíveis só a quem tem acesso a esta categoria.

## Frota

Menu **Módulos → Cadastros → Frota**: o cadastro dos veículos e máquinas da empresa.

- **Dados do veículo**: placa (antiga ou Mercosul, gravada sem hífen), nº da frota, tipo, situação (Disponível, Em uso, Em manutenção, Parado), marca, modelo, anos de fabricação/modelo, cor, combustível, **RENAVAM** (11 dígitos com dígito verificador; os antigos de 9 ganham zeros à esquerda), **chassi** (17 caracteres, sem I/O/Q), CNH exigida, capacidade de carga, lugares, hodômetro, horímetro, propriedade (próprio, financiado, alugado, terceiro), proprietário no documento, motorista/responsável (funcionário), obra onde está, aquisição, valor de compra e valor FIPE, vencimentos de licenciamento (CRLV), IPVA e seguro (seguradora, apólice), rastreador e observações.
- Placa, RENAVAM, chassi e nº da frota não repetem. **Máquina / equipamento** pode ficar sem placa (aí o nº da frota é obrigatório) e com nº de série no lugar do chassi. Situação *Em uso* pede motorista ou obra.
- **Documentos**: na coluna *Documentos* ou no próprio formulário (mesmo bloco dos imóveis): CRLV, apólice de seguro, IPVA, manutenção, multa, contrato, nota fiscal, laudo ou qualquer outro arquivo, em qualquer formato, até 15 MB, com validade opcional. Só quem tem `frota:ver` vê esses anexos (também na tela Documentos). Documento vencido entra nos alertas.
- **Vencimentos**: a lista pinta licenciamento, IPVA e seguro (vencido em vermelho, até 30 dias em laranja). Os alertas do sino saem do cadastro na hora (nada gravado) e só aparecem para quem vê a frota.
- Funcionário ou obra ligados a um veículo não podem ser excluídos (arquive). Veículo com documentos também não: arquive.
- Permissões: `frota:ver/criar/editar/excluir`. A tabela `veiculos` entra no backup.

## Quantidade e tipo de casa na obra

O cadastro da obra (**+ Obra padrão**) tem **Quantidade de casas** e **Tipo de casa** (*Casa 70%*, *Casa 70% com adicionais*, *Casa 100%*, ou seja, com acabamentos: as mesmas modalidades do módulo Casas). Os dois são opcionais e aparecem na lista, na busca, nos filtros, no CSV e no topo da obra. São só informação: não mudam passos, orçamento nem cobranças. Obras criadas pelo módulo **Casas** não mostram esses campos, porque a modalidade delas fica lá.

## Modelo padrão de obra

Na aba **Passos** de uma obra: **⚙ Modelo padrão** (ou **⚙ Configurar modelo** na obra ainda sem passos) abre a lista de passos que entra em obras novas, por **Usar modelo padrão de obra** ou pela opção *Criar os passos padrão* do cadastro.

- Cada passo tem nome, **dias** (duração relativa), **peso** (importância na barra de avanço), mão de obra prevista, materiais com quantidade e observação. Dá para subir, descer, tirar e acrescentar passos, **copiar os passos da obra aberta** ou voltar ao modelo original (13 passos, da terraplanagem à obra finalizada, com *Obra sem acabamento* entre *70% finalizado* e *Início do acabamento*). Nada é gravado até clicar em Salvar.
- Ao aplicar, os dias são proporcionais: o modelo é esticado ou encolhido para caber entre o início e a previsão da obra. Material arquivado depois de salvo o modelo fica de fora.
- Vale para obras do tipo **Padrão**; as de **Placas** seguem as etapas do holograma (e as de Casas, as etapas de Casas). Obras que já têm passos não mudam.
- Guardado em `meta.modeloPassosObra` (entra no backup). Ver e aplicar: `andamento:ver`/`andamento:criar`; alterar: `andamento:editar`. API: `GET/PUT /api/modelo-passos`.

## Busca e filtros das listas

Toda lista de cadastro (Imóveis próprios, Clientes, Fornecedores, Funcionários, Frota, Materiais, Unidades, Contratos, Diário…) tem a mesma barra:

- **Busca digitada na própria lista**: ignora acento e maiúscula ("sao jose" acha "São José"), junta palavras (todas precisam aparecer), acha CPF/CNPJ, telefone e CEP com ou sem máscara e procura também no nome do vínculo (obra, motorista, empreendimento…). O foco fica na busca enquanto a lista se atualiza.
- **Filtros em botões**: escolha (situação, tipo, obra…) aceita **várias opções de uma vez**, com caixa para procurar a opção e "(sem …)" para os vazios; texto (cidade, bairro, marca…) sugere os valores já cadastrados com a contagem e aceita "contém"; números e dinheiro têm mínimo e máximo; datas têm de/até e atalhos (vencidos, próximos 30 dias, este mês…).
- **+ Filtro** libera qualquer outro campo do cadastro; **Limpar filtros** zera tudo. No celular a janelinha vira gaveta de baixo.
- O servidor (`server/crud.js`) é quem filtra: `campo=a|b` (várias escolhas, `__vazio` = em branco), `campo_txt` (contém), `campo_min/_max` (em reais) e `campo_de/_ate`; `GET /api/:ent/valores?campo=&q=` devolve as sugestões. Campo com permissão própria (ex.: salário) não filtra nem sugere para quem não pode vê-lo.
- A busca sem acento usa a função `sem_acento()` do banco (migração 027), também nas buscas de contas, notas, orçamentos, vendas de material, estoque, documentos e auditoria.

## Testes

```bash
npm test            # 204 testes de regra de negócio, segurança, concorrência e API (node --test; usa o Postgres embutido em memória)
TEST_DATABASE_URL=postgres://... npm test   # os mesmos testes num PostgreSQL de verdade (cada arquivo num schema próprio, apagado no fim)
npm run test:e2e    # ponta a ponta no navegador (precisa do Playwright instalado)
```

## Regras que o sistema garante (e os testes conferem)

- **Totais nunca são digitados**: pago e saldo de uma conta, custo e avanço de uma obra, estoque e custo médio de um material, valores de um contrato.
  Tudo é calculado a partir dos registros (decisão herdada do Segundo Cérebro).
- **Custo da obra** = material consumido (saídas ao custo médio da época) + contas a pagar cuja categoria está marcada "entra no custo da obra".
  Compra de material para estoque **não** é custo da obra; vira custo quando o material é consumido.
- **Operações comuns** preservam o histórico por estorno e arquivamento. O Administrador com acesso total também pode fazer uma exclusão definitiva, registrada em auditoria.
  Excluir só é permitido sem nenhum vínculo, e o sistema mostra o que está ligado.
- **Status da obra é derivado dos passos** (Planejamento → Em andamento → Concluída); só "Pausada" é marcada à mão.
- **Edição concorrente**: dois usuários editando o mesmo registro não se sobrescrevem; quem salva depois recebe aviso.
- **Tudo que muda dado fica na auditoria** (quem, quando, antes e depois).
- Dinheiro em **centavos inteiros** no banco; validação de CPF/CNPJ, e-mail e telefone no servidor.

## Segurança

Senhas com scrypt; sessão em cookie `HttpOnly` + `SameSite=Strict`; bloqueio após 5 tentativas; proteção contra CSRF (cabeçalho próprio + checagem de origem);
permissões conferidas **no servidor em toda rota**; cabeçalhos de segurança e CSP restrita; anexos validados por tipo e assinatura do arquivo (HTML/SVG recusados).

## Estrutura

```
server/            API, regras e banco (index.js, routes.js, crud.js, entities.js, services/*)
server/migrations/ esquema do banco (novas alterações = novo arquivo numerado)
public/            interface (index.html, js/*, css/*)
tests/             testes automatizados
data/              dados em execução (não vai para o Git)
```

## Backup

O sistema guarda uma cópia automática a cada 6 horas (as 14 últimas) em `data/backups/`. Em *Administração → Backup* é possível baixar um arquivo
JSON completo e restaurá-lo (o estado atual é guardado antes). Guarde cópias fora da máquina.

### Imóveis próprios e sócios

Em **Comercial → Sócios**, cadastre pessoas ou empresas. Em **Imóveis próprios**, marque **Possui sócios?** e selecione um ou mais nomes. Para incluir alguém durante o preenchimento, use **Abrir cadastro** e depois **Atualizar lista**. Informe a **Participação da empresa (%)** entre 0,01 e 99,99. O formulário calcula o saldo conjunto dos sócios. Imóveis com sócios cadastrados antes desta mudança aparecem com participação não informada até o preenchimento. Desmarcar a opção e salvar remove os vínculos e o percentual daquele imóvel. Sócios vinculados podem ser arquivados e continuam no histórico.

Para gerenciar vínculos, o perfil precisa ver Sócios e poder criar ou editar imóveis. A galeria exige acesso a Imóveis próprios. Remover fotos já gravadas exige a permissão de exclusão do módulo.

Use **Adicionar fotos** para selecionar até 12 imagens por imóvel (JPG, PNG ou WebP de até 25 MB cada). Escolha a capa, informe legendas se desejar e salve. O navegador converte as imagens para JPEG com até 1920 pixels no lado maior e 900 KB. Guarde os originais separadamente. As versões otimizadas, miniaturas e vínculos entram no backup. O limite de envio para restaurar um backup é de 128 MiB.

### Tipos de imóvel e identificadores

Em **Imóveis próprios**, use **Novo tipo** ou selecione **Cadastrar novo tipo** no formulário. Nesse segundo caso o tipo é gravado junto com o imóvel. É necessário ter permissão para criar imóveis. A referência é opcional e aparece entre Tipo e Situação na lista e no CSV. O CNO da obra e o CIB aparecem após Situação na tabela de Imóveis próprios e no CSV. A busca aceita referência, CNO e CIB. Obras e o cadastro de obra das Casas 70% também aceitam CNO e CIB como texto.

### Acesso dos usuários

Em **Administração → Usuários → Editar e gerenciar acesso**, escolha um perfil compartilhado ou use **Individual**. **Personalizar para este usuário** copia as permissões do perfil e torna a seleção independente. Para acompanhar novamente as mudanças do perfil, selecione-o e salve. Uma conta individual nova começa sem permissões. O painel geral depende dos módulos liberados para preencher seus indicadores.

Marcar uma ação inclui a leitura do módulo. Retirar a leitura remove as demais ações. A permissão de backup dá acesso a dados de todos os módulos e à restauração da base. Reserve-a a pessoas de confiança. Gestores delegados só podem administrar contas e perfis dentro de suas permissões.

Desmarque **Permitir login** para suspender uma conta. Para exigir novo login sem bloquear a conta, use **Encerrar sessões** na lista. Mudanças de acesso, bloqueio e redefinição de senha encerram as sessões e ficam registradas na auditoria.

### Documentos de imóveis

Em **Imóveis próprios**, use a coluna **Documentos** ou **Adicionar documentos** no formulário. Ao salvar o cadastro, os anexos seguem um por vez. Se algum envio falhar, o imóvel continua salvo e a janela permite reenviar os arquivos pendentes. Cada arquivo aceita até 15 MB. PDF, PNG, JPEG, GIF e WebP reconhecidos podem abrir em nova aba. Outros formatos são entregues para download. Confira a procedência antes de abrir os arquivos.

É preciso ver Imóveis próprios e Documentos. Envio e exclusão usam, respectivamente, as permissões de criar e excluir de Documentos. O banco armazena metadados e a verificação de integridade. Os originais ficam no volume persistente de uploads. Inclua o volume no backup junto com o banco.

### Telas de cadastro

Em **Módulos → Cadastros**, cada cartão abre uma página própria. A seção reúne Sócios, Tipos de imóveis próprios, Clientes, Unidades, Materiais, Fornecedores, Funcionários, Frota, Categorias financeiras, Caixas e bancos, Operações fiscais, Documentos, Usuários e Perfis de acesso. Cada página respeita as permissões do módulo correspondente. Os atalhos das telas operacionais continuam disponíveis.

Em **Tipos de imóveis próprios**, renomear um tipo mantém os vínculos, inclusive de imóveis arquivados. A exclusão só é permitida quando o tipo está sem uso. Terreno é o padrão e fica protegido.

### Valores de imóveis próprios

O **Valor de compra** usa o valor de aquisição já cadastrado. Informe em **Valor gasto** a soma acumulada das demais despesas do imóvel, sem repetir o preço de compra. O **Valor total** é a soma automática desses dois campos. O cálculo considera o imóvel inteiro e independe do valor estimado e da participação da empresa. Os gastos são manuais até a integração com Obras.


### Exclusão definitiva

Em **Casas 70%**, use **Excluir** na lista ou no projeto, inclusive antes de salvar a planta. A mesma operação está disponível em **Obras**. Para outros registros, abra **Administração → Exclusões**, selecione o tipo e busque pelo nome, número ou identificador. A opção exige o acesso total (`*`) do Administrador.

Revise os vínculos e digite **EXCLUIR**. O sistema confere a prévia novamente antes de gravar. Excluir uma casa remove o projeto, a obra, contratos, etapas, revisões, anexos, compras, movimentos e lançamentos vinculados, inclusive a entrada anterior à obra e as baixas já realizadas. A exclusão recalcula o estoque e altera os saldos internos. Se faltar estoque para desfazer uma entrada, a transação é cancelada. Arquivos são removidos após a confirmação do banco.

Funcionários e outros cadastros compartilhados ficam preservados ao excluir uma obra. A auditoria e os backups existentes permanecem. A operação não cancela pagamentos bancários nem notas fiscais externas. Para corrigir uma operação real preservando o histórico, use o estorno.

### Importar funcionários

Em **Cadastros → Funcionários → Importar planilha**, escolha o XLSX. Todas as abas são lidas; a coluna A de cada aba precisa ter o título **Nome completo** e as demais são reconhecidas pelo título (CPF, CNPJ, Nome Fantasia, Cargo ou Função, Empresa / Unidade, Vínculo, Situação, Alocado na obra, Salário, Admissão, Telefone, E-mail, CRECI). Sem vínculo na linha, vale o nome da aba (CLT, Terceiros, Corretores). A prévia mostra quem é novo e os dados que não conferem: CPF ou CNPJ inválido fica de fora e a pessoa entra mesmo assim. Quem já existe não é duplicado, só recebe os campos vazios.

### Destinação dos gastos

Em **Financeiro → Destinação dos gastos**, cadastre livremente unidades, setores, eventos, treinamentos e projetos. No lançamento de despesas, em Contas a pagar, na entrada de estoque, no recebimento de compra e nas notas recebidas, escolha a destinação do gasto (opcional). A tela mostra pago, a pagar e total de cada uma por período, com o detalhe por categoria e por conta.

- **Pago** é o que saiu do caixa no período (pela data da baixa); **a pagar** é o saldo das contas que vencem no período.
- Cada conta é somada uma vez: na destinação, se houver; senão em *Obras*; senão em *Sem identificação*.
- Contas já lançadas, inclusive pagas, podem ser identificadas depois: marque-as em Contas a pagar e use **Definir destinação**.
- Destinação usada não se exclui: arquive.

### Contas a pagar: previsão e baixa em conjunto

- **Forma e conta previstas** são salvas antes da baixa (na conta nova, em Editar ou em *Forma e conta*, nas parcelas vindas de despesas e casas) e já vêm preenchidas na hora de pagar. Forma com conta vinculada define a conta.
- **Baixa em conjunto**: marque até 200 contas (a seleção continua ao trocar de página ou filtro) e pague de uma vez, com forma e conta por linha ou iguais para todas. Cada conta é baixada pelo saldo inteiro e é tudo ou nada: se uma falhar, nenhuma é baixada. Valor parcial, juros, multa e desconto ficam na baixa individual.

### Pesquisa nos campos de escolha

Campos ligados a cadastros (fornecedor, categoria, obra, cliente, material, conta…) aceitam digitação: qualquer parte do nome, sem acento e em qualquer ordem. Setas, Enter e Esc funcionam. A categoria é um campo só, com o caminho completo (*Principal › Subcategoria*).

### Formas de pagamento

Em **Cadastros → Formas de pagamento**, use **+ Nova forma de pagamento** para cadastrar uma a uma, com ou sem conta bancária vinculada. Dá para editar o nome e a conta, inativar e reativar. As baixas já registradas mantêm o nome e a conta da época; os títulos em aberto acompanham o nome novo. Só se exclui forma que nunca foi usada. A forma inativa sai das escolhas e não aceita novas baixas.

Para cadastrar em lote:

Em **Cadastros → Formas de pagamento → Importar planilha**, selecione um arquivo XLSX com os cabeçalhos **Forma de pagamento** e **Banco** nas colunas A e B da primeira aba. O navegador lê a planilha e exibe a prévia. Revise as grafias semelhantes antes de confirmar. O sistema cria as contas que faltam com saldo inicial zero e preserva os saldos existentes. Uma diferença de vínculo cancela a importação inteira.

Quando a coluna Banco estiver vazia, escolha a conta em cada baixa. Nas linhas com banco informado, o sistema usa a conta vinculada. Para importar, o usuário precisa das permissões de criar e editar no Financeiro.
