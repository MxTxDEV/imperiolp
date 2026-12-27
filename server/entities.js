'use strict';
// Definição declarativa dos cadastros. O mesmo esquema é enviado ao navegador (/api/meta) para montar
// formulários e listas, e é a fonte das validações no servidor.
const { q } = require('./db');
const U = require('./util');
/** Lista única: módulo Casas (casas.js) e tipo de casa da obra padrão. */
const MODALIDADES_CASA = ['Casa 70%', 'Casa 70% com adicionais', 'Casa 100%'];

const T = (label, extra) => Object.assign({ t: 'text', label }, extra);
const vf = (...l) => l; // vínculos: [tabela, coluna, rótulo, filtroExtra]

const ENTIDADES = {
  socios: {
    prefixo: 'soc', tabela: 'socios', modulo: 'socios', rotulo: 'Sócio', plural: 'Sócios', titulo: 'nome', arquivavel: true,
    campos: {
      nome: T('Nome / razão social', { obrig: 1, max: 140, full: 1 }),
      documento: { t: 'cpfcnpj', label: 'CPF / CNPJ' }, telefone: { t: 'phone', label: 'Telefone' },
      email: { t: 'email', label: 'E-mail', full: 1 }, obs: { t: 'textarea', label: 'Observações', max: 1000, full: 1 },
    },
    lista: { cols: ['nome', 'documento', 'telefone', 'email'], busca: ['nome', 'documento', 'telefone', 'email'], ordem: 'nome' },
    vinculos: [vf('imoveis_socios', 'socio', 'Imóveis próprios')],
    validar: async (d, atual) => d.documento && await q.val('SELECT 1 FROM socios WHERE documento=? AND id<>?', d.documento, atual?.id || '') ? { documento: 'Este CPF ou CNPJ já está cadastrado.' } : {},
    decorar: (rows,user) => require('./services/socios').vinculos(rows,user,true),
  },
  imoveis: {
    async decorar(rows, user) {
      await require('./services/fotos-imoveis').decorar(rows);
      await require('./services/documentos').contar(rows, user, 'imoveis');
      return require('./services/socios').vinculos(rows, user);
    },
    prefixo: 'imv', tabela: 'imoveis', modulo: 'imoveis', rotulo: 'Imóvel próprio', plural: 'Imóveis próprios', titulo: 'nome', arquivavel: true,
    campos: {
      nome: T('Nome do imóvel', { obrig: 1, max: 140, full: 1 }), matricula: T('Matrícula', { max: 100 }), cartorio: T('Cartório de registro', { max: 160 }),
      cno: T('CNO da obra', { max: 30 }), cib: T('CIB', { max: 30 }),
      tipo: { t: 'enum', label: 'Tipo', catalogo: require('./services/tipos-imoveis').listar, obrig: 1, padrao: 'Terreno' },
      referencia: T('Referência', { max: 100 }),
      status: { t: 'enum', label: 'Situação', catalogo: require('./services/situacoes-imoveis').listar, obrig: 1 },
      participacaoEmpresa: { t: 'num', label: 'Participação da empresa (%)', readonly: 1, perm: 'socios:ver' },
      proprietario: T('Titular / proprietário', { max: 140 }), inscricao: T('Inscrição imobiliária / IPTU', { max: 100 }),
      cep: { t: 'cep', label: 'CEP' }, endereco: T('Endereço', { max: 200, full: 1 }), bairro: T('Bairro', { max: 80 }), cidade: T('Cidade', { max: 80 }), uf: { t: 'uf', label: 'UF' },
      areaTerreno: { t: 'num', label: 'Área do terreno (m²)', min: 0, padrao: 0 }, areaConstruida: { t: 'num', label: 'Área construída (m²)', min: 0, padrao: 0 },
      aquisicao: { t: 'date', label: 'Data de aquisição' },
      valorEstimado: { t: 'money', label: 'Valor estimado (R$)', padrao: 0 },
      valorAquisicao: { t: 'money', label: 'Valor de compra (R$)', padrao: 0 },
      valorGasto: { t: 'money', label: 'Valor gasto (R$)', padrao: 0 },
      valorTotal: { t: 'money', label: 'Valor total (R$)', readonly: 1 },
      obs: { t: 'textarea', label: 'Observações', max: 2000, full: 1 },
    },
    lista: { cols: ['nome', 'matricula', 'tipo', 'referencia', 'status', 'cno', 'cib', 'valorAquisicao', 'valorGasto', 'valorTotal', 'cidade', 'areaTerreno', 'valorEstimado', 'participacaoEmpresa'], busca: ['nome', 'matricula', 'referencia', 'tipo', 'cno', 'cib', 'cartorio', 'endereco', 'bairro', 'cidade', 'proprietario', 'inscricao'], ordem: 'nome' },
  },
  empreendimentos: {
    prefixo: 'emp', tabela: 'empreendimentos', modulo: 'empreendimentos', rotulo: 'Empreendimento', plural: 'Empreendimentos', titulo: 'nome', arquivavel: true,
    campos: {
      nome: T('Nome', { obrig: 1, max: 120, full: 1 }),
      tipo: { t: 'enum', label: 'Tipo', opcoes: ['Condomínio de apartamentos', 'Condomínio de casas', 'Comercial / salas', 'Loteamento'], padrao: 'Condomínio de apartamentos' },
      status: { t: 'enum', label: 'Situação', opcoes: ['Lançamento', 'Em obras', 'Entregue'], padrao: 'Lançamento' },
      cidade: T('Cidade', { max: 80 }), bairro: T('Bairro', { max: 80 }),
      unidadesPrevistas: { t: 'int', label: 'Unidades previstas', min: 0, max: 100000, padrao: 0 },
      vgv: { t: 'money', label: 'VGV (R$)', padrao: 0 }, entrega: { t: 'date', label: 'Entrega prevista' },
    },
    lista: { cols: ['nome', 'tipo', 'status', 'cidade', 'bairro', 'unidadesPrevistas', 'vgv', 'entrega'], busca: ['nome', 'cidade', 'bairro'], ordem: 'nome' },
    vinculos: [vf('unidades', 'empId', 'Unidades'), vf('obras', 'empId', 'Obras'), vf('contas', 'empId', 'Contas financeiras')],
    decorar: itens => require('./services/vendas').decorarEmps(itens),
  },
  unidades: {
    prefixo: 'und', tabela: 'unidades', modulo: 'empreendimentos', rotulo: 'Unidade', plural: 'Unidades', titulo: 'codigo', arquivavel: true,
    campos: {
      empId: { t: 'ref', ref: 'empreendimentos', label: 'Empreendimento', obrig: 1, criarSo: 1 }, codigo: T('Código / número', { obrig: 1, max: 30 }),
      tipo: T('Tipologia', { max: 60 }), area: { t: 'num', label: 'Área (m²)', min: 0, max: 100000, padrao: 0 }, valorTabela: { t: 'money', label: 'Valor de tabela (R$)', padrao: 0 },
      status: { t: 'enum', label: 'Situação', opcoes: ['Disponível', 'Bloqueada'], padrao: 'Disponível' },
    },
    lista: { cols: ['empId', 'codigo', 'tipo', 'area', 'valorTabela', 'status', 'clienteId'], busca: ['codigo', 'tipo'], ordem: 'codigo' },
    vinculos: [vf('vendas', 'unidadeId', 'Vendas')],
    decorar: itens => require('./services/vendas').decorarUnidades(itens),
    async validar(d, atual) {
      const e = {};
      if (!atual && d.empId) { const emp = await q.one('SELECT unidadesPrevistas FROM empreendimentos WHERE id = ?', d.empId); const n = await q.val('SELECT COUNT(*) FROM unidades WHERE empId = ? AND ativo = 1', d.empId); if (emp && emp.unidadesPrevistas && n >= emp.unidadesPrevistas) e.codigo = `O empreendimento prevê ${emp.unidadesPrevistas} unidades e já tem ${n}. Aumente as unidades previstas antes.`; }
      if (atual && atual.status !== 'Disponível' && atual.status !== 'Bloqueada' && d.status) e.status = 'Reservada e vendida mudam pelo fluxo de venda.';
      return e;
    },
    podeArquivar: r => (r.status === 'Vendida' || r.status === 'Reservada' ? 'Unidade vendida ou reservada não pode ser arquivada.' : null),
  },
  clientes: {
    prefixo: 'cli', tabela: 'clientes', modulo: 'clientes', rotulo: 'Cliente', plural: 'Clientes', titulo: 'nome', arquivavel: true,
    campos: {
      tipo: { t: 'enum', label: 'Tipo', opcoes: ['PF', 'PJ'], padrao: 'PF' }, nome: T('Nome / razão social', { obrig: 1, max: 140, full: 1 }),
      documento: { t: 'cpfcnpj', label: 'CPF / CNPJ' }, email: { t: 'email', label: 'E-mail' }, telefone: { t: 'phone', label: 'Telefone' },
      cep: { t: 'cep', label: 'CEP' }, endereco: T('Endereço', { max: 160, full: 1 }), cidade: T('Cidade', { max: 80 }), uf: { t: 'uf', label: 'UF' }, obs: T('Observações', { max: 500, full: 1 }),
    },
    lista: { cols: ['nome', 'tipo', 'documento', 'telefone', 'email', 'cidade'], busca: ['nome', 'documento', 'email', 'telefone'], ordem: 'nome' },
    vinculos: [vf('unidades', 'clienteId', 'Unidades'), vf('vendas', 'clienteId', 'Vendas'), vf('vendasMat', 'clienteId', 'Vendas de material'), vf('contas', 'clienteId', 'Contas a receber')],
  },
  fornecedores: {
    prefixo: 'frn', tabela: 'fornecedores', modulo: 'fornecedores', rotulo: 'Fornecedor', plural: 'Fornecedores', titulo: 'nome', arquivavel: true,
    campos: {
      nome: T('Razão social / nome', { obrig: 1, max: 140, full: 1 }), fantasia:T('Nome fantasia',{max:140}), documento: { t: 'cpfcnpj', label: 'CPF / CNPJ' }, ie:T('Inscrição estadual',{max:30}),
      categoriaPadraoId:{t:'ref',label:'Categoria padrão de despesa',ref:'categoriasFin'},
      cep:{t:'cep',label:'CEP'},endereco:T('Logradouro',{max:180}),numero:T('Número',{max:60}),complemento:T('Complemento',{max:120}),
      bairro:T('Bairro',{max:100}),cidade:T('Cidade',{max:100}),uf:{t:'uf',label:'Estado (UF)'},pais:T('País',{max:80}),
      categoria: T('Ramo de atividade', { max: 60 }),
      prazo: { t: 'int', label: 'Prazo de entrega (dias)', min: 0, max: 365, padrao: 0 }, telefone: { t: 'phone', label: 'Telefone' }, email: { t: 'email', label: 'E-mail' }, contato: T('Pessoa de contato', { max: 80 }),
      obs:{t:'textarea',label:'Observações',max:2000,full:1},
    },
    validar:require('./services/fornecedores').validar,
    lista: { cols: ['nome','fantasia','documento','categoriaPadraoId','categoria','prazo','telefone','email'], busca: ['nome','fantasia','cidade','documento','categoria','email'], ordem: 'nome' },
    vinculos: [vf('materiais', 'fornId', 'Materiais'), vf('pedidos', 'fornId', 'Pedidos de compra'), vf('contas', 'fornId', 'Contas a pagar'), vf('contratos', 'fornId', 'Contratos'), vf('movimentacoes', 'fornId', 'Movimentações de estoque')],
  },
  veiculos: {
    prefixo: 'vei', tabela: 'veiculos', modulo: 'frota', rotulo: 'Veículo', plural: 'Frota', titulo: 'placa', arquivavel: true,
    campos: {
      placa: T('Placa', { max: 8 }), codigo: T('Nº da frota / identificação', { max: 30 }),
      tipo: { t: 'enum', label: 'Tipo', opcoes: require('./services/frota').TIPOS, padrao: 'Caminhonete' },
      situacao: { t: 'enum', label: 'Situação', opcoes: ['Disponível', 'Em uso', 'Em manutenção', 'Parado'], padrao: 'Disponível' },
      marca: T('Marca', { obrig: 1, max: 60 }), modelo: T('Modelo / versão', { obrig: 1, max: 80 }),
      anoFabricacao: { t: 'int', label: 'Ano de fabricação', min: 0, max: 2100, padrao: 0 }, anoModelo: { t: 'int', label: 'Ano do modelo', min: 0, max: 2100, padrao: 0 },
      cor: T('Cor', { max: 30 }), combustivel: { t: 'enum', label: 'Combustível', opcoes: ['Não informado', 'Diesel', 'Flex', 'Gasolina', 'Etanol', 'GNV', 'Elétrico', 'Híbrido'], padrao: 'Diesel' },
      renavam: T('RENAVAM', { max: 11 }), chassi: T('Chassi', { max: 30 }),
      categoriaCnh: { t: 'enum', label: 'CNH exigida', opcoes: ['Não informado', 'A', 'B', 'C', 'D', 'E', 'Não se aplica'], padrao: 'B' },
      capacidadeKg: { t: 'num', label: 'Capacidade de carga (kg)', min: 0, max: 1e6, padrao: 0 }, lugares: { t: 'int', label: 'Lugares (com o motorista)', min: 0, max: 100, padrao: 0 },
      hodometro: { t: 'num', label: 'Hodômetro (km)', min: 0, max: 1e8, padrao: 0 }, horimetro: { t: 'num', label: 'Horímetro (horas)', min: 0, max: 1e7, padrao: 0 },
      propriedade: { t: 'enum', label: 'Propriedade', opcoes: ['Não informado', 'Próprio', 'Financiado', 'Alugado', 'Terceiro'], padrao: 'Próprio' },
      documentoProprietario: { t: 'cpfcnpj', label: 'CPF / CNPJ do proprietário' }, proprietario: T('Proprietário no documento', { max: 140 }),
      motoristaId: { t: 'ref', ref: 'funcionarios', label: 'Motorista / responsável' }, obraId: { t: 'ref', ref: 'obras', label: 'Alocado na obra' },
      aquisicao: { t: 'date', label: 'Data de aquisição' }, valorAquisicao: { t: 'money', label: 'Valor de compra (R$)', padrao: 0 }, valorFipe: { t: 'money', label: 'Valor de mercado / FIPE (R$)', padrao: 0 },
      licenciamentoVence: { t: 'date', label: 'Licenciamento (CRLV) vence em' }, ipvaVence: { t: 'date', label: 'IPVA vence em' },
      seguradora: T('Seguradora', { max: 80 }), apolice: T('Nº da apólice', { max: 40 }), seguroVence: { t: 'date', label: 'Seguro vence em' },
      rastreador: T('Rastreador (empresa / ID)', { max: 80 }),
      obs: { t: 'textarea', label: 'Observações', max: 2000, full: 1 },
    },
    lista: { cols: ['placa', 'codigo', 'tipo', 'marca', 'modelo', 'anoModelo', 'situacao', 'motoristaId', 'obraId', 'hodometro', 'licenciamentoVence', 'ipvaVence', 'seguroVence'],
      busca: ['placa', 'codigo', 'marca', 'modelo', 'renavam', 'chassi', 'cor', 'proprietario', 'seguradora', 'apolice'], ordem: 'placa' },
    validar: (d, atual) => require('./services/frota').validar(d, atual),
    decorar: (rows, user) => require('./services/documentos').contar(rows, user, 'veiculos'),
  },
  materiais: {
    prefixo: 'mat', tabela: 'materiais', modulo: 'estoque', rotulo: 'Material', plural: 'Materiais', titulo: 'nome', arquivavel: true,
    campos: {
      nome: T('Material / insumo', { obrig: 1, max: 140, full: 1 }),
      categoria: { t: 'enum', label: 'Categoria', opcoes: ['Aglomerantes', 'Agregados', 'Aço', 'Alvenaria', 'Hidráulica', 'Elétrica', 'Acabamento', 'EPI', 'Ferramentas', 'Placas', 'Outros'], padrao: 'Outros' },
      unidade: T('Unidade (un, m³, saco…)', { obrig: 1, max: 12, padrao: 'un' }), minimo: { t: 'num', label: 'Estoque mínimo', min: 0, max: 1e9, padrao: 0 },
      fornId: { t: 'ref', ref: 'fornecedores', label: 'Fornecedor principal' }, local: { t: 'enum', label: 'Local de armazenagem', opcoes: ['Fábrica', 'Almoxarifado'], vazio: 'Não informado' },
      estoque: { t: 'num', label: 'Em estoque', readonly: 1 }, custoMedio: { t: 'money', label: 'Custo médio (R$)', readonly: 1 },
      precoVenda: { t: 'money', label: 'Preço de venda sugerido (R$)', padrao: 0 },
      fotoEm: T('Foto atualizada em', { readonly: 1 }),
      estoqueInicial: { t: 'num', label: 'Estoque inicial', min: 0, max: 1e9, virtual: 1, criarSo: 1, padrao: 0 }, custoInicial: { t: 'money', label: 'Custo unitário inicial (R$)', virtual: 1, criarSo: 1, padrao: 0 },
    },
    lista: { cols: ['nome', 'categoria', 'unidade', 'estoque', 'minimo', 'custoMedio', 'fornId', 'local'], busca: ['nome', 'categoria', 'local'], ordem: 'nome' },
    vinculos: [vf('movimentacoes', 'matId', 'Movimentações'), vf('passoMateriais', 'matId', 'Passos de obra'), vf('pedidoItens', 'matId', 'Pedidos de compra'), vf('vendaMatItens', 'matId', 'Vendas de material')],
    validar(d) { const e = {}; if (d.estoqueInicial > 0 && !(d.custoInicial > 0)) e.custoInicial = 'Informe o custo unitário do estoque inicial.'; return e; },
    async depois(id, atual, d, virt, ctx) { if (virt.estoqueInicial > 0) await require('./services/estoque').ajusteInicial(ctx, id, virt.estoqueInicial, virt.custoInicial); },
  },
  funcionarios: {
    prefixo: 'fun', tabela: 'funcionarios', modulo: 'funcionarios', rotulo: 'Funcionário', plural: 'Funcionários', titulo: 'nome', arquivavel: true,
    campos: {
      nome: T('Nome completo', { obrig: 1, max: 140, full: 1 }), cpf: { t: 'cpf', label: 'CPF' }, cnpj: { t: 'cpfcnpj', label: 'CNPJ (prestador ou corretor)' }, fantasia: T('Nome fantasia', { max: 140 }),
      cargo: T('Cargo / função', { max: 80 }), unidade: T('Empresa / unidade / registro', { max: 140 }), creci: T('CRECI', { max: 40 }),
      vinculo: { t: 'enum', label: 'Vínculo', opcoes: ['CLT', 'Terceiro', 'Autônomo', 'Estagiário', 'Corretor'], padrao: 'CLT' },
      status: { t: 'enum', label: 'Situação', opcoes: ['Ativo', 'Férias', 'Afastado', 'Desligado'], padrao: 'Ativo' },
      obraId: { t: 'ref', ref: 'obras', label: 'Alocado na obra' }, salario: { t: 'money', label: 'Salário (R$)', padrao: 0, perm: 'funcionarios:salario' },
      encargosPct: { t: 'num', label: 'Encargos (% sobre o salário)', min: 0, max: 300, padrao: 0 },
      admissao: { t: 'date', label: 'Admissão' }, desligamento: { t: 'date', label: 'Desligamento' }, telefone: { t: 'phone', label: 'Telefone' }, email: { t: 'email', label: 'E-mail' }, ctps: T('CTPS', { max: 30 }),
    },
    lista: { cols: ['nome', 'cpf', 'cargo', 'vinculo', 'status', 'obraId', 'salario', 'admissao', 'telefone'], busca: ['nome', 'cpf', 'cnpj', 'fantasia', 'cargo', 'unidade', 'creci'], ordem: 'nome' },
    vinculos: [vf('folhaItens', 'funcId', 'Itens de folha'), vf('veiculos', 'motoristaId', 'Veículos (motorista)')],
    validar(d, atual) {
      const e = {}; const st = d.status || (atual && atual.status);
      if (d.cnpj && d.cnpj.length !== 14) e.cnpj = 'Informe um CNPJ. O CPF tem campo próprio.';
      if (d.desligamento && d.admissao && d.desligamento < d.admissao) e.desligamento = 'Desligamento antes da admissão.';
      if (st === 'Desligado' && d.obraId) e.obraId = 'Funcionário desligado não fica alocado em obra.';
      return e;
    },
    async depois(id, atual, d, virt, ctx) {
      const novo = await q.one('SELECT obraId, status, desligamento FROM funcionarios WHERE id = ?', id); const hoje = U.hoje();
      if (novo.status === 'Desligado' && !novo.desligamento) await q.run('UPDATE funcionarios SET desligamento = ? WHERE id = ?', hoje, id);
      const aberta = await q.one('SELECT id, obraId FROM alocacoes WHERE funcId = ? AND ate IS NULL', id);
      if (!aberta || (aberta.obraId || null) !== (novo.obraId || null)) { if (aberta) await q.run('UPDATE alocacoes SET ate = ? WHERE id = ?', hoje, aberta.id); if (novo.obraId) await q.run('INSERT INTO alocacoes (funcId, obraId, de) VALUES (?,?,?)', id, novo.obraId, hoje); }
    },
  },
  obras: {
    prefixo: 'obr', tabela: 'obras', modulo: 'obras', rotulo: 'Obra', plural: 'Obras', titulo: 'nome', arquivavel: true,
    campos: {
      nome: T('Nome da obra', { obrig: 1, max: 140, full: 1 }), empId: { t: 'ref', ref: 'empreendimentos', label: 'Empreendimento' },
      tipoObra: { t: 'enum', label: 'Tipo de obra', opcoes: ['Padrão', 'Placas'], padrao: 'Padrão' },
      planta: { t: 'enum', label: 'Formato da planta (obras de placas)', opcoes: ['Retangular', 'Quadrada', 'Em L', 'Em U'], padrao: 'Retangular' },
      qtdCasas: { t: 'int', label: 'Quantidade de casas', min: 0, max: 10000 }, tipoCasa: { t: 'enum', label: 'Tipo de casa', opcoes: MODALIDADES_CASA, vazio: 'Não informado' },
      orcamento: { t: 'money', label: 'Orçamento (R$)', padrao: 0 }, inicio: { t: 'date', label: 'Início', obrig: 1 }, previsao: { t: 'date', label: 'Previsão de término', obrig: 1 },
      cno: T('CNO da obra', { max: 30 }), cib: T('CIB', { max: 30 }),
      matricula: T('Matrícula do imóvel', { max: 100 }), resp: T('Engenheiro responsável', { max: 100 }), endereco: T('Endereço', { max: 200, full: 1 }), pausada: { t: 'bool', label: 'Obra pausada' },
      usarModelo: { t: 'bool', label: 'Criar os passos padrão', virtual: 1, criarSo: 1 },
    },
    lista: { cols: ['nome', 'matricula', 'empId', 'tipoObra', 'qtdCasas', 'tipoCasa', 'orcamento', 'inicio', 'previsao', 'resp'], busca: ['nome', 'matricula', 'cno', 'cib', 'resp', 'endereco', 'tipoCasa'], ordem: 'nome' },
    vinculos: [vf('passos', 'obraId', 'Passos'), vf('contratos', 'obraId', 'Contratos'), vf('contas', 'obraId', 'Contas financeiras'), vf('movimentacoes', 'obraId', 'Movimentações de estoque'), vf('funcionarios', 'obraId', 'Funcionários alocados'), vf('tarefas', 'obraId', 'Tarefas'), vf('diario', 'obraId', 'Diário de obra'), vf('pedidos', 'obraId', 'Pedidos de compra'), vf('folhaItens', 'obraId', 'Itens de folha'), vf('alocacoes', 'obraId', 'Histórico de alocações'), vf('veiculos', 'obraId', 'Veículos alocados')],
    async validar(d,atual,ctx) { const e = {};
      if(d.tipoObra==='Placas' && atual?.tipoObra!=='Placas' && !ctx.casa && !ctx.exemplo) throw U.bad('Inicie a planta em Obras → Casas.');
      if(atual && await q.val('SELECT id FROM casas WHERE obra=?',atual.id) && ((d.tipoObra && d.tipoObra!=='Placas') || (d.orcamentoC!=null && d.orcamentoC!==atual.orcamentoC)))throw U.bad('Tipo e orçamento vinculados a Casas.');
      if (d.inicio && d.previsao && d.previsao < d.inicio) e.previsao = 'A previsão de término não pode ser antes do início.'; return e; },
    decorar: (itens) => require('./services/obras').decorarObras(itens),
    async depois(id, atual, d, virt, ctx) { if (virt.usarModelo) await require('./services/obras').modeloPadrao(ctx, id, true); },
  },
  contratos: {
    prefixo: 'ctr', tabela: 'contratos', modulo: 'contratos', rotulo: 'Contrato', plural: 'Contratos', titulo: 'nome', arquivavel: true,
    campos: {
      nome: T('Objeto do contrato', { obrig: 1, max: 160, full: 1 }), obraId: { t: 'ref', ref: 'obras', label: 'Obra', obrig: 1 }, empresa: T('Contratada (empresa / pessoa)', { max: 140 }),
      fornId: { t: 'ref', ref: 'fornecedores', label: 'Fornecedor cadastrado' }, tipo: { t: 'enum', label: 'Tipo', opcoes: ['Empreitada', 'Fornecimento', 'Serviço', 'Projeto', 'Locação', 'Outro'], padrao: 'Empreitada' },
      status: { t: 'enum', label: 'Situação', opcoes: ['Rascunho', 'Vigente', 'Encerrado', 'Rescindido'], padrao: 'Vigente' },
      valor: { t: 'money', label: 'Valor do contrato (R$)', padrao: 0 }, inicio: { t: 'date', label: 'Início' }, fim: { t: 'date', label: 'Término' },
      retencaoPct: { t: 'num', label: 'Retenção nas medições (%)', min: 0, max: 100, padrao: 0 }, obs: T('Observações', { max: 1100, full: 1 }),
    },
    lista: { cols: ['nome', 'obraId', 'empresa', 'tipo', 'status', 'valor', 'inicio', 'fim'], busca: ['nome', 'empresa'], ordem: 'nome' },
    vinculos: [vf('contas', 'contratoId', 'Contas financeiras'), vf('medicoes', 'contratoId', 'Medições')],
    async validar(d, atual) { const e = {}; if(atual&&await q.val('SELECT id FROM casas WHERE contrato=?',atual.id))throw U.conflict('Contrato vinculado a Casas.'); if (d.inicio && d.fim && d.fim < d.inicio) e.fim = 'O término não pode ser antes do início.'; if (atual && d.valorC !== undefined) { const comp = await q.val("SELECT COALESCE(SUM(valorC),0) FROM contas WHERE contratoId = ? AND status = 'Aberta'", atual.id); if (d.valorC < comp) e.valor = `O valor não pode ficar abaixo do que já foi lançado (${U.fromC(comp).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}).`; } return e; },
    decorar: (itens) => require('./services/contratos').decorarContratos(itens),
  },
  contratosImob: {
    prefixo: 'cim', tabela: 'contratosImob', modulo: 'contratosimob', rotulo: 'Contrato da imobiliária', plural: 'Contratos de vendas ou compras da imobiliária', titulo: 'objeto', arquivavel: true,
    campos: {
      comprador: T('Comprador', { obrig: 1, max: 160 }), vendedor: T('Vendedor', { max: 160 }),
      objeto: T('Objeto da compra', { obrig: 1, max: 300, full: 1 }), telefone: { t: 'phone', label: 'Telefone de contato do comprador' },
      valor: { t: 'money', label: 'Valor do contrato (R$)', padrao: 0 }, data: { t: 'date', label: 'Data do contrato' },
      situacao: { t: 'enum', label: 'Situação do contrato', opcoes: ['Contrato Assinado', 'Contrato Pendente', 'Venda Não Concluída', 'Escritura Realizada', 'Pendente Testemunhas', 'Pendente Vendedor', 'Pendente Comprador', 'Pendente Interveniente'], padrao: 'Contrato Pendente' },
      obs: T('Observações', { max: 2000, full: 1 }),
    },
    lista: { cols: ['data', 'comprador', 'vendedor', 'objeto', 'valor', 'situacao', 'telefone'], busca: ['comprador', 'vendedor', 'objeto', 'telefone', 'obs'], ordem: 'data' }, vinculos: [],
    decorar: (rows, user) => require('./services/documentos').contar(rows, user, 'contratosImob'),
  },
  tarefas: {
    prefixo: 'tar', tabela: 'tarefas', modulo: 'tarefas', rotulo: 'Tarefa', plural: 'Tarefas', titulo: 'titulo', arquivavel: true,
    campos: {
      titulo: T('Título', { obrig: 1, max: 160, full: 1 }), obraId: { t: 'ref', ref: 'obras', label: 'Obra' }, respId: { t: 'ref', ref: 'users', label: 'Responsável' },
      prio: { t: 'enum', label: 'Prioridade', opcoes: ['Alta', 'Média', 'Baixa'], padrao: 'Média' }, status: { t: 'enum', label: 'Situação', opcoes: ['Aberta', 'Em andamento', 'Resolvida'], padrao: 'Aberta' },
      prazo: { t: 'date', label: 'Prazo' }, obs: T('Observações', { max: 500, full: 1 }),
    },
    lista: { cols: ['titulo', 'obraId', 'prio', 'status', 'prazo', 'respId'], busca: ['titulo', 'obs'], ordem: 'prazo' }, vinculos: [],
  },
  diario: {
    prefixo: 'dia', tabela: 'diario', modulo: 'diario', rotulo: 'Registro do diário', plural: 'Diário de obra', titulo: 'data', arquivavel: true,
    campos: {
      obraId: { t: 'ref', ref: 'obras', label: 'Obra', obrig: 1, criarSo: 1 }, data: { t: 'date', label: 'Data', obrig: 1 },
      clima: { t: 'enum', label: 'Clima', opcoes: ['Bom', 'Nublado', 'Chuva leve', 'Chuva forte'], padrao: 'Bom' }, equipe: { t: 'int', label: 'Pessoas na obra', min: 0, max: 5000, padrao: 0 },
      servicos: T('Serviços executados', { max: 2000, full: 1 }), ocorrencias: T('Ocorrências', { max: 2000, full: 1 }),
    },
    lista: { cols: ['data', 'obraId', 'clima', 'equipe', 'servicos', 'ocorrencias'], busca: ['servicos', 'ocorrencias'], ordem: 'data' }, vinculos: [],
    validar(d) { const e = {}; if (d.data && d.data > U.hoje()) e.data = 'Não é possível registrar o diário de uma data futura.'; return e; },
  },
  categoriasFin: {
    prefixo: 'cat', tabela: 'categoriasFin', modulo: 'financeiro', rotulo: 'Categoria financeira', plural: 'Categorias financeiras', titulo: 'nome', arquivavel: true,
    campos: { nome: T('Nome', { obrig: 1, max: 80 }), tipo: { t: 'enum', label: 'Natureza', opcoes: ['Receita', 'Despesa', 'Receita e Despesa'], obrig: 1 },
      principalId: {t:'ref', label:'Categoria principal', ref:'categoriasFin'},
      dreReceita: { t:'enum', label:'Grupo DRE de receita', opcoes:['Receitas sem grupo','Receita Operacional Bruta','Receita Financeira','Outras Receitas','Não Exibir no DRE'], padrao:'Receitas sem grupo', obrig:1 },
      dreDespesa: { t:'enum', label:'Grupo DRE de despesa', opcoes:['Despesas sem grupo','Deduções da Receita Bruta','Custos','Despesas Operacionais','Despesa Financeira','IR e CSLL','Outras Despesas','Não Exibir no DRE'], padrao:'Despesas sem grupo', obrig:1 },
      apropriaObra: { t: 'bool', label: 'Incluir despesas no custo da obra' } },
    async validar(d, atual) {
      if (atual?.interna) throw U.conflict('Categoria reservada ao sistema.');
      const pai = 'principalId' in d ? d.principalId : atual?.principalId;
      const tipo = d.tipo || atual?.tipo;
      if (pai) {
        const p = await q.one('SELECT * FROM categoriasFin WHERE id=?', pai);
        if (!p || p.principalId || p.interna || !p.ativo || pai === atual?.id)
          return {principalId:'Escolha uma categoria principal ativa.'};
        if (p.tipo !== 'Receita e Despesa' && p.tipo !== tipo)
          return {tipo:'A natureza deve ser compatível com a categoria principal.'};
        if (!atual) {
          if (d.dreReceita === 'Receitas sem grupo') d.dreReceita = p.dreReceita;
          if (d.dreDespesa === 'Despesas sem grupo') d.dreDespesa = p.dreDespesa;
        }
      }
      if (atual && (pai || tipo !== atual.tipo)) {
        const filhas = await q.all('SELECT tipo FROM categoriasFin WHERE principalId=?',atual.id);
        if (pai && filhas.length) return {principalId:'Esta categoria já tem subcategorias.'};
        if (tipo !== 'Receita e Despesa' && filhas.some(f=>f.tipo!==tipo))
          return {tipo:'A natureza precisa atender às subcategorias vinculadas.'};
      }
      if (!atual || !['Receita','Despesa'].includes(d.tipo) || d.tipo === atual.tipo) return;
      if (d.tipo==='Receita' && await q.val('SELECT 1 FROM fornecedores WHERE categoriaPadraoId=?',atual.id))
        return {tipo:'Categoria padrão de fornecedor. Mantenha a natureza de despesa ou altere o fornecedor.'};
      const contrario = d.tipo === 'Receita' ? 'Pagar' : 'Receber';
      const fixas = contrario === 'Pagar' ? ['cat_estoque','cat_folha','cat_empreit','cat_outrasdsp'] : ['cat_venda','cat_vendamat'];
      if (fixas.includes(atual.id) || await q.val('SELECT 1 FROM contas WHERE catId=? AND tipo=? LIMIT 1',atual.id,contrario))
        return {tipo:'Há lançamentos ou rotinas que usam a outra natureza. Selecione Receita e Despesa.'};
    },
    lista: { cols: ['nome', 'tipo', 'apropriaObra'], csv: ['nome','principalId','tipo','dreReceita','dreDespesa','apropriaObra'], busca: ['nome'], ordem: 'nome' }, vinculos: [vf('contas', 'catId', 'Contas financeiras'),vf('categoriasFin','principalId','Subcategorias')],
    async podeArquivar(r) {
      if (await q.val('SELECT 1 FROM fornecedores WHERE categoriaPadraoId=?',r.id)) return 'Altere a categoria padrão dos fornecedores vinculados antes de arquivar.';
      if (r.interna || ['cat_venda','cat_vendamat'].includes(r.id)) return 'Categoria usada pelo próprio sistema.';
      if (await q.val('SELECT 1 FROM categoriasFin WHERE principalId=? AND ativo=1',r.id)) return 'Arquive primeiro as subcategorias.';
    },
    async podeRestaurar(r) {
      if (r.principalId && !await q.val('SELECT 1 FROM categoriasFin WHERE id=? AND ativo=1',r.principalId)) return 'Restaure primeiro a categoria principal.';
      if (await q.val('SELECT 1 FROM categoriasFin WHERE lower(nome)=lower(?) AND ativo=1 AND NOT interna',r.nome)) return 'Já existe uma categoria ativa com este nome.';
    },
    aoExcluir(r) { if (r.interna || ['cat_venda','cat_vendamat'].includes(r.id)) throw U.conflict('Categoria usada pelo próprio sistema.'); },
  },
  destinos: {
    prefixo: 'dst', tabela: 'destinos', modulo: 'financeiro', rotulo: 'Destinação', plural: 'Destinação dos gastos', titulo: 'nome', arquivavel: true,
    campos: {
      nome: T('Nome', { obrig: 1, max: 120, full: 1 }), tipo: { t: 'enum', label: 'Tipo', opcoes: ['Unidade', 'Setor', 'Evento', 'Treinamento', 'Projeto', 'Outro'], padrao: 'Unidade' },
      resp: T('Responsável', { max: 80 }), obs: T('Observações', { max: 500, full: 1 }),
    },
    lista: { cols: ['nome', 'tipo', 'resp', 'obs'], busca: ['nome', 'resp', 'obs'], ordem: 'nome' },
    vinculos: [vf('contas', 'destinoId', 'Contas a pagar'), vf('despesas', "(dados::jsonb->>'destinoId')", 'Lançamentos de despesas')],
  },
  bancos: {
    prefixo: 'bco', tabela: 'bancos', modulo: 'financeiro', rotulo: 'Conta (caixa/banco)', plural: 'Caixas e bancos', titulo: 'nome', arquivavel: true,
    campos: { nome: T('Nome', { obrig: 1, max: 80 }), tipo: { t: 'enum', label: 'Tipo', opcoes: ['Caixa', 'Banco'], padrao: 'Banco' }, saldoInicial: { t: 'money', label: 'Saldo inicial (R$)', padrao: 0, criarSo: 1 } },
    lista: { cols: ['nome', 'tipo', 'saldoInicial'], busca: ['nome'], ordem: 'nome' }, vinculos: [vf('liquidacoes', 'bancoId', 'Baixas'), vf('formasPagamento', 'bancoId', 'Formas de pagamento'), vf('contas', 'bancoPrevistoId', 'Títulos com esta conta prevista')],
    podeArquivar: r => (r.id === 'banco_caixa' ? 'O Caixa é usado pelo sistema.' : null),
  },
};
for (const [k, e] of Object.entries(ENTIDADES)) e.nome = k;
// quais entidades o CRUD genérico expõe (as demais têm rotas próprias)
module.exports = { MODALIDADES_CASA, ENTIDADES };
