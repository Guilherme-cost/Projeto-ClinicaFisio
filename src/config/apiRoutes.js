// Todas as rotas da API em um lugar só.
export const ROTAS = {
  login: "/api/auth/login",
  primeiroAcesso: "/api/auth/primeiro-acesso",

  pacientes: "/api/pacientes",
  paciente: (id) => `/api/pacientes/${id}`,
  reativarPaciente: (id) => `/api/pacientes/${id}/reativar`,

  dashboard: "/api/dashboard",

  avisos: "/api/avisos",
  aviso: (id) => `/api/avisos/${id}`,
  reativarAviso: (id) => `/api/avisos/${id}/reativar`,
  avisosNaoLidos: "/api/avisos/nao-lidos",
  avisoLido: (chave) => `/api/avisos/${encodeURIComponent(chave)}/lido`,
  avisosLidos: "/api/avisos/lidos",

  filaEspera: "/api/fila-espera",
  filaItem: (id) => `/api/fila-espera/${id}`,
  filaPrioridades: "/api/fila-espera/prioridades",
  filaAgendar: (id) => `/api/fila-espera/${id}/agendar`,

  agendamentos: "/api/agendamentos",
  agendamento: (id) => `/api/agendamentos/${id}`,
  agendamentosOpcoes: "/api/agendamentos/opcoes",

  // ---------- Configurações ----------
  empresas: "/api/empresas",
  empresa: (id) => `/api/empresas/${id}`,
  reativarEmpresa: (id) => `/api/empresas/${id}/reativar`,

  grupos: "/api/grupos",
  grupo: (id) => `/api/grupos/${id}`,
  reativarGrupo: (id) => `/api/grupos/${id}/reativar`,

  usuarios: "/api/usuarios",
  usuario: (id) => `/api/usuarios/${id}`,
  reativarUsuario: (id) => `/api/usuarios/${id}/reativar`,
  resetarSenhaUsuario: (id) => `/api/usuarios/${id}/resetar-senha`,
  statusUsuario: "/api/auxiliares/status-usuario",

  especialidades: "/api/especialidades",
  especialidade: (id) => `/api/especialidades/${id}`,
  reativarEspecialidade: (id) => `/api/especialidades/${id}/reativar`,

  profissionais: "/api/profissionais",
  profissional: (id) => `/api/profissionais/${id}`,
  reativarProfissional: (id) => `/api/profissionais/${id}/reativar`,

  procedimentos: "/api/procedimentos",
  procedimento: (id) => `/api/procedimentos/${id}`,
  reativarProcedimento: (id) => `/api/procedimentos/${id}/reativar`,

  // ---------- Fila do dia e horários de trabalho ----------
  filaDia: "/api/fila-dia",
  filaDiaItem: (id) => `/api/fila-dia/${id}`, // PUT e DELETE (id = expediente.id)
  filaDiaCopiar: "/api/fila-dia/copiar",
  disponibilidade: "/api/agendamentos/disponibilidade",
  horariosTrabalho: (idProfissional) => `/api/profissionais/${idProfissional}/horarios-trabalho`,
  statusAgendamento: (id) => `/api/agendamentos/${id}/status`,
  encaixe: "/api/agendamentos/encaixe",
  alocarAgendamento: (id) => `/api/agendamentos/${id}/alocar`,
  chegadaAgendamento: (id) => `/api/agendamentos/${id}/chegada`,

  // ---------- Estoque ----------
  estoqueResumo: "/api/estoque/resumo",
  estoqueCategorias: "/api/estoque/categorias",
  estoqueItens: "/api/estoque/itens",
  estoqueItem: (id) => `/api/estoque/itens/${id}`,
  reativarItemEstoque: (id) => `/api/estoque/itens/${id}/reativar`,
  estoqueEntrada: (id) => `/api/estoque/itens/${id}/entrada`,
  estoqueSaida: (id) => `/api/estoque/itens/${id}/saida`,
  estoqueMovimentacoes: "/api/estoque/movimentacoes",
  estoqueInventario: "/api/estoque/inventario",

  // ---------- Chat ----------
  chatUsuarios: "/api/chat/usuarios",
  chatUsuario: (id) => `/api/chat/usuarios/${id}`,
  chatConversas: "/api/chat/conversas",
  chatConversa: (id) => `/api/chat/conversas/${id}`,
  chatParticipantes: (id) => `/api/chat/conversas/${id}/participantes`,
  chatParticipante: (id, idUsuario) => `/api/chat/conversas/${id}/participantes/${idUsuario}`,
  chatLida: (id) => `/api/chat/conversas/${id}/lida`,
  chatMensagens: (id) => `/api/chat/conversas/${id}/mensagens`,
  chatMensagem: (id) => `/api/chat/mensagens/${id}`,
  chatHub: "/hubs/chat", // tempo real (SignalR)
};