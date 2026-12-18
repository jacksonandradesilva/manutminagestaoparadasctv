// Componente principal da aplicação
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
// Importações do React Router
import { NavLink, Route, Routes } from 'react-router-dom';
// Importações de componentes e funções auxiliares
import {
  clearAccessAuditLogs,
  clearAllAuditLogs,
  deleteUserAccess,
  PAGE_ACCESS_KEYS,
  fetchAuditLogs,
  fetchManagedUserAccesses,
  getCurrentSession,
  getIsCurrentUserAdmin,
  getCurrentUserAccessProfile,
  getRelatorioTurnosNotas,
  getState,
  getStorageStatus,
  saveHistoricoParadas,
  saveRelatorioTurnosNotas,
  saveState,
  signInWithPassword,
  signOut,
  signUpWithPassword,
  subscribeAuthChanges,
  updateUserAccessPermissions,
  updateUserAccessStatus,
  writeAuditLog
} from './store';
// Importações de componentes de página
import { buildTimestampFromDateAndTime, getReleaseDateLabel, toDateInputValue, buildTimestampFromTime, formatDateOnly, formatDateTime, formatElapsed, formatMinutes, getDurationInMinutes, getOngoingDurationMilliseconds, parseTimeToMinutes } from './utils';
// Importações de estilos
const DowntimeTimelineChart = lazy(() => import('./DowntimeTimelineChart'));
const MaintenanceMetricsDashboard = lazy(() => import('./MaintenanceMetricsDashboard'));
const MonthlySupervisorComparisonPage = lazy(() => import('./MonthlySupervisorComparisonPage'));
const LubrificadoresPage = lazy(() => import('./LubrificadoresPage'));
const GestaoLubrificacaoPage = lazy(() => import('./GestaoLubrificacaoPage'));
const GestaoLubrificacaoGraficosPage = lazy(() => import('./GestaoLubrificacaoGraficosPage'));
const ExportacaoDadosPage = lazy(() => import('./ExportacaoDadosPage'));
const TURNOS = ['A', 'B', 'C', 'D'];
const PAGE_ACCESS_OPTIONS = [
  { key: 'dashboard', label: 'Status - Mina Manutencao', path: '/' },
  { key: 'status-mina-editar', label: 'Editar registros do Status - Mina Manutencao', path: '/' },
  { key: 'status-mina-excluir', label: 'Excluir registros do Status - Mina Manutencao', path: '/' },
  { key: 'historico', label: 'Gestao de parada', path: '/historico' },
  { key: 'historico-editar', label: 'Editar registros da gestao de parada', path: '/historico' },
  { key: 'historico-excluir', label: 'Excluir registros da gestao de parada', path: '/historico' },
  { key: 'relatorio-turnos', label: 'Relatorio por turno', path: '/relatorio-turnos' },
  { key: 'historico-opcoes', label: 'Historico por opcao', path: '/historico-opcoes' },
  { key: 'historico-datas', label: 'Paradas por equipamento e periodo', path: '/filtro-datas' },
  { key: 'dashboard-turnos', label: 'Dashboard por turno', path: '/dashboard-turnos' },
  { key: 'graficos-supervisao', label: 'Graficos por supervisao', path: '/graficos-supervisao' },
  { key: 'comparativo-supervisao-mensal', label: 'Comparativo mensal por supervisao e equipamento', path: '/comparativo-supervisao-mensal' },
  { key: 'indicadores-manutencao', label: 'Indicadores MTTR / MTBF', path: '/indicadores-manutencao' },
  { key: 'agente-ia', label: 'Agente IA', path: '/agente-ia' },
  { key: 'lubrificadores', label: 'Controle de Lubrificadores', path: '/lubrificadores' },
  { key: 'lubrificadores-editar', label: 'Editar registros do controle de lubrificadores', path: '/lubrificadores' },
  { key: 'lubrificadores-excluir', label: 'Excluir registros do controle de lubrificadores', path: '/lubrificadores' },
  { key: 'gestao-lubrificacao', label: 'Gestao de Lubrificacao', path: '/gestao-lubrificacao' },
  { key: 'gestao-lubrificacao-editar', label: 'Editar registros da gestao de lubrificacao', path: '/gestao-lubrificacao' },
  { key: 'gestao-lubrificacao-excluir', label: 'Excluir registros da gestao de lubrificacao', path: '/gestao-lubrificacao' },
  { key: 'gestao-lubrificacao-graficos', label: 'Graficos Mensais de Lubrificacao', path: '/gestao-lubrificacao-graficos' }
];

function normalizeAllowedPages(pages) {
  if (!Array.isArray(pages)) {
    return [];
  }

  const validKeys = new Set(PAGE_ACCESS_KEYS);

  return [...new Set(
    pages
      .map((item) => String(item || '').trim())
      .filter((item) => validKeys.has(item))
  )];
}

function getPageLabelByKey(pageKey) {
  const found = PAGE_ACCESS_OPTIONS.find((item) => item.key === pageKey);
  return found?.label || pageKey;
}
// Função para normalizar texto, removendo acentos e convertendo para minúsculas
function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function getRecordDateKey(value) {
  const text = String(value || '').trim();
  const brazilianDate = text.match(/^(\d{2})\/(\d{2})\/(\d{4})/);

  if (brazilianDate) {
    return `${brazilianDate[3]}-${brazilianDate[2]}-${brazilianDate[1]}`;
  }

  const isoDate = text.match(/^(\d{4}-\d{2}-\d{2})/);
  return isoDate ? isoDate[1] : '';
}

function toParadaBase(historicoParadas) {
  const list = Array.isArray(historicoParadas) ? historicoParadas : [];
  const onlyParado = list.filter((item) => normalizeText(item?.status) === 'parado');
  return onlyParado.length > 0 ? onlyParado : list;
}

function groupParadasBy(list, fieldName, nowMs = Date.now()) {
  const grouped = new Map();

  list.forEach((item) => {
    const key = String(item?.[fieldName] || 'Nao informado').trim() || 'Nao informado';
    const prev = grouped.get(key) || { label: key, quantidade: 0, minutos: 0 };

    grouped.set(key, {
      label: key,
      quantidade: prev.quantidade + 1,
      minutos: prev.minutos + getDurationInMinutes(item, nowMs)
    });
  });

  return [...grouped.values()].sort((a, b) => {
    if (b.quantidade !== a.quantidade) {
      return b.quantidade - a.quantidade;
    }

    return b.minutos - a.minutos;
  });
}

function buildAgentReply(question, historicoParadas, nowMs = Date.now()) {
  const pergunta = normalizeText(question);
  const baseParadas = toParadaBase(historicoParadas);

  if (!pergunta) {
    return {
      title: 'Escreva uma pergunta',
      content: 'Exemplo: qual painel teve mais parada?'
    };
  }

  if (baseParadas.length === 0) {
    return {
      title: 'Sem dados para analisar',
      content: 'Ainda nao existem registros de parada no historico.'
    };
  }

  const painelRank = groupParadasBy(baseParadas, 'nome', nowMs);
  const supervisaoRank = groupParadasBy(baseParadas, 'supervisor', nowMs);
  const turnoRank = groupParadasBy(baseParadas, 'turno', nowMs);
  const turmaRank = groupParadasBy(baseParadas, 'turma', nowMs);
  const totalMinutos = baseParadas.reduce((acc, item) => acc + getDurationInMinutes(item, nowMs), 0);

  const wantsPainel = pergunta.includes('painel');
  const wantsEquipamento = pergunta.includes('tag') || pergunta.includes('equipamento') || pergunta.includes('equip');
  const wantsTurno = pergunta.includes('turno');
  const wantsTurma = pergunta.includes('turma');
  const wantsMost = pergunta.includes('mais') || pergunta.includes('maior');
  const wantsSupervisao = pergunta.includes('supervisao') || pergunta.includes('supervisor');
  const wantsTotalTime = pergunta.includes('tempo total') || pergunta.includes('horario total') || pergunta.includes('duracao total');
  const wantsCount = pergunta.includes('quantas') || pergunta.includes('quantidade') || pergunta.includes('total de paradas') || pergunta.includes('total de parada');

  if (wantsEquipamento && (wantsMost || wantsSupervisao)) {
    const paradasComTag = baseParadas.filter((item) => String(item.tagEquipamento || '').trim());

    if (paradasComTag.length === 0) {
      return {
        title: 'Nenhuma parada com Tag cadastrada',
        content: 'Cadastre a Tag do equipamento para identificar as paradas por equipamento.'
      };
    }

    const rankingTags = groupParadasBy(paradasComTag, 'tagEquipamento', nowMs);
    const equipamentoMaisParadas = rankingTags[0];
    const paradasDoEquipamento = paradasComTag.filter(
      (item) => String(item.tagEquipamento || '').trim() === equipamentoMaisParadas.label
    );
    const supervisaoMaisParadas = groupParadasBy(paradasDoEquipamento, 'supervisor', nowMs)[0];

    return {
      title: 'Equipamento com mais paradas',
      content: `O equipamento identificado pela Tag ${equipamentoMaisParadas.label} teve mais paradas: ${equipamentoMaisParadas.quantidade} registros, somando ${formatMinutes(equipamentoMaisParadas.minutos)}. A supervisao com mais registros desse equipamento foi ${supervisaoMaisParadas.label}, com ${supervisaoMaisParadas.quantidade} paradas.`
    };
  }

  if (wantsSupervisao && wantsMost) {
    const top = supervisaoRank[0];
    return {
      title: 'Supervisao com mais paradas',
      content: `A supervisao ${top.label} teve mais paradas: ${top.quantidade} registros, somando ${formatMinutes(top.minutos)}.`
    };
  }

  if (wantsPainel && wantsMost) {
    const top = painelRank[0];
    return {
      title: 'Painel com mais paradas',
      content: `O painel ${top.label} teve mais paradas: ${top.quantidade} registros, somando ${formatMinutes(top.minutos)}.`
    };
  }

  if (wantsTurno && wantsMost) {
    const top = turnoRank[0];
    return {
      title: 'Turno com mais paradas',
      content: `O turno ${top.label} lidera com ${top.quantidade} registros e ${formatMinutes(top.minutos)} de parada acumulada.`
    };
  }

  if (wantsTurma && wantsMost) {
    const top = turmaRank[0];
    return {
      title: 'Turma com mais paradas',
      content: `A turma ${top.label} teve ${top.quantidade} paradas, totalizando ${formatMinutes(top.minutos)}.`
    };
  }

  if (wantsTotalTime) {
    return {
      title: 'Tempo total de parada',
      content: `O tempo total acumulado nas paradas e ${formatMinutes(totalMinutos)}.`
    };
  }

  if (wantsCount) {
    return {
      title: 'Quantidade de paradas',
      content: `Foram registradas ${baseParadas.length} paradas no historico analisado.`
    };
  }

  return {
    title: 'Pergunta nao reconhecida',
    content: 'Tente perguntar sobre painel, equipamento por Tag, supervisao, turno, turma, quantidade total ou tempo total de parada.'
  };
}

function SessionBar({ email, isAdmin, onSignOut }) {
  return (
    <div className="session-bar">
      <span>Sessao ativa: {email || 'Usuario autenticado'}</span>
      <div className="session-actions">
        {isAdmin && <LinkButton to="/admin-acessos">Liberacao de Acessos</LinkButton>}
        {isAdmin && <LinkButton to="/admin-auditoria">Auditoria Admin</LinkButton>}
        {isAdmin && <LinkButton to="/exportacao-dados">Exportar Dados</LinkButton>}
        <button type="button" className="btn secundario" onClick={onSignOut}>Sair</button>
      </div>
    </div>
  );
}

function formatAccessStatus(status) {
  if (status === 'approved') {
    return 'Liberado';
  }

  return 'Pendente';
}

function AdminAccessPage({ isAdmin }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [draftAllowedPages, setDraftAllowedPages] = useState({});

  function hydrateDraftPermissions(items) {
    const nextDraft = {};

    (Array.isArray(items) ? items : []).forEach((item) => {
      nextDraft[item.user_id] = normalizeAllowedPages(item.allowed_pages);
    });

    setDraftAllowedPages(nextDraft);
  }

  async function loadRecords() {
    setLoading(true);
    setError('');

    try {
      const result = await fetchManagedUserAccesses();
      setRecords(result);
      hydrateDraftPermissions(result);
    } catch (loadError) {
      setError(loadError?.message || 'Nao foi possivel carregar os acessos.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      setRecords([]);
      setError('Acesso restrito ao administrador.');
      return;
    }

    loadRecords();
  }, [isAdmin]);

  async function handleStatusChange(targetUserId, nextStatus) {
    setLoading(true);
    setError('');
    setInfoMessage('');

    try {
      await updateUserAccessStatus(targetUserId, nextStatus, draftAllowedPages[targetUserId] || []);
      await loadRecords();
      setInfoMessage(nextStatus === 'approved' ? 'Usuario liberado com sucesso.' : 'Usuario retornou para pendente.');
    } catch (updateError) {
      setError(updateError?.message || 'Nao foi possivel atualizar o acesso.');
      setLoading(false);
    }
  }

  function togglePagePermission(targetUserId, pageKey, enabled) {
    setDraftAllowedPages((current) => {
      const previous = Array.isArray(current[targetUserId]) ? current[targetUserId] : [];
      const nextSet = new Set(previous);

      if (enabled) {
        nextSet.add(pageKey);
      } else {
        nextSet.delete(pageKey);
      }

      return {
        ...current,
        [targetUserId]: [...nextSet]
      };
    });
  }

  async function handleSavePermissions(targetUserId) {
    setLoading(true);
    setError('');
    setInfoMessage('');

    try {
      const pages = draftAllowedPages[targetUserId] || [];
      await updateUserAccessPermissions(targetUserId, pages);
      await loadRecords();
      setInfoMessage('Paginas liberadas atualizadas com sucesso.');
    } catch (updateError) {
      setError(updateError?.message || 'Nao foi possivel salvar as paginas liberadas.');
      setLoading(false);
    }
  }

  async function handleDeleteAccess(targetUserId, email) {
    const confirmacao = window.confirm(`Deseja excluir o cadastro de acesso de ${email || targetUserId}?`);

    if (!confirmacao) {
      return;
    }

    setLoading(true);
    setError('');
    setInfoMessage('');

    try {
      const removed = await deleteUserAccess(targetUserId);

      if (removed) {
        await loadRecords();
        setInfoMessage('Cadastro de acesso excluido com sucesso.');
      } else {
        setInfoMessage('Nenhum cadastro foi removido.');
        setLoading(false);
      }
    } catch (deleteError) {
      setError(deleteError?.message || 'Nao foi possivel excluir o cadastro de acesso.');
      setLoading(false);
    }
  }

  const pendingRecords = records.filter((item) => item.status !== 'approved');
  const approvedRecords = records.filter((item) => item.status === 'approved');

  return (
    <main className="page-shell">
      <Header title="Liberacao de Acessos" />

      <div className="page-actions">
        <LinkButton to="/">Voltar ao painel</LinkButton>
        <LinkButton to="/admin-auditoria">Abrir auditoria</LinkButton>
        <button type="button" className="btn secundario" onClick={loadRecords} disabled={loading || !isAdmin}>
          Atualizar
        </button>
      </div>

      {loading && <div className="alert alert-info">Carregando usuarios cadastrados...</div>}
      {error && <div className="alert alert-danger">{error}</div>}
      {infoMessage && <div className="alert alert-success">{infoMessage}</div>}

      {!loading && !error && (
        <>
          <section className="summary-cards">
            <article className="card">
              <span>Pendentes</span>
              <strong>{pendingRecords.length}</strong>
            </article>
            <article className="card">
              <span>Liberados</span>
              <strong>{approvedRecords.length}</strong>
            </article>
          </section>

          <table>
            <thead>
              <tr>
                <th>E-mail</th>
                <th>Status</th>
                <th>Cadastro</th>
                <th>Liberado em</th>
                <th>Paginas liberadas</th>
                <th>Acoes</th>
              </tr>
            </thead>
            <tbody>
              {records.map((item) => {
                const isApproved = item.status === 'approved';
                const selectedPages = normalizeAllowedPages(draftAllowedPages[item.user_id] || []);

                return (
                  <tr key={item.user_id}>
                    <td data-label="E-mail">{item.email || item.user_id}</td>
                    <td data-label="Status">{formatAccessStatus(item.status)}</td>
                    <td data-label="Cadastro">{item.created_at ? formatDateTime(new Date(item.created_at)) : '-'}</td>
                    <td data-label="Liberado em">{item.approved_at ? formatDateTime(new Date(item.approved_at)) : '-'}</td>
                    <td data-label="Paginas liberadas">
                      <div className="access-pages-grid">
                        {PAGE_ACCESS_OPTIONS.map((page) => {
                          const checked = selectedPages.includes(page.key);

                          return (
                            <label key={`${item.user_id}-${page.key}`} className="checkbox-inline">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(event) => togglePagePermission(item.user_id, page.key, event.target.checked)}
                                disabled={loading || !isAdmin}
                              />
                              <span>{page.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </td>
                    <td data-label="Acoes">
                      <div className="table-actions">
                        <button
                          type="button"
                          className="btn secundario"
                          onClick={() => handleStatusChange(item.user_id, 'approved')}
                          disabled={loading || isApproved}
                        >
                          Liberar
                        </button>
                        <button
                          type="button"
                          className="btn excluir"
                          onClick={() => handleStatusChange(item.user_id, 'pending')}
                          disabled={loading || !isApproved}
                        >
                          Voltar para pendente
                        </button>
                        <button
                          type="button"
                          className="btn secundario"
                          onClick={() => handleSavePermissions(item.user_id)}
                          disabled={loading || !isAdmin}
                        >
                          Salvar paginas
                        </button>
                        <button
                          type="button"
                          className="btn perigo"
                          onClick={() => handleDeleteAccess(item.user_id, item.email)}
                          disabled={loading || !isAdmin}
                        >
                          Excluir cadastro
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {records.length === 0 && <div className="empty-state">Nenhum usuario solicitou acesso ainda.</div>}
        </>
      )}

      <PageFooter />
    </main>
  );
}

function AdminAuditoriaPage({ isAdmin }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  useEffect(() => {
    let active = true;

    async function loadLogs() {
      setLoading(true);
      setError('');

      try {
        const result = await fetchAuditLogs(300);

        if (!active) {
          return;
        }

        setLogs(result);
        await writeAuditLog('admin_visualizou_auditoria', {
          totalRegistrosVisiveis: Array.isArray(result) ? result.length : 0
        });
      } catch (loadError) {
        if (active) {
          setError(loadError?.message || 'Nao foi possivel carregar os logs de auditoria.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    if (isAdmin) {
      loadLogs();
    } else {
      setLoading(false);
      setLogs([]);
      setError('Acesso restrito ao administrador.');
    }

    return () => {
      active = false;
    };
  }, [isAdmin]);

  async function recarregarLogs() {
    setLoading(true);
    setError('');
    setInfoMessage('');

    try {
      const result = await fetchAuditLogs(300);
      setLogs(result);
    } catch (loadError) {
      setError(loadError?.message || 'Nao foi possivel atualizar os logs.');
    } finally {
      setLoading(false);
    }
  }

  async function limparAcessos() {
    const confirmacao = window.confirm('Deseja realmente limpar os registros de acesso (login/logout)?');

    if (!confirmacao) {
      return;
    }

    setLoading(true);
    setError('');
    setInfoMessage('');

    try {
      const removidos = await clearAccessAuditLogs();
      const result = await fetchAuditLogs(300);
      setLogs(result);
      setInfoMessage(`Registros de acesso removidos: ${removidos}.`);
    } catch (loadError) {
      setError(loadError?.message || 'Nao foi possivel limpar os acessos.');
    } finally {
      setLoading(false);
    }
  }

  async function limparTudo() {
    const confirmacao1 = window.confirm('Esta acao vai limpar todos os registros da Auditoria Administrativa. Deseja continuar?');

    if (!confirmacao1) {
      return;
    }

    const confirmacao2 = window.confirm('Confirmacao final: todos os logs da auditoria serao apagados.');

    if (!confirmacao2) {
      return;
    }

    setLoading(true);
    setError('');
    setInfoMessage('');

    try {
      const removidos = await clearAllAuditLogs();
      setLogs([]);
      setInfoMessage(`Limpeza da auditoria concluida. Registros removidos: ${removidos}.`);
    } catch (loadError) {
      setError(loadError?.message || 'Nao foi possivel limpar os registros da auditoria.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page-shell">
      <Header title="Auditoria Administrativa" />

      <div className="page-actions">
        <LinkButton to="/">Voltar ao painel</LinkButton>
        <button type="button" className="btn secundario" onClick={recarregarLogs} disabled={loading || !isAdmin}>
          Atualizar
        </button>
        <button type="button" className="btn perigo" onClick={limparAcessos} disabled={loading || !isAdmin}>
          Limpar acessos
        </button>
        <button type="button" className="btn perigo" onClick={limparTudo} disabled={loading || !isAdmin}>
          Limpar auditoria
        </button>
      </div>

      {loading && <div className="alert alert-info">Carregando logs de auditoria...</div>}
      {error && <div className="alert alert-danger">{error}</div>}
      {infoMessage && <div className="alert alert-success">{infoMessage}</div>}

      {!loading && !error && (
        <>
          <section className="summary-cards">
            <article className="card">
              <span>Total de eventos</span>
              <strong>{logs.length}</strong>
            </article>
          </section>

          <table>
            <thead>
              <tr>
                <th>Data/Hora</th>
                <th>Usuario</th>
                <th>Acao</th>
                <th>Detalhes</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((item) => (
                <tr key={item.id}>
                  <td data-label="Data/Hora">{item.created_at ? formatDateTime(new Date(item.created_at)) : '-'}</td>
                  <td data-label="Usuario">{item.actor_email || item.actor_id || '-'}</td>
                  <td data-label="Acao">{item.action || '-'}</td>
                  <td data-label="Detalhes" className="audit-details-cell">
                    <pre>{JSON.stringify(item.details || {}, null, 2)}</pre>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {logs.length === 0 && <div className="empty-state">Nenhum evento de auditoria registrado.</div>}
        </>
      )}

      <PageFooter />
    </main>
  );
}

function AuthUnavailablePage({ missingEnvVars }) {
  return (
    <main className="page-shell auth-shell">
      <Header title="Configuracao de seguranca pendente" />
      <div className="auth-card">
        <p>
          Para proteger o sistema com login e senha, configure as variaveis do Supabase no ambiente.
        </p>
        <ul>
          {missingEnvVars.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>
          Assim que elas estiverem definidas, recarregue a pagina para habilitar a autenticacao.
        </p>
      </div>
    </main>
  );
}

function AuthPage() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    const safeEmail = email.trim().toLowerCase();

    if (!safeEmail || !password) {
      setError('Preencha e-mail e senha.');
      return;
    }

    if (isSignUp && password.length < 8) {
      setError('Use uma senha com no minimo 8 caracteres.');
      return;
    }

    setLoading(true);

    try {
      if (isSignUp) {
        const result = await signUpWithPassword(safeEmail, password);

        if (result?.session) {
          setMessage('Conta criada e login realizado com sucesso.');
        } else {
          setMessage('Conta criada. Verifique seu e-mail para confirmar o acesso.');
        }
      } else {
        await signInWithPassword(safeEmail, password);
      }
    } catch (authError) {
      const message = String(authError?.message || '').toLowerCase();

      if (message.includes('failed to fetch') || message.includes('networkerror')) {
        setError('Nao foi possivel conectar ao Supabase. Verifique a VITE_SUPABASE_URL e a disponibilidade do projeto.');
      } else {
        setError(authError?.message || 'Nao foi possivel autenticar.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page-shell auth-shell">
      <Header title="Acesso Seguro" />

      <section className="auth-card">
        <h2>{isSignUp ? 'Criar conta' : 'Entrar no sistema'}</h2>
        <p className="auth-subtitle">
          Acesso restrito por e-mail e senha para proteger os dados de manutencao.
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="form-field auth-field">
            <label htmlFor="auth-email">E-mail</label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="seuemail@empresa.com"
              required
            />
          </div>

          <div className="form-field auth-field">
            <label htmlFor="auth-password">Senha</label>
            <input
              id="auth-password"
              type="password"
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Minimo 8 caracteres"
              required
            />
          </div>

          {error && <div className="alert alert-danger">{error}</div>}
          {message && <div className="alert alert-success">{message}</div>}

          <div className="form-actions auth-actions">
            <button type="submit" disabled={loading}>
              {loading ? 'Aguarde...' : isSignUp ? 'Criar conta' : 'Entrar'}
            </button>
            <button
              type="button"
              className="btn secundario"
              onClick={() => {
                setIsSignUp((value) => !value);
                setError('');
                setMessage('');
              }}
              disabled={loading}
            >
              {isSignUp ? 'Ja tenho conta' : 'Criar nova conta'}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}

function AccessPendingPage({ email, status, onRefreshStatus, onSignOut }) {
  const isApproved = status === 'approved';

  if (isApproved) {
    return null;
  }

  return (
    <main className="page-shell auth-shell">
      <Header title="Aguardando liberacao" />

      <section className="auth-card">
        <h2>Acesso pendente de aprovacao</h2>
        <p className="auth-subtitle">
          A conta {email || 'informada'} foi criada com sucesso, mas o administrador ainda precisa liberar o acesso as paginas do sistema.
        </p>
        <div className="alert alert-info">
          Assim que o administrador aprovar, basta entrar novamente para acessar o painel.
        </div>

        <div className="form-actions auth-actions">
          <button type="button" onClick={onRefreshStatus}>Verificar liberacao</button>
          <button type="button" className="btn secundario" onClick={onSignOut}>Sair</button>
        </div>
      </section>
    </main>
  );
}

function AccessDeniedPage({ pageKey, allowedPageKeys }) {
  const allowedList = PAGE_ACCESS_OPTIONS.filter((item) => allowedPageKeys.includes(item.key));

  return (
    <main className="page-shell auth-shell">
      <Header title="Acesso restrito" />

      <section className="auth-card">
        <h2>Pagina sem liberacao</h2>
        <p className="auth-subtitle">
          Seu perfil nao possui permissao para acessar: <strong>{getPageLabelByKey(pageKey)}</strong>.
        </p>
        {allowedList.length > 0 ? (
          <>
            <div className="alert alert-info">Paginas disponiveis para seu perfil:</div>
            <div className="page-actions">
              {allowedList.map((item) => (
                <LinkButton key={item.key} to={item.path}>{item.label}</LinkButton>
              ))}
            </div>
          </>
        ) : (
          <div className="alert alert-info">
            Nenhuma pagina operacional foi liberada ainda. Solicite ajuste ao administrador.
          </div>
        )}
      </section>
    </main>
  );
}

function LinkButton({ to, children }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) => `btn-link${isActive ? ' active-link' : ''}`}
      end={to === '/'}
    >
      {children}
    </NavLink>
  );
}

function Header({ title }) {
  return (
    <div className="page-header">
      <h1>{title}</h1>
      <img className="page-header-logo" src="/img/logo-header (1).png" alt="Logo" />
    </div>
  );
}

function PageFooter() {
  return <footer className="page-footer">Criado por: Jackson A. Silva</footer>;
}

function useCurrentTime() {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return nowMs;
}

function DashboardPage({ pagePermissions }) {
  const [equipamentos, setEquipamentos] = useState([]);
  const [historicoParadas, setHistoricoParadas] = useState([]);
  const [editandoIndex, setEditandoIndex] = useState(null);
  const agoraMs = useCurrentTime();
  const [formData, setFormData] = useState({
    nome: '',
    tagEquipamento: '',
    status: '',
    turno: '',
    turma: '',
    causa: '',
    supervisor: '',
    horaInicio: '',
    dataInicio: '',
    horaFim: '',
    dataFim: ''
  });

  const supervisores = useMemo(() => {
    return [...new Set(
      [...equipamentos, ...historicoParadas]
        .map((item) => String(item.supervisor || '').trim())
        .filter(Boolean)
    )].sort((first, second) => first.localeCompare(second, 'pt-BR'));
  }, [equipamentos, historicoParadas]);

  const paineisCadastrados = useMemo(() => {
    return [...new Set(
      [...equipamentos, ...historicoParadas]
        .map((item) => String(item.nome || '').trim())
        .filter(Boolean)
    )].sort((first, second) => first.localeCompare(second, 'pt-BR'));
  }, [equipamentos, historicoParadas]);

  const paradasEmAndamento = useMemo(() => {
    return historicoParadas
      .map((parada, index) => ({
        ...parada,
        index,
        duracaoMs: getOngoingDurationMilliseconds(parada, agoraMs)
      }))
      .filter((parada) =>
        normalizeText(parada.status) === 'parado' &&
        !String(parada.horaFim || '').trim() &&
        !Number.isFinite(Date.parse(parada.fimTimestamp))
      )
      .sort((first, second) => (second.duracaoMs ?? 0) - (first.duracaoMs ?? 0));
  }, [agoraMs, historicoParadas]);

  useEffect(() => {
    let active = true;

    async function loadState() {
      const estado = await getState();
      if (!active) {
        return;
      }

      setEquipamentos(Array.isArray(estado.equipamentos) ? estado.equipamentos : []);
      setHistoricoParadas(Array.isArray(estado.historicoParadas) ? estado.historicoParadas : []);
    }

    loadState();

    return () => {
      active = false;
    };
  }, []);

  async function persist(nextEquipamentos, nextHistorico) {
    await saveState({
      equipamentos: nextEquipamentos,
      historicoParadas: nextHistorico
    });
  }

  function registrarHistoricoParada(equipamento, acao, baseHistorico) {
    if (equipamento.status !== 'parado') {
      return baseHistorico;
    }

    return [
      {
        idHistorico: Date.now(),
        equipamentoId: equipamento.id,
        nome: equipamento.nome,
        tagEquipamento: equipamento.tagEquipamento,
        status: equipamento.status,
        turno: equipamento.turno,
        turma: equipamento.turma,
        causa: equipamento.causa,
        supervisor: equipamento.supervisor,
        horaInicio: equipamento.horaInicio,
        horaFim: equipamento.horaFim,
        inicioTimestamp: equipamento.inicioTimestamp,
        fimTimestamp: equipamento.fimTimestamp,
        dataHoraCadastro: equipamento.dataHoraCadastro,
        acao,
        dataHoraRegistro: formatDateTime(new Date())
      },
      ...baseHistorico
    ];
  }

  function resetForm() {
    setFormData({
      nome: '',
      tagEquipamento: '',
      status: '',
      turno: '',
      turma: '',
      causa: '',
      supervisor: '',
      horaInicio: '',
      dataInicio: '',
      horaFim: '',
      dataFim: ''
    });
    setEditandoIndex(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (editandoIndex !== null && !pagePermissions['status-mina-editar']) {
      return;
    }

    if (!formData.nome || !formData.status || !formData.turno || !formData.turma) {
      return;
    }

    const nextId = equipamentos.length > 0 ? Math.max(...equipamentos.map((item) => item.id || 0)) + 1 : 1;
    const dataHoraCadastro = formatDateOnly(new Date());
    const equipamentoAtual = editandoIndex !== null ? equipamentos[editandoIndex] : null;

    const agora = new Date();
    const inicioAlterado = Boolean(
      equipamentoAtual && formData.horaInicio !== (equipamentoAtual.horaInicio || '')
    );
    const inicioPorData = buildTimestampFromDateAndTime(formData.dataInicio, formData.horaInicio);
    const inicioTimestamp = inicioPorData
      || (equipamentoAtual && !inicioAlterado && equipamentoAtual.inicioTimestamp
        ? equipamentoAtual.inicioTimestamp
        : buildTimestampFromTime(formData.horaInicio, agora, false) || agora.toISOString());
    const fimPorData = buildTimestampFromDateAndTime(formData.dataFim, formData.horaFim);
    const fimTimestamp = !formData.horaFim
      ? undefined
      : fimPorData
        ? fimPorData
        : equipamentoAtual?.fimTimestamp && formData.horaFim === (equipamentoAtual.horaFim || '')
          ? equipamentoAtual.fimTimestamp
          : buildTimestampFromTime(formData.horaFim, agora, true);

    if (fimTimestamp && Date.parse(fimTimestamp) < Date.parse(inicioTimestamp)) {
      window.alert('A data/hora de fim nao pode ser anterior ao inicio.');
      return;
    }

    const equipamentoObj = {
      id: equipamentoAtual?.id ?? nextId,
      inicioTimestamp,
      fimTimestamp,
      nome: formData.nome.trim(),
      tagEquipamento: formData.tagEquipamento.trim(),
      status: formData.status,
      turno: formData.turno,
      turma: formData.turma,
      causa: formData.causa.trim(),
      supervisor: formData.supervisor.trim(),
      horaInicio: formData.horaInicio,
      horaFim: formData.horaFim,
      dataHoraCadastro: equipamentoAtual?.dataHoraCadastro || dataHoraCadastro
    };

    let nextEquipamentos = [...equipamentos];
    let nextHistorico = [...historicoParadas];

    if (editandoIndex !== null) {
      nextEquipamentos[editandoIndex] = equipamentoObj;
      nextHistorico = registrarHistoricoParada(equipamentoObj, 'Edicao', nextHistorico);
    } else {
      nextEquipamentos = [...nextEquipamentos, equipamentoObj];
      nextHistorico = registrarHistoricoParada(equipamentoObj, 'Cadastro', nextHistorico);
    }

    setEquipamentos(nextEquipamentos);
    setHistoricoParadas(nextHistorico);
    await persist(nextEquipamentos, nextHistorico);
    resetForm();
  }

  function editarEquipamento(index) {
    if (!pagePermissions['status-mina-editar']) {
      return;
    }

    const equip = equipamentos[index];
    if (!equip) {
      return;
    }

    setEditandoIndex(index);
    setFormData({
      nome: equip.nome || '',
      tagEquipamento: equip.tagEquipamento || '',
      status: equip.status || '',
      turno: equip.turno || '',
      turma: equip.turma || '',
      causa: equip.causa || '',
      supervisor: equip.supervisor || '',
      horaInicio: equip.horaInicio || '',
      dataInicio: toDateInputValue(equip.inicioTimestamp),
      horaFim: equip.horaFim || '',
      dataFim: toDateInputValue(equip.fimTimestamp)
    });
  }

  async function excluirEquipamento(index) {
    if (!pagePermissions['status-mina-excluir']) {
      return;
    }

    const nextEquipamentos = equipamentos.filter((_, currentIndex) => currentIndex !== index);
    setEquipamentos(nextEquipamentos);
    await persist(nextEquipamentos, historicoParadas);
  }

  async function limparStatusParado() {
    if (!pagePermissions['status-mina-excluir']) {
      return;
    }

    if (confirm('Tem certeza que deseja remover todos os itens com status "Parado"?')) {
      const nextEquipamentos = equipamentos.filter((equip) => equip.status !== 'parado');
      setEquipamentos(nextEquipamentos);
      await persist(nextEquipamentos, historicoParadas);
    }
  }

  return (
    <main className="page-shell">
      <Header title="Status - Mina Manutencao" />

      <div className="top-actions">
        {pagePermissions.historico && <LinkButton to="/historico">Gestao de Parada da Manutencao</LinkButton>}
        {pagePermissions.lubrificadores && <LinkButton to="/lubrificadores">Controle de Lubrificadores</LinkButton>}
        {pagePermissions['gestao-lubrificacao'] && <LinkButton to="/gestao-lubrificacao">Gestao de Lubrificacao</LinkButton>}
        {pagePermissions['gestao-lubrificacao-graficos'] && <LinkButton to="/gestao-lubrificacao-graficos">Graficos Mensais de Lubrificacao</LinkButton>}
        {pagePermissions['indicadores-manutencao'] && <LinkButton to="/indicadores-manutencao">Indicadores MTTR / MTBF</LinkButton>}
        {pagePermissions['relatorio-turnos'] && <LinkButton to="/relatorio-turnos">Relatorio por Turno</LinkButton>}
        {pagePermissions['historico-opcoes'] && <LinkButton to="/historico-opcoes">Historico por Opcao</LinkButton>}
        {pagePermissions['historico-datas'] && <LinkButton to="/filtro-datas">Paradas por Equipamento</LinkButton>}
        {pagePermissions['dashboard-turnos'] && <LinkButton to="/dashboard-turnos">Dashboard por Turno</LinkButton>}
        {pagePermissions['graficos-supervisao'] && <LinkButton to="/graficos-supervisao">Graficos por Supervisao</LinkButton>}
        {pagePermissions['comparativo-supervisao-mensal'] && <LinkButton to="/comparativo-supervisao-mensal">Comparativo Mensal por Supervisao e Equipamento</LinkButton>}
        {pagePermissions['agente-ia'] && <LinkButton to="/agente-ia">Agente IA</LinkButton>}
        {pagePermissions['status-mina-excluir'] && equipamentos.some((e) => e.status === 'parado') && (
          <button type="button" className="btn excluir" onClick={limparStatusParado}>Limpar Status Parado</button>
        )}
      </div>

      <section className="ongoing-downtime-panel" aria-live="polite" aria-labelledby="ongoing-downtime-title">
        <div className="ongoing-downtime-heading">
          <div>
            <h2 id="ongoing-downtime-title">Equipamentos parados em andamento</h2>
            <p>Acompanhe o tempo das paradas ainda sem horário de encerramento.</p>
          </div>
          <span className={`ongoing-downtime-count${paradasEmAndamento.length > 0 ? ' has-downtime' : ''}`}>
            {paradasEmAndamento.length} {paradasEmAndamento.length === 1 ? 'equipamento' : 'equipamentos'}
          </span>
        </div>
        {paradasEmAndamento.length > 0 ? (
          <div className="ongoing-downtime-list">
            {paradasEmAndamento.map((equipamento) => {
              const alerta = equipamento.duracaoMs !== null && equipamento.duracaoMs >= 3 * 60 * 60 * 1000;
              return (
                <article className={`ongoing-downtime-item${alerta ? ' is-alert' : ''}`} key={equipamento.id ?? equipamento.index}>
                  <div className="ongoing-downtime-asset">
                    <strong>{equipamento.tagEquipamento || equipamento.nome || 'Equipamento sem identificação'}</strong>
                    {equipamento.tagEquipamento && equipamento.nome && <span>{equipamento.nome}</span>}
                  </div>
                  <div>
                    <span className="ongoing-downtime-label">Causa</span>
                    <strong>{equipamento.causa || 'Não informada'}</strong>
                  </div>
                  <div>
                    <span className="ongoing-downtime-label">Início</span>
                    <strong>{equipamento.horaInicio || 'Não informado'}</strong>
                  </div>
                  <div>
                    <span className="ongoing-downtime-label">Supervisão</span>
                    <strong>{equipamento.supervisor || 'Não informada'}</strong>
                  </div>
                  <div className="ongoing-downtime-duration">
                    <span className="ongoing-downtime-label">Tempo parado</span>
                    <strong>{equipamento.duracaoMs === null ? 'Não calculado' : formatElapsed(equipamento.duracaoMs)}</strong>
                  </div>
                  {alerta && <span className="ongoing-downtime-alert">Alerta: parada acima de 3 horas</span>}
                </article>
              );
            })}
          </div>
        ) : (
          <p className="ongoing-downtime-empty">Nenhum equipamento parado em andamento no momento.</p>
        )}
      </section>

      <form onSubmit={handleSubmit}>
        <div className="form-field form-field-wide">
          <label htmlFor="nomeEquip">Painel de Operacao:</label>
          <input
            id="nomeEquip"
            list="paineis-cadastrados"
            value={formData.nome}
            onChange={(event) => setFormData({ ...formData, nome: event.target.value })}
            required
            placeholder="Selecione ou digite um painel"
          />
          <datalist id="paineis-cadastrados">
            {paineisCadastrados.map((painel) => (
              <option key={painel} value={painel} />
            ))}
          </datalist>
        </div>

        <div className="form-field">
          <label htmlFor="tagEquipamento">Tag do Equipamento:</label>
          <input
            id="tagEquipamento"
            value={formData.tagEquipamento}
            onChange={(event) => setFormData({ ...formData, tagEquipamento: event.target.value })}
            placeholder="Ex.: 14SC23"
          />
        </div>

        <div className="form-field">
          <label htmlFor="statusEquip">Status:</label>
          <select
            id="statusEquip"
            value={formData.status}
            onChange={(event) => setFormData({ ...formData, status: event.target.value })}
            required
          >
            <option value="" disabled>Selecione o status</option>
            <option value="parado">Parado</option>
            <option value="liberado">Liberado</option>
            <option value="standby">Standby</option>
          </select>
        </div>

        <div className="form-field">
          <label htmlFor="turnoEquip">Turno:</label>
          <select
            id="turnoEquip"
            value={formData.turno}
            onChange={(event) => setFormData({ ...formData, turno: event.target.value })}
            required
          >
            <option value="" disabled>Selecione o turno</option>
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="C">C</option>
            <option value="D">D</option>
          </select>
        </div>

        <div className="form-field">
          <label htmlFor="turmaEquip">Turma:</label>
          <select
            id="turmaEquip"
            value={formData.turma}
            onChange={(event) => setFormData({ ...formData, turma: event.target.value })}
            required
          >
            <option value="" disabled>Selecione a turma</option>
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="C">C</option>
            <option value="D">D</option>
            <option value="E">E</option>
          </select>
        </div>

        <div className="form-field form-field-wide">
          <label htmlFor="causaParada">CAUSA DA PARADA:</label>
          <input
            id="causaParada"
            value={formData.causa}
            onChange={(event) => setFormData({ ...formData, causa: event.target.value })}
            placeholder="Descrição da Causa da Parada do Equip.(se aplicavel)"
          />
        </div>

        <div className="form-field">
          <label htmlFor="supervisorEquip">Supervisao:</label>
          <input
            id="supervisorEquip"
            list="supervisores-cadastrados"
            value={formData.supervisor}
            onChange={(event) => setFormData({ ...formData, supervisor: event.target.value })}
            placeholder="Selecione ou digite uma supervisao"
          />
          <datalist id="supervisores-cadastrados">
            {supervisores.map((supervisor) => (
              <option key={supervisor} value={supervisor} />
            ))}
          </datalist>
        </div>

        <div className="form-field">
          <label htmlFor="horaInicio">Horario Inicio:</label>
          <input
            id="horaInicio"
            type="time"
            value={formData.horaInicio}
            onChange={(event) => setFormData({ ...formData, horaInicio: event.target.value })}
          />
        </div>

        <div className="form-field">
          <label htmlFor="dataInicio">Data Inicio:</label>
          <input
            id="dataInicio"
            type="date"
            value={formData.dataInicio}
            onChange={(event) => setFormData({ ...formData, dataInicio: event.target.value })}
          />
        </div>

        <div className="form-field">
          <label htmlFor="horaFim">Horario Fim:</label>
          <input
            id="horaFim"
            type="time"
            value={formData.horaFim}
            onChange={(event) => setFormData({ ...formData, horaFim: event.target.value })}
          />
        </div>

        <div className="form-field">
          <label htmlFor="dataFim">Data Fim:</label>
          <input
            id="dataFim"
            type="date"
            value={formData.dataFim}
            onChange={(event) => setFormData({ ...formData, dataFim: event.target.value })}
          />
        </div>

        <div className="form-actions">
          <button type="submit">{editandoIndex !== null ? 'Salvar edicao' : 'Cadastrar'}</button>
          <button type="button" className="btn excluir" onClick={resetForm}>Limpar</button>
        </div>
      </form>

      <h2>Status Mina</h2>
      <table>
        <thead>
          <tr>
            <th>Painel de Lavra</th>
            <th>Tag do Equipamento</th>
            <th>Status</th>
            <th>Turno</th>
            <th>Turma</th>
            <th>Causa da Parada</th>
            <th>Supervisao</th>
            <th>Horario Inicio</th>
            <th>Horario Fim</th>
            <th>Data do Cadastro</th>
            {(pagePermissions['status-mina-editar'] || pagePermissions['status-mina-excluir']) && <th>Acoes</th>}
          </tr>
        </thead>
        <tbody>
          {equipamentos.map((equip, idx) => (
            <tr key={equip.id ?? idx}>
              <td data-label="Painel de Lavra">{equip.nome}</td>
              <td data-label="Tag do Equipamento">{equip.tagEquipamento || '-'}</td>
              <td data-label="Status" className={`status-${equip.status}`}>{equip.status}</td>
              <td data-label="Turno">{equip.turno || '-'}</td>
              <td data-label="Turma">{equip.turma || '-'}</td>
              <td data-label="Causa da Parada">{equip.causa || '-'}</td>
              <td data-label="Supervisao">{equip.supervisor || '-'}</td>
              <td data-label="Horario Inicio">{equip.horaInicio || '-'}</td>
              <td data-label="Horario Fim">{equip.horaFim || '-'}</td>
              <td data-label="Data do Cadastro">{String(equip.dataHoraCadastro || '-').split(',')[0]              .trim()}</td>
              {(pagePermissions['status-mina-editar'] || pagePermissions['status-mina-excluir']) && (
                <td data-label="Acoes">
                  <div className="acoes-inline">
                    {pagePermissions['status-mina-editar'] && (
                      <button className="btn editar" type="button" onClick={() => editarEquipamento(idx)}>Editar</button>
                    )}
                    {pagePermissions['status-mina-excluir'] && (
                      <button className="btn excluir" type="button" onClick={() => excluirEquipamento(idx)}>Excluir</button>
                    )}
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      <PageFooter />
    </main>
  );
}

function parseBrazilianDate(value) {
  const match = String(value || '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) {
    return null;
  }

  const [, dayText, monthText, yearText] = match;
  const day = Number(dayText);
  const month = Number(monthText);
  const year = Number(yearText);
  const date = new Date(year, month - 1, day);

  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }

  return date;
}

function getRecordDateDisplay(value) {
  const text = String(value || '').trim();
  const brazilianDate = text.match(/^(\d{2}\/\d{2}\/\d{4})/);
  if (brazilianDate) {
    return brazilianDate[1];
  }

  const isoDate = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoDate) {
    return `${isoDate[3]}/${isoDate[2]}/${isoDate[1]}`;
  }

  return text.split(',')[0].trim();
}

function isHistoricoLiberado(item) {
  return Boolean(String(item.horaInicio || '').trim() && String(item.horaFim || '').trim());
}

function HistoricoPage({ pagePermissions }) {
  const [historicoParadas, setHistoricoParadas] = useState([]);
  const agoraMs = useCurrentTime();
  const [editId, setEditId] = useState(null);
  const editFormRef = useRef(null);
  const [editData, setEditData] = useState({
    nome: '',
    tagEquipamento: '',
    status: 'parado',
    turno: 'A',
    turma: 'A',
    causa: '',
    supervisor: '',
    horaInicio: '',
    horaFim: '',
    dataHoraRegistro: '',
    acao: 'corretiva'
  });

  const totalHorasParadas = useMemo(() => {
    const accumulated = historicoParadas.reduce((total, item) => total + getDurationInMinutes(item, agoraMs), 0);
    return formatMinutes(accumulated);
  }, [agoraMs, historicoParadas]);

  const historicoOrdenado = useMemo(() => {
    const emAndamento = [];
    const finalizadas = [];

    historicoParadas.forEach((item) => {
      (String(item.horaFim || '').trim() ? finalizadas : emAndamento).push(item);
    });

    return [...emAndamento, ...finalizadas];
  }, [historicoParadas]);

  const resumoSupervisoes = useMemo(() => {
    const agrupado = new Map();

    historicoParadas.forEach((item) => {
      const nome = String(item.supervisor || '').trim() || 'Nao informado';
      const atual = agrupado.get(nome) || { nome, quantidade: 0, minutos: 0 };
      atual.quantidade += 1;
      atual.minutos += getDurationInMinutes(item, agoraMs);
      agrupado.set(nome, atual);
    });

    return [...agrupado.values()].sort((first, second) => second.minutos - first.minutos);
  }, [agoraMs, historicoParadas]);

  const maiorDuracaoSupervisao = resumoSupervisoes[0]?.minutos || 0;

  useEffect(() => {
    if (editId !== null) {
      editFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [editId]);

  useEffect(() => {
    let active = true;

    async function loadHistorico() {
      const state = await getState();
      if (!active) {
        return;
      }

      setHistoricoParadas(Array.isArray(state.historicoParadas) ? state.historicoParadas : []);
    }

    loadHistorico();

    return () => {
      active = false;
    };
  }, []);

  function limparFormularioEdicao() {
    setEditId(null);
    setEditData({
      nome: '',
      tagEquipamento: '',
      status: 'parado',
      turno: 'A',
      turma: 'A',
      causa: '',
      supervisor: '',
      horaInicio: '',
      dataInicio: '',
      horaFim: '',
      dataFim: '',
      dataHoraRegistro: '',
      acao: 'corretiva'
    });
  }

  function abrirEdicao(item) {
    if (!pagePermissions['historico-editar']) {
      return;
    }

    setEditId(item.idHistorico);
    setEditData({
      nome: item.nome || '',
      tagEquipamento: item.tagEquipamento || '',
      status: item.status || 'parado',
      turno: item.turno || 'A',
      turma: item.turma || 'A',
      causa: item.causa || '',
      supervisor: item.supervisor || '',
      horaInicio: item.horaInicio || '',
      dataInicio: toDateInputValue(item.inicioTimestamp),
      horaFim: item.horaFim || '',
      dataFim: toDateInputValue(item.fimTimestamp),
      dataHoraRegistro: getRecordDateDisplay(item.dataHoraRegistro),
      acao: ['corretiva', 'preventiva', 'preditiva', 'programada'].includes(item.acao) ? item.acao : 'corretiva'
    });
  }

  async function limparHistorico() {
    setHistoricoParadas([]);
    await saveHistoricoParadas([]);
    limparFormularioEdicao();
  }

  async function excluirItem(id) {
    if (!pagePermissions['historico-excluir']) {
      return;
    }

    const next = historicoParadas.filter((item) => item.idHistorico !== id);
    setHistoricoParadas(next);
    await saveHistoricoParadas(next);
  }

  async function salvarEdicao(event) {
    event.preventDefault();

    if (editId === null) {
      return;
    }

    const dataHoraRegistroInformada = editData.dataHoraRegistro.trim();
    const dataHoraRegistroConvertida = dataHoraRegistroInformada
      ? parseBrazilianDate(dataHoraRegistroInformada)
      : null;

    if (dataHoraRegistroInformada && !dataHoraRegistroConvertida) {
      window.alert('Informe a data no formato dd/mm/aaaa.');
      return;
    }

    let erroPeriodo = false;
    const next = historicoParadas.map((item) => {
      if (item.idHistorico !== editId) {
        return item;
      }

      const agora = new Date();
      const inicioAlterado = editData.horaInicio !== (item.horaInicio || '');
      const fimAlterado = editData.horaFim !== (item.horaFim || '')
        || editData.dataFim !== toDateInputValue(item.fimTimestamp);
      const dataAlterada = Boolean(dataHoraRegistroConvertida)
        && formatDateOnly(dataHoraRegistroConvertida) !== getRecordDateDisplay(item.dataHoraRegistro);

      // Com data informada, os horarios sao ancorados nela (fim menor que inicio => dia seguinte).
      const buildFromDate = (timeValue, isEnd) => {
        const minutes = parseTimeToMinutes(timeValue);
        if (minutes === null) {
          return undefined;
        }
        const date = new Date(dataHoraRegistroConvertida);
        date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
        if (isEnd) {
          const startMinutes = parseTimeToMinutes(editData.horaInicio);
          if (startMinutes !== null && minutes < startMinutes) {
            date.setDate(date.getDate() + 1);
          }
        }
        return date.toISOString();
      };

      const recalcular = dataAlterada || inicioAlterado || fimAlterado;
      const inicioPorData = buildTimestampFromDateAndTime(editData.dataInicio, editData.horaInicio);
      const fimPorData = buildTimestampFromDateAndTime(editData.dataFim, editData.horaFim);
      const inicioTimestamp = inicioPorData
        || (recalcular && dataHoraRegistroConvertida
          ? buildFromDate(editData.horaInicio, false)
          : inicioAlterado
            ? buildTimestampFromTime(editData.horaInicio, agora, false)
            : item.inicioTimestamp);
      const fimTimestamp = !editData.horaFim
        ? undefined
        : fimPorData
          ? fimPorData
          : recalcular && dataHoraRegistroConvertida
            ? buildFromDate(editData.horaFim, true)
            : fimAlterado || !item.fimTimestamp
              ? buildTimestampFromTime(editData.horaFim, agora, true)
              : item.fimTimestamp;

      if (fimTimestamp && inicioTimestamp && Date.parse(fimTimestamp) < Date.parse(inicioTimestamp)) {
        erroPeriodo = true;
        return item;
      }

      const { dataInicio: _dataInicio, dataFim: _dataFim, ...camposEdicao } = editData;
      const atualizado = {
        ...item,
        ...camposEdicao,
        inicioTimestamp,
        fimTimestamp,
        nome: editData.nome.trim(),
        causa: editData.causa.trim(),
        supervisor: editData.supervisor.trim(),
        dataHoraRegistro: dataHoraRegistroConvertida
          ? formatDateOnly(dataHoraRegistroConvertida)
          : item.dataHoraRegistro
      };

      return {
        ...atualizado,
        duracaoMinutos: atualizado.horaFim ? getDurationInMinutes(atualizado, Date.now()) : undefined
      };
    });

    if (erroPeriodo) {
      window.alert('A data/hora de fim nao pode ser anterior ao inicio.');
      return;
    }

    setHistoricoParadas(next);
    await saveHistoricoParadas(next);
    limparFormularioEdicao();
  }

  return (
    <main className="page-shell">
      <Header title="Gestao de Parada da Manutencao" />

      <div className="page-actions">
        <LinkButton to="/">Voltar ao painel</LinkButton>
        {pagePermissions['indicadores-manutencao'] && <LinkButton to="/indicadores-manutencao">Indicadores MTTR / MTBF</LinkButton>}
      </div>

      {editId !== null && pagePermissions['historico-editar'] && (
        <form ref={editFormRef} onSubmit={salvarEdicao}>
          <div className="form-field">
            <label>Painel</label>
            <input
              autoFocus
              value={editData.nome}
              onChange={(event) => setEditData({ ...editData, nome: event.target.value })}
              required
            />
          </div>
          <div className="form-field">
            <label>Status</label>
            <select value={editData.status} onChange={(event) => setEditData({ ...editData, status: event.target.value })} required>
              <option value="parado">Parado</option>
              <option value="liberado">Liberado</option>
              <option value="standby">Standby</option>
            </select>
          </div>
          <div className="form-field">
            <label>Tag do Equipamento</label>
            <input
              value={editData.tagEquipamento}
              onChange={(event) => setEditData({ ...editData, tagEquipamento: event.target.value })}
            />
          </div>
          <div className="form-field">
            <label>Turno</label>
            <select value={editData.turno} onChange={(event) => setEditData({ ...editData, turno: event.target.value })} required>
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="C">C</option>
              <option value="D">D</option>
            </select>
          </div>
          <div className="form-field">
            <label>Turma</label>
            <select value={editData.turma} onChange={(event) => setEditData({ ...editData, turma: event.target.value })} required>
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="C">C</option>
              <option value="D">D</option>
              <option value="E">E</option>
            </select>
          </div>
          <div className="form-field form-field-wide">
            <label>Descrição da Parada</label>
            <input
              value={editData.causa}
              onChange={(event) => setEditData({ ...editData, causa: event.target.value })}
            />
          </div>
          <div className="form-field">
            <label>Supervisao</label>
            <input
              value={editData.supervisor}
              onChange={(event) => setEditData({ ...editData, supervisor: event.target.value })}
            />
          </div>
          <div className="form-field">
            <label>Inicio</label>
            <input
              type="time"
              value={editData.horaInicio}
              onChange={(event) => setEditData({ ...editData, horaInicio: event.target.value })}
            />
          </div>
          <div className="form-field">
            <label>Data Inicio (real)</label>
            <input
              type="date"
              value={editData.dataInicio}
              onChange={(event) => setEditData({ ...editData, dataInicio: event.target.value })}
            />
          </div>
          <div className="form-field">
            <label>Fim</label>
            <input
              type="time"
              value={editData.horaFim}
              onChange={(event) => setEditData({ ...editData, horaFim: event.target.value })}
            />
          </div>
          <div className="form-field">
            <label>Data Fim (real)</label>
            <input
              type="date"
              value={editData.dataFim}
              onChange={(event) => setEditData({ ...editData, dataFim: event.target.value })}
            />
          </div>
          <div className="form-field">
            <label>Data da Parada</label>
            <input
              type="text"
              value={editData.dataHoraRegistro}
              onChange={(event) => setEditData({ ...editData, dataHoraRegistro: event.target.value })}
              placeholder="dd/mm/aaaa"
              maxLength={10}
            />
          </div>
          <div className="form-field">
            <label>Duração</label>
            <input
              className="duration-field"
              type="text"
              value={formatMinutes(getDurationInMinutes(editData, agoraMs))}
              readOnly
            />
          </div>
          <div className="form-actions">
            <button type="submit">Salvar edicao</button>
            <button type="button" className="btn secundario" onClick={limparFormularioEdicao}>Cancelar</button>
          </div>
        </form>
      )}

      <section className="summary-cards">
        <article className="card">
          <span>Tempo total de parada</span>
          <strong>{totalHorasParadas}</strong>
        </article>
        <article className="card supervisor-summary-card" aria-labelledby="historico-chart-title">
          <div className="supervisor-chart-heading">
            <div>
              <h2 id="historico-chart-title">Paradas por supervisao</h2>
              <p>Duracao acumulada e quantidade de registros</p>
            </div>
            <span className="supervisor-chart-total">Total {totalHorasParadas}</span>
          </div>

          {resumoSupervisoes.length > 0 ? (
            <div className="supervisor-chart-list">
              {resumoSupervisoes.map((item) => (
                <div className="supervisor-chart-row" key={item.nome}>
                  <span className="supervisor-chart-name">{item.nome}</span>
                  <div
                    className="supervisor-chart-track"
                    role="img"
                    aria-label={`${item.nome}: ${formatMinutes(item.minutos)} em ${item.quantidade} paradas`}
                  >
                    <div className="supervisor-chart-bar" style={{ width: `${maiorDuracaoSupervisao ? (item.minutos / maiorDuracaoSupervisao) * 100 : 0}%` }} />
                  </div>
                  <strong className="supervisor-chart-value">{formatMinutes(item.minutos)}</strong>
                  <span className="supervisor-chart-count">{item.quantidade} paradas</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">Nenhuma parada registrada para exibir.</div>
          )}
        </article>
      </section>

      <table>
        <thead>
          <tr>
            <th>Painel</th>
            <th>Tag do Equipamento</th>
            <th>Status</th>
            <th>Turno</th>
            <th>Turma</th>
            <th>Descrição da Parada</th>
            <th>Supervisao</th>
            <th>Inicio</th>
            <th>Fim</th>
            <th>Duração</th>
            <th>Data da Parada</th>
            <th>Acoes</th>
          </tr>
        </thead>
        <tbody>
          {historicoOrdenado.map((item) => {
            const duracaoEmAndamento = getOngoingDurationMilliseconds(item, agoraMs);

            return (
              <tr key={item.idHistorico}>
                <td data-label="Painel">{item.nome || '-'}</td>
                <td data-label="Tag do Equipamento">{item.tagEquipamento || '-'}</td>
                {(() => {
                  const liberado = isHistoricoLiberado(item);
                  const statusClass = liberado
                    ? 'status-liberado status-piscante'
                    : `${item.status ? `status-${item.status}` : ''} ${item.status === 'parado' ? 'status-highlight' : ''}`.trim();
                  return (
                    <td data-label="Status" className={statusClass}>
                      {liberado ? 'LIBERADO' : (item.status || '-')}
                    </td>
                  );
                })()}
                <td data-label="Turno">{item.turno || '-'}</td>
                <td data-label="Turma">{item.turma || '-'}</td>
                <td data-label="Descrição da Parada">{item.causa || '-'}</td>
                <td data-label="Supervisao">{item.supervisor || '-'}</td>
                <td data-label="Inicio">{item.horaInicio || '-'}</td>
                <td data-label="Fim">{item.horaFim || 'Em andamento'}</td>
                <td className={`duration-cell${duracaoEmAndamento !== null ? ' duration-ongoing' : ''}`} data-label="Duração">
                  {duracaoEmAndamento !== null
                    ? formatElapsed(duracaoEmAndamento)
                    : formatMinutes(getDurationInMinutes(item, agoraMs))}
                  {getReleaseDateLabel(item, agoraMs) && <small style={{ display: 'block', color: '#d32f2f', fontWeight: 600 }}>Liberação: {getReleaseDateLabel(item, agoraMs)}</small>}
                </td>
                <td data-label="Data da Parada">{getRecordDateDisplay(item.dataHoraRegistro) || '-'}</td>
                <td data-label="Acoes">
                  <div className="acoes-inline">
                    {pagePermissions['historico-editar'] && (
                      <button className="btn editar" type="button" onClick={() => abrirEdicao(item)}>Editar</button>
                    )}
                    {pagePermissions['historico-excluir'] && (
                      <button className="btn excluir" type="button" onClick={() => excluirItem(item.idHistorico)}>Excluir</button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {historicoParadas.length === 0 && <div className="empty-state">Nenhuma parada registrada.</div>}

      <PageFooter />
    </main>
  );
}

function HistoricoOpcoesPage() {
  const [historicoCompleto, setHistoricoCompleto] = useState([]);
  const agoraMs = useCurrentTime();
  const [filtroNome, setFiltroNome] = useState('');
  const [filtroSupervisor, setFiltroSupervisor] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('');
  const [filtroTurno, setFiltroTurno] = useState('');
  const [filtroTurma, setFiltroTurma] = useState('');

  useEffect(() => {
    let active = true;

    async function loadHistoricoCompleto() {
      const state = await getState();
      if (!active) {
        return;
      }

      setHistoricoCompleto(Array.isArray(state.historicoParadas) ? state.historicoParadas : []);
    }

    loadHistoricoCompleto();

    return () => {
      active = false;
    };
  }, []);

  const nomeFiltro = filtroNome.trim().toLowerCase();

  const filtradosBase = useMemo(() => {
    return historicoCompleto.filter((item) => {
      const matchStatus = !filtroStatus || item.status === filtroStatus;
      const matchSupervisor = !filtroSupervisor || normalizeText(item.supervisor).includes(normalizeText(filtroSupervisor));
      const matchTurno = !filtroTurno || item.turno === filtroTurno;
      const matchTurma = !filtroTurma || item.turma === filtroTurma;
      return matchStatus && matchSupervisor && matchTurno && matchTurma;
    });
  }, [filtroStatus, filtroSupervisor, filtroTurno, filtroTurma, historicoCompleto]);

  const filtrados = useMemo(() => {
    if (!nomeFiltro) {
      return filtradosBase;
    }

    return filtradosBase.filter((item) => (item.nome || '').toLowerCase().includes(nomeFiltro));
  }, [nomeFiltro, filtradosBase]);

  const totalHorarioFiltrado = useMemo(() => {
    const totalMin = filtradosBase.reduce((total, item) => total + getDurationInMinutes(item, agoraMs), 0);
    return formatMinutes(totalMin);
  }, [agoraMs, filtradosBase]);

  const totalHorarioPainel = useMemo(() => {
    if (!nomeFiltro) {
      return '00:00';
    }

    const totalMin = filtrados.reduce((total, item) => total + getDurationInMinutes(item, agoraMs), 0);
    return formatMinutes(totalMin);
  }, [agoraMs, nomeFiltro, filtrados]);

  return (
    <main className="page-shell">
      <Header title="Historico por Opcao" />

      <div className="page-actions">
        <LinkButton to="/">Voltar ao painel</LinkButton>
      </div>

      <section className="filter-bar">
        <input
          type="text"
          placeholder="Filtrar por painel"
          value={filtroNome}
          onChange={(event) => setFiltroNome(event.target.value)}
        />
        <input
          type="text"
          placeholder="Filtrar por supervisao"
          value={filtroSupervisor}
          onChange={(event) => setFiltroSupervisor(event.target.value)}
        />
        <select value={filtroStatus} onChange={(event) => setFiltroStatus(event.target.value)}>
          <option value="">Todos os status</option>
          <option value="parado">Parado</option>
          <option value="liberado">Liberado</option>
          <option value="standby">Standby</option>
        </select>
        <select value={filtroTurno} onChange={(event) => setFiltroTurno(event.target.value)}>
          <option value="">Todos os turnos</option>
          <option value="A">A</option>
          <option value="B">B</option>
          <option value="C">C</option>
          <option value="D">D</option>
        </select>
        <select value={filtroTurma} onChange={(event) => setFiltroTurma(event.target.value)}>
          <option value="">Todas as turmas</option>
          <option value="A">A</option>
          <option value="B">B</option>
          <option value="C">C</option>
          <option value="D">D</option>
          <option value="E">E</option>
        </select>
      </section>

      <section className="summary-cards">
        <article className="card">
          <span>Horario total das paradas</span>
          <strong>{totalHorarioFiltrado}</strong>
        </article>
        <article className="card">
          <span>Total do painel pesquisado</span>
          <strong>{totalHorarioPainel}</strong>
        </article>
      </section>

      <table>
        <thead>
          <tr>
            <th>Painel</th>
            <th>Status</th>
            <th>Turno</th>
            <th>Turma</th>
            <th>Equipe Mecanica</th>
            <th>Supervisao</th>
            <th>Inicio</th>
            <th>Fim</th>
            <th>Registro</th>
          </tr>
        </thead>
        <tbody>
          {filtrados.map((item) => (
            <tr key={item.idHistorico}>
              <td data-label="Painel">{item.nome || '-'}</td>
              <td data-label="Status">{item.status || '-'}</td>
              <td data-label="Turno">{item.turno || '-'}</td>
              <td data-label="Turma">{item.turma || '-'}</td>
              <td data-label="Equipe Mecanica">{item.causa || '-'}</td>
              <td data-label="Supervisao">{item.supervisor || '-'}</td>
              <td data-label="Inicio">{item.horaInicio || '-'}</td>
              <td data-label="Fim">{item.horaFim || 'Em Andamento'}</td>
              <td data-label="Registro">{item.dataHoraRegistro || '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {filtrados.length === 0 && <div className="empty-state">Nenhum item encontrado para o filtro atual.</div>}

      <PageFooter />
    </main>
  );
}

function HistoricoDatasPage() {
  const [historicoParadas, setHistoricoParadas] = useState([]);
  const agoraMs = useCurrentTime();
  const [dataInicial, setDataInicial] = useState('');
  const [dataFinal, setDataFinal] = useState('');
  const [tagFiltro, setTagFiltro] = useState('');
  const [supervisorFiltro, setSupervisorFiltro] = useState('');

  useEffect(() => {
    let active = true;

    async function loadHistorico() {
      const state = await getState();
      if (active) {
        setHistoricoParadas(Array.isArray(state.historicoParadas) ? state.historicoParadas : []);
      }
    }

    loadHistorico();

    return () => {
      active = false;
    };
  }, []);

  const intervaloInvalido = Boolean(dataInicial && dataFinal && dataInicial > dataFinal);

  const supervisores = useMemo(() => {
    return [...new Set(
      historicoParadas
        .map((item) => String(item.supervisor || '').trim())
        .filter(Boolean)
    )].sort((first, second) => first.localeCompare(second, 'pt-BR'));
  }, [historicoParadas]);

  const tagsEquipamento = useMemo(() => {
    return [...new Set(
      historicoParadas
        .map((item) => String(item.tagEquipamento || '').trim())
        .filter(Boolean)
    )].sort((first, second) => first.localeCompare(second, 'pt-BR'));
  }, [historicoParadas]);

  const filtrados = useMemo(() => {
    if (intervaloInvalido) {
      return [];
    }

    const registrosFiltrados = historicoParadas.filter((item) => {
      const dataRegistro = getRecordDateKey(item.dataHoraRegistro);
      const atendeInicio = !dataInicial || (dataRegistro && dataRegistro >= dataInicial);
      const atendeFim = !dataFinal || (dataRegistro && dataRegistro <= dataFinal);
      const atendeTag = !tagFiltro || item.tagEquipamento === tagFiltro;
      const atendeSupervisor = !supervisorFiltro || item.supervisor === supervisorFiltro;
      return atendeInicio && atendeFim && atendeTag && atendeSupervisor;
    });

    return [
      ...registrosFiltrados.filter((item) => !isHistoricoLiberado(item)),
      ...registrosFiltrados.filter(isHistoricoLiberado)
    ];
  }, [dataInicial, dataFinal, historicoParadas, intervaloInvalido, supervisorFiltro, tagFiltro]);

  const tempoTotal = useMemo(() => {
    const total = filtrados.reduce((sum, item) => sum + getDurationInMinutes(item, agoraMs), 0);
    return formatMinutes(total);
  }, [agoraMs, filtrados]);

  function limparFiltros() {
    setDataInicial('');
    setDataFinal('');
    setTagFiltro('');
    setSupervisorFiltro('');
  }

  return (
    <main className="page-shell">
      <Header title="Paradas por Equipamento e Periodo" />

      <div className="page-actions">
        <LinkButton to="/">Voltar ao painel</LinkButton>
        <button className="btn secundario" type="button" onClick={limparFiltros}>Limpar filtros</button>
      </div>

      <section className="filter-bar date-filter-bar" aria-label="Filtro por periodo">
        <div className="form-field">
          <label htmlFor="data-inicial">Data inicial</label>
          <input id="data-inicial" type="date" value={dataInicial} onChange={(event) => setDataInicial(event.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="data-final">Data final</label>
          <input id="data-final" type="date" value={dataFinal} onChange={(event) => setDataFinal(event.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="tag-equipamento-filtro">Tag do Equipamento</label>
          <select id="tag-equipamento-filtro" value={tagFiltro} onChange={(event) => setTagFiltro(event.target.value)}>
            <option value="">Todas as tags</option>
            {tagsEquipamento.map((tag) => (
              <option key={tag} value={tag}>{tag}</option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="supervisor-filtro">Supervisao</label>
          <select id="supervisor-filtro" value={supervisorFiltro} onChange={(event) => setSupervisorFiltro(event.target.value)}>
            <option value="">Todas as supervisoes</option>
            {supervisores.map((supervisor) => (
              <option key={supervisor} value={supervisor}>{supervisor}</option>
            ))}
          </select>
        </div>
      </section>

      {intervaloInvalido && <div className="form-error">A data inicial deve ser anterior ou igual a data final.</div>}

      <section className="summary-cards">
        <article className="card">
          <span>Paradas encontradas</span>
          <strong>{filtrados.length}</strong>
        </article>
        <article className="card">
          <span>Tempo total de parada</span>
          <strong>{tempoTotal}</strong>
        </article>
      </section>

      <table>
        <thead>
          <tr>
            <th>Painel</th>
            <th>Tag do Equipamento</th>
            <th>Status</th>
            <th>Turno</th>
            <th>Turma</th>
            <th>Descrição da Parada</th>
            <th>Supervisao</th>
            <th>Inicio</th>
            <th>Fim</th>
            <th>Duração</th>
            <th>Data da Parada</th>
          </tr>
        </thead>
        <tbody>
          {filtrados.map((item) => (
            <tr key={item.idHistorico}>
              <td data-label="Painel">{item.nome || '-'}</td>
              <td data-label="Tag do Equipamento">{item.tagEquipamento || '-'}</td>
              {(() => {
                const liberado = isHistoricoLiberado(item);
                const statusClass = liberado
                  ? 'status-liberado'
                  : `${item.status ? `status-${item.status}` : ''} ${item.status === 'parado' ? 'status-highlight' : ''}`.trim();
                return (
                  <td data-label="Status" className={statusClass}>
                    {liberado ? 'LIBERADO' : (item.status || '-')}
                  </td>
                );
              })()}
              <td data-label="Turno">{item.turno || '-'}</td>
              <td data-label="Turma">{item.turma || '-'}</td>
              <td data-label="Descrição da Parada">{item.causa || '-'}</td>
              <td data-label="Supervisao">{item.supervisor || '-'}</td>
              <td data-label="Inicio">{item.horaInicio || '-'}</td>
              <td data-label="Fim">{item.horaFim || 'Em Andamento'}</td>
              <td className={`duration-cell${String(item.horaFim || '').trim() ? '' : ' duration-pending'}`} data-label="Duração">
                {formatMinutes(getDurationInMinutes(item, agoraMs))}
                {getReleaseDateLabel(item, agoraMs) && <small style={{ display: 'block', color: '#d32f2f', fontWeight: 600 }}>Liberação: {getReleaseDateLabel(item, agoraMs)}</small>}
              </td>
              <td data-label="Data da Parada">{getRecordDateDisplay(item.dataHoraRegistro) || '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {filtrados.length === 0 && <div className="empty-state">Nenhuma parada encontrada para o periodo informado.</div>}

      <PageFooter />
    </main>
  );
}

function DashboardTurnosPage() {
  const [historicoParadas, setHistoricoParadas] = useState([]);
  const [filtroTurno, setFiltroTurno] = useState('');
  const agoraMs = useCurrentTime();

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      const state = await getState();
      if (!active) {
        return;
      }

      setHistoricoParadas(Array.isArray(state.historicoParadas) ? state.historicoParadas : []);
    }

    loadDashboard();

    return () => {
      active = false;
    };
  }, []);

  const turnos = TURNOS;

  const resumoTurnos = useMemo(() => {
    const base = turnos.reduce((acc, turno) => {
      acc[turno] = {
        quantidade: 0,
        minutos: 0
      };
      return acc;
    }, {});

    historicoParadas.forEach((item) => {
      if (!base[item.turno]) {
        return;
      }

      base[item.turno].quantidade += 1;
      base[item.turno].minutos += getDurationInMinutes(item, agoraMs);
    });

    return base;
  }, [agoraMs, historicoParadas]);

  const totalMinutos = useMemo(() => {
    return historicoParadas.reduce((total, item) => total + getDurationInMinutes(item, agoraMs), 0);
  }, [agoraMs, historicoParadas]);

  const itensFiltrados = useMemo(() => {
    if (!filtroTurno) {
      return historicoParadas;
    }

    return historicoParadas.filter((item) => item.turno === filtroTurno);
  }, [filtroTurno, historicoParadas]);

  return (
    <main className="page-shell">
      <Header title="Dashboard de Paradas por Turno" />

      <div className="page-actions">
        <LinkButton to="/">Voltar ao painel</LinkButton>
      </div>

      <section className="summary-cards">
        <article className="card">
          <span>Horario total de parada</span>
          <strong>{formatMinutes(totalMinutos)}</strong>
        </article>
        <article className="card">
          <span>Total de registros</span>
          <strong>{historicoParadas.length}</strong>
        </article>
      </section>

      <h2>Resumo por turno</h2>
      <table>
        <thead>
          <tr>
            <th>Turno</th>
            <th>Total de paradas</th>
            <th>Horario acumulado</th>
          </tr>
        </thead>
        <tbody>
          {turnos.map((turno) => (
            <tr key={turno}>
              <td data-label="Turno">{turno}</td>
              <td data-label="Total de paradas">{resumoTurnos[turno].quantidade}</td>
              <td data-label="Horario acumulado">{formatMinutes(resumoTurnos[turno].minutos)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Detalhes das paradas</h2>
      <section className="filter-bar dashboard-filter-bar">
        <select value={filtroTurno} onChange={(event) => setFiltroTurno(event.target.value)}>
          <option value="">Todos os turnos</option>
          <option value="A">A</option>
          <option value="B">B</option>
          <option value="C">C</option>
          <option value="D">D</option>
        </select>
      </section>

      <table>
        <thead>
          <tr>
            <th>Painel</th>
            <th>Status</th>
            <th>Turno</th>
            <th>Turma</th>
            <th>Inicio</th>
            <th>Fim</th>
            <th>Duracao</th>
            <th>Registro</th>
          </tr>
        </thead>
        <tbody>
          {itensFiltrados.map((item) => (
            <tr key={item.idHistorico}>
              <td data-label="Painel">{item.nome || '-'}</td>
              <td data-label="Status">{item.status || '-'}</td>
              <td data-label="Turno">{item.turno || '-'}</td>
              <td data-label="Turma">{item.turma || '-'}</td>
              <td data-label="Inicio">{item.horaInicio || '-'}</td>
              <td data-label="Fim">{item.horaFim || '-'}</td>
              <td data-label="Duracao">{formatMinutes(getDurationInMinutes(item, agoraMs))}{getReleaseDateLabel(item, agoraMs) && <small style={{ display: 'block', color: '#d32f2f', fontWeight: 600 }}>Liberação: {getReleaseDateLabel(item, agoraMs)}</small>}</td>
              <td data-label="Registro">{item.dataHoraRegistro || '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {itensFiltrados.length === 0 && <div className="empty-state">Nenhuma parada registrada para o filtro atual.</div>}

      <PageFooter />
    </main>
  );
}

function RelatorioPorTurnoPage() {
  const [historicoParadas, setHistoricoParadas] = useState([]);
  const agoraMs = useCurrentTime();
  const [turnoAtivo, setTurnoAtivo] = useState('A');
  const [notasTurno, setNotasTurno] = useState({});
  const [turmaOpcional, setTurmaOpcional] = useState('A');
  const [dataHorarioRelatorio, setDataHorarioRelatorio] = useState('');
  const [liderTecnico, setLiderTecnico] = useState('');
  const [supervisor, setSupervisor] = useState('');
  const [equipeManutencao, setEquipeManutencao] = useState('');
  const [breveRelato, setBreveRelato] = useState('');

  useEffect(() => {
    let active = true;

    async function loadRelatorioTurnos() {
      const [state, notas] = await Promise.all([
        getState(),
        getRelatorioTurnosNotas()
      ]);

      if (!active) {
        return;
      }

      setHistoricoParadas(Array.isArray(state.historicoParadas) ? state.historicoParadas : []);
      setNotasTurno(notas);
    }

    loadRelatorioTurnos();

    return () => {
      active = false;
    };
  }, []);

  function carregarNotasDoTurno(turno, notas) {
    const registro = notas[turno] || {};
    setTurmaOpcional(registro.turmaOpcional || 'A');
    setDataHorarioRelatorio(registro.dataHorarioRelatorio || '');
    setLiderTecnico(registro.liderTecnico || '');
    setSupervisor(registro.supervisor || '');
    setEquipeManutencao(registro.equipeManutencao || '');
    setBreveRelato(registro.breveRelato || '');
  }

  useEffect(() => {
    carregarNotasDoTurno(turnoAtivo, notasTurno);
  }, [turnoAtivo, notasTurno]);

  async function salvarNotasTurno(event) {
    event.preventDefault();

    const nextNotas = {
      ...notasTurno,
      [turnoAtivo]: {
        turmaOpcional,
        dataHorarioRelatorio,
        liderTecnico: liderTecnico.trim(),
        supervisor: supervisor.trim(),
        equipeManutencao: equipeManutencao.trim(),
        breveRelato: breveRelato.trim()
      }
    };

    setNotasTurno(nextNotas);
    await saveRelatorioTurnosNotas(nextNotas);
    window.alert(`Informacoes do turno ${turnoAtivo} salvas com sucesso.`);
  }

  async function limparNotasTurno() {
    const nextNotas = { ...notasTurno };
    delete nextNotas[turnoAtivo];

    setNotasTurno(nextNotas);
    await saveRelatorioTurnosNotas(nextNotas);
    setTurmaOpcional('A');
    setDataHorarioRelatorio('');
    setLiderTecnico('');
    setSupervisor('');
    setEquipeManutencao('');
    setBreveRelato('');
    window.alert(`Informacoes do turno ${turnoAtivo} removidas.`);
  }

  const turnos = TURNOS;

  const resumoPorTurno = useMemo(() => {
    const base = {
      A: { quantidade: 0, minutos: 0 },
      B: { quantidade: 0, minutos: 0 },
      C: { quantidade: 0, minutos: 0 },
      D: { quantidade: 0, minutos: 0 }
    };

    historicoParadas.forEach((item) => {
      if (!base[item.turno]) {
        return;
      }

      base[item.turno].quantidade += 1;
      base[item.turno].minutos += getDurationInMinutes(item, agoraMs);
    });

    return base;
  }, [agoraMs, historicoParadas]);

  const registrosTurnoAtivo = useMemo(() => {
    return historicoParadas.filter((item) => item.turno === turnoAtivo);
  }, [historicoParadas, turnoAtivo]);

  return (
    <main className="page-shell">
      <Header title="Relatorio de Parada por Turno" />

      <div className="page-actions">
        <LinkButton to="/">Voltar ao painel</LinkButton>
      </div>

      <section className="turno-tabs" aria-label="Selecao de turno">
        {turnos.map((turno) => (
          <button
            key={turno}
            type="button"
            className={`btn turno-tab-btn${turnoAtivo === turno ? ' active' : ''}`}
            onClick={() => setTurnoAtivo(turno)}
          >
            Turno {turno}
          </button>
        ))}
      </section>

      <form onSubmit={salvarNotasTurno}>
        <div className="form-field">
          <label>Turma</label>
          <select value={turmaOpcional} onChange={(event) => setTurmaOpcional(event.target.value)}>
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="C">C</option>
            <option value="D">D</option>
            <option value="E">E</option>
          </select>
        </div>
        <div className="form-field">
          <label>Data e Horario do Relatorio</label>
          <input
            type="datetime-local"
            value={dataHorarioRelatorio}
            onChange={(event) => setDataHorarioRelatorio(event.target.value)}
          />
        </div>
        <div className="form-field form-field-wide">
          <label>Lider Tecnico</label>
          <input
            value={liderTecnico}
            onChange={(event) => setLiderTecnico(event.target.value)}
            placeholder="Nome do lider tecnico do turno"
          />
        </div>
        <div className="form-field form-field-wide">
          <label>Supervisor</label>
          <input
            value={supervisor}
            onChange={(event) => setSupervisor(event.target.value)}
            placeholder="Digite nome do Supervisor de Manutencao"
          />
        </div>
        <div className="form-field form-field-wide">
          <label>Equipe de Manutencao</label>
          <input
            value={equipeManutencao}
            onChange={(event) => setEquipeManutencao(event.target.value)}
            placeholder="Equipe de manutencao"
          />
        </div>
        <div className="form-field form-field-wide">
          <label>Descricao do Turno</label>
          <textarea
            rows="3"
            value={breveRelato}
            onChange={(event) => setBreveRelato(event.target.value)}
            placeholder="Escreva a descricao do turno"
          />
        </div>
        <div className="form-actions">
          <button type="submit">Salvar informacoes do turno {turnoAtivo}</button>
          <button type="button" className="btn secundario" onClick={limparNotasTurno}>Limpar informacoes do turno {turnoAtivo}</button>
        </div>
      </form>

      <section className="summary-cards">
        <article className="card">
          <span>Tempo total de parada - Turno {turnoAtivo}</span>
          <strong>{formatMinutes(resumoPorTurno[turnoAtivo].minutos)}</strong>
        </article>
        <article className="card">
          <span>Total de paradas - Turno {turnoAtivo}</span>
          <strong>{resumoPorTurno[turnoAtivo].quantidade}</strong>
        </article>
      </section>

      <table>
        <thead>
          <tr>
            <th>Painel</th>
            <th>Status</th>
            <th>Turno</th>
            <th>Turma</th>
            <th>Equipe de Manutencao</th>
            <th>Inicio</th>
            <th>Fim</th>
            <th>Duracao</th>
            <th>Cadastro</th>
          </tr>
        </thead>
        <tbody>
          {registrosTurnoAtivo.map((item) => (
            <tr key={item.idHistorico}>
              <td data-label="Painel">{item.nome || '-'}</td>
              <td data-label="Status">{item.status || '-'}</td>
              <td data-label="Turno">{item.turno || '-'}</td>
              <td data-label="Turma">{item.turma || '-'}</td>
              <td data-label="Equipe de Manutencao">{item.causa || '-'}</td>
              <td data-label="Inicio">{item.horaInicio || '-'}</td>
              <td data-label="Fim">{item.horaFim || '-'}</td>
              <td data-label="Duracao">{formatMinutes(getDurationInMinutes(item, agoraMs))}{getReleaseDateLabel(item, agoraMs) && <small style={{ display: 'block', color: '#d32f2f', fontWeight: 600 }}>Liberação: {getReleaseDateLabel(item, agoraMs)}</small>}</td>
              <td data-label="Cadastro">{item.dataHoraCadastro || item.dataHoraRegistro || '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {registrosTurnoAtivo.length === 0 && (
        <div className="empty-state">Nenhuma parada registrada para o turno {turnoAtivo}.</div>
      )}

      <PageFooter />
    </main>
  );
}

function AgenteIAPage() {
  const [historicoParadas, setHistoricoParadas] = useState([]);
  const [pergunta, setPergunta] = useState('');
  const [resposta, setResposta] = useState(null);
  const agoraMs = useCurrentTime();

  useEffect(() => {
    let active = true;

    async function loadHistorico() {
      const state = await getState();
      if (!active) {
        return;
      }

      setHistoricoParadas(Array.isArray(state.historicoParadas) ? state.historicoParadas : []);
    }

    loadHistorico();

    return () => {
      active = false;
    };
  }, []);

  const baseParadas = useMemo(() => toParadaBase(historicoParadas), [historicoParadas]);

  const rankingPaineis = useMemo(() => {
    return groupParadasBy(baseParadas, 'nome', agoraMs).slice(0, 5);
  }, [agoraMs, baseParadas]);

  const totalMinutos = useMemo(() => {
    return baseParadas.reduce((total, item) => total + getDurationInMinutes(item, agoraMs), 0);
  }, [agoraMs, baseParadas]);

  function enviarPergunta(event) {
    event.preventDefault();
    setResposta(buildAgentReply(pergunta, historicoParadas, agoraMs));
  }

  function usarSugestao(texto) {
    setPergunta(texto);
    setResposta(buildAgentReply(texto, historicoParadas, agoraMs));
  }

  return (
    <main className="page-shell">
      <Header title="Agente IA - Perguntas Rapidas" />

      <div className="page-actions">
        <LinkButton to="/">Voltar ao painel</LinkButton>
      </div>

      <section className="summary-cards">
        <article className="card">
          <span>Paradas analisadas</span>
          <strong>{baseParadas.length}</strong>
        </article>
        <article className="card">
          <span>Tempo total de parada</span>
          <strong>{formatMinutes(totalMinutos)}</strong>
        </article>
      </section>

      <section className="card ai-agent-box">
        <h2>Faca sua pergunta</h2>
        <form className="ai-agent-form" onSubmit={enviarPergunta}>
          <div className="form-field form-field-wide">
            <label htmlFor="perguntaIa">Pergunta</label>
            <textarea
              id="perguntaIa"
              rows="3"
              placeholder="Ex.: qual equipamento teve mais paradas e qual supervisao?"
              value={pergunta}
              onChange={(event) => setPergunta(event.target.value)}
            />
          </div>
          <div className="form-actions">
            <button type="submit">Perguntar ao agente</button>
          </div>
        </form>

        <div className="ai-agent-suggestions" aria-label="Sugestoes de perguntas">
          <button type="button" className="btn secundario" onClick={() => usarSugestao('qual painel teve mais parada?')}>Qual painel teve mais parada?</button>
          <button type="button" className="btn secundario" onClick={() => usarSugestao('qual equipamento teve mais paradas e qual supervisao?')}>Qual equipamento teve mais paradas e qual supervisao?</button>
          <button type="button" className="btn secundario" onClick={() => usarSugestao('qual supervisao teve mais paradas?')}>Qual supervisao teve mais paradas?</button>
          <button type="button" className="btn secundario" onClick={() => usarSugestao('qual turno teve mais parada?')}>Qual turno teve mais parada?</button>
          <button type="button" className="btn secundario" onClick={() => usarSugestao('qual turma teve mais parada?')}>Qual turma teve mais parada?</button>
          <button type="button" className="btn secundario" onClick={() => usarSugestao('qual o tempo total de parada?')}>Qual o tempo total de parada?</button>
        </div>

        {resposta && (
          <article className="ai-answer-card">
            <h3>{resposta.title}</h3>
            <p>{resposta.content}</p>
          </article>
        )}
      </section>

      <h2>Ranking de paineis com mais paradas</h2>
      <table>
        <thead>
          <tr>
            <th>Painel</th>
            <th>Total de paradas</th>
            <th>Tempo acumulado</th>
          </tr>
        </thead>
        <tbody>
          {rankingPaineis.map((item) => (
            <tr key={item.label}>
              <td data-label="Painel">{item.label}</td>
              <td data-label="Total de paradas">{item.quantidade}</td>
              <td data-label="Tempo acumulado">{formatMinutes(item.minutos)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {rankingPaineis.length === 0 && <div className="empty-state">Nenhuma parada registrada para analise.</div>}

      <PageFooter />
    </main>
  );
}

function GraficosSupervisaoPage() {
  const [historicoParadas, setHistoricoParadas] = useState([]);
  const [dataInicial, setDataInicial] = useState('');
  const [dataFinal, setDataFinal] = useState('');
  const agoraMs = useCurrentTime();

  useEffect(() => {
    let active = true;

    async function loadHistorico() {
      const state = await getState();
      if (active) {
        setHistoricoParadas(Array.isArray(state.historicoParadas) ? state.historicoParadas : []);
      }
    }

    loadHistorico();

    return () => {
      active = false;
    };
  }, []);

  const intervaloInvalido = Boolean(dataInicial && dataFinal && dataInicial > dataFinal);

  const paradasFiltradas = useMemo(() => {
    if (intervaloInvalido) {
      return [];
    }

    return historicoParadas.filter((item) => {
      const dataRegistro = getRecordDateKey(item.dataHoraRegistro);
      const atendeInicio = !dataInicial || (dataRegistro && dataRegistro >= dataInicial);
      const atendeFim = !dataFinal || (dataRegistro && dataRegistro <= dataFinal);
      return atendeInicio && atendeFim;
    });
  }, [dataFinal, dataInicial, historicoParadas, intervaloInvalido]);

  const resumoSupervisoes = useMemo(() => {
    const agrupado = new Map();

    paradasFiltradas.forEach((item) => {
      const nome = String(item.supervisor || '').trim() || 'Nao informado';
      const atual = agrupado.get(nome) || { nome, quantidade: 0, minutos: 0 };
      atual.quantidade += 1;
      atual.minutos += getDurationInMinutes(item, agoraMs);
      agrupado.set(nome, atual);
    });

    return [...agrupado.values()].sort((first, second) => second.minutos - first.minutos);
  }, [agoraMs, paradasFiltradas]);

  const resumoEquipamentos = useMemo(() => {
    const agrupado = new Map();

    paradasFiltradas.forEach((item) => {
      const tag = String(item.tagEquipamento || '').trim();
      const nomeEquipamento = String(item.nome || '').trim();
      const chave = tag || nomeEquipamento || 'Nao informado';
      const nome = tag && nomeEquipamento
        ? `${nomeEquipamento} (${tag})`
        : tag || nomeEquipamento || 'Nao informado';
      const atual = agrupado.get(chave) || { nome, quantidade: 0, minutos: 0 };
      atual.quantidade += 1;
      atual.minutos += getDurationInMinutes(item, agoraMs);
      agrupado.set(chave, atual);
    });

    return [...agrupado.values()].sort((first, second) => second.minutos - first.minutos);
  }, [agoraMs, paradasFiltradas]);

  const resumoPorData = useMemo(() => {
    const agrupado = new Map();

    paradasFiltradas.forEach((item) => {
      const data = getRecordDateKey(item.dataHoraRegistro);
      if (!data) {
        return;
      }

      const atual = agrupado.get(data) || { data, minutos: 0, quantidade: 0, horarios: [] };
      atual.minutos += getDurationInMinutes(item, agoraMs);
      atual.quantidade += 1;
      atual.horarios.push({
        inicio: item.horaInicio || '--:--',
        fim: item.horaFim || '--:--',
        equipamento: String(item.tagEquipamento || item.nome || '').trim()
      });
      agrupado.set(data, atual);
    });

    return [...agrupado.values()].sort((first, second) => first.data.localeCompare(second.data));
  }, [agoraMs, paradasFiltradas]);

  const totalMinutos = resumoSupervisoes.reduce((total, item) => total + item.minutos, 0);
  const maiorDuracao = resumoSupervisoes[0]?.minutos || 0;
  const maiorDuracaoEquipamento = resumoEquipamentos[0]?.minutos || 0;

  return (
    <main className="page-shell">
      <Header title="Graficos de Horas de Parada por Supervisao e Equipamento" />

      <div className="page-actions">
        <LinkButton to="/">Voltar ao painel</LinkButton>
      </div>

      <section className="filter-bar date-filter-bar" aria-label="Filtro por periodo">
        <div className="form-field">
          <label htmlFor="grafico-data-inicial">Data inicial</label>
          <input id="grafico-data-inicial" type="date" value={dataInicial} onChange={(event) => setDataInicial(event.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="grafico-data-final">Data final</label>
          <input id="grafico-data-final" type="date" value={dataFinal} onChange={(event) => setDataFinal(event.target.value)} />
        </div>
      </section>

      {intervaloInvalido && <div className="form-error">A data inicial deve ser anterior ou igual a data final.</div>}

      <section className="summary-cards">
        <article className="card">
          <span>Horas totais de parada</span>
          <strong>{formatMinutes(totalMinutos)}</strong>
        </article>
        <article className="card">
          <span>Supervisoes no periodo</span>
          <strong>{resumoSupervisoes.length}</strong>
        </article>
        <article className="card">
          <span>Equipamentos no periodo</span>
          <strong>{resumoEquipamentos.length}</strong>
        </article>
        <article className="card">
          <span>Registros de parada</span>
          <strong>{paradasFiltradas.length}</strong>
        </article>
      </section>

      <section className="supervisor-chart" aria-labelledby="downtime-timeline-title">
        <div className="supervisor-chart-heading">
          <div>
            <h2 id="downtime-timeline-title">Linha do tempo das paradas</h2>
            <p>Duracao acumulada por data de registro</p>
          </div>
        </div>

        {resumoPorData.length > 0 ? (
          <Suspense fallback={<div className="empty-state">Carregando grafico...</div>}>
            <DowntimeTimelineChart data={resumoPorData} />
          </Suspense>
        ) : (
          <div className="empty-state">Nenhuma parada com data valida para exibir no periodo.</div>
        )}
      </section>

      <section className="supervisor-chart" aria-labelledby="supervisor-chart-title">
        <div className="supervisor-chart-heading">
          <div>
            <h2 id="supervisor-chart-title">Horas acumuladas por supervisao</h2>
            <p>Duracao total e quantidade de registros em cada supervisao</p>
          </div>
          <span className="supervisor-chart-total">Total {formatMinutes(totalMinutos)}</span>
        </div>

        {resumoSupervisoes.length > 0 ? (
          <div className="supervisor-chart-list">
            {resumoSupervisoes.map((item) => (
              <div className="supervisor-chart-row" key={item.nome}>
                <span className="supervisor-chart-name">{item.nome}</span>
                <div
                  className="supervisor-chart-track"
                  role="img"
                  aria-label={`${item.nome}: ${formatMinutes(item.minutos)} em ${item.quantidade} paradas`}
                >
                  <div className="supervisor-chart-bar" style={{ width: `${maiorDuracao ? (item.minutos / maiorDuracao) * 100 : 0}%` }} />
                </div>
                <strong className="supervisor-chart-value">{formatMinutes(item.minutos)}</strong>
                <span className="supervisor-chart-count">{item.quantidade} paradas</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-state">Nenhuma parada encontrada para o periodo informado.</div>
        )}
      </section>

      <section className="supervisor-chart" aria-labelledby="equipment-chart-title">
        <div className="supervisor-chart-heading">
          <div>
            <h2 id="equipment-chart-title">Horas acumuladas por equipamento</h2>
            <p>Duracao total e quantidade de registros em cada equipamento</p>
          </div>
          <span className="supervisor-chart-total">Total {formatMinutes(totalMinutos)}</span>
        </div>

        {resumoEquipamentos.length > 0 ? (
          <div className="supervisor-chart-list">
            {resumoEquipamentos.map((item) => (
              <div className="supervisor-chart-row" key={item.nome}>
                <span className="supervisor-chart-name">{item.nome}</span>
                <div
                  className="supervisor-chart-track"
                  role="img"
                  aria-label={`${item.nome}: ${formatMinutes(item.minutos)} em ${item.quantidade} paradas`}
                >
                  <div className="supervisor-chart-bar" style={{ width: `${maiorDuracaoEquipamento ? (item.minutos / maiorDuracaoEquipamento) * 100 : 0}%` }} />
                </div>
                <strong className="supervisor-chart-value">{formatMinutes(item.minutos)}</strong>
                <span className="supervisor-chart-count">{item.quantidade} paradas</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-state">Nenhuma parada encontrada para equipamentos no periodo informado.</div>
        )}
      </section>

      <PageFooter />
    </main>
  );
}

export default function App() {
  const storageStatus = useMemo(() => getStorageStatus(), []);
  const [authLoading, setAuthLoading] = useState(storageStatus.authEnabled);
  const [session, setSession] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [accessProfile, setAccessProfile] = useState(null);
  const [accessVersion, setAccessVersion] = useState(0);

  useEffect(() => {
    if (!storageStatus.authEnabled) {
      setAuthLoading(false);
      return () => {};
    }

    let active = true;

    async function refreshAuthorization(nextSession) {
      if (!nextSession) {
        if (active) {
          setIsAdmin(false);
          setAccessProfile(null);
        }
        return;
      }

      try {
        const admin = await getIsCurrentUserAdmin();

        if (admin) {
          if (active) {
            setIsAdmin(true);
            setAccessProfile({
              status: 'approved',
              allowed_pages: [...PAGE_ACCESS_KEYS]
            });
          }
          return;
        }

        const access = await getCurrentUserAccessProfile();

        if (active) {
          setIsAdmin(false);
          setAccessProfile(access);
        }
      } catch {
        if (active) {
          setIsAdmin(false);
          setAccessProfile({
            status: 'pending',
            allowed_pages: []
          });
        }
      }
    }

    async function applySession(nextSession) {
      if (!active) {
        return;
      }

      setSession(nextSession);

      if (!nextSession) {
        setIsAdmin(false);
        setAccessProfile(null);
        setAuthLoading(false);
        return;
      }

      setAuthLoading(true);

      try {
        await refreshAuthorization(nextSession);
      } finally {
        if (active) {
          setAuthLoading(false);
        }
      }
    }

    async function initSession() {
      try {
        const currentSession = await getCurrentSession();

        await applySession(currentSession);
      } catch {
        if (active) {
          setSession(null);
          setIsAdmin(false);
          setAccessProfile(null);
        }
      } finally {
        if (active) {
          setAuthLoading(false);
        }
      }
    }

    initSession();

    const unsubscribe = subscribeAuthChanges((nextSession) => {
      applySession(nextSession);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [accessVersion, storageStatus.authEnabled]);

  async function handleSignOut() {
    await signOut();
    setSession(null);
    setIsAdmin(false);
    setAccessProfile(null);
  }

  function handleRefreshAccess() {
    setAuthLoading(true);
    setAccessVersion((value) => value + 1);
  }

  if (authLoading) {
    return (
      <main className="page-shell auth-shell">
        <Header title="Validando acesso" />
        <div className="auth-card">
          <p>Carregando sessao de seguranca...</p>
        </div>
      </main>
    );
  }

  if (!storageStatus.authEnabled) {
    return <AuthUnavailablePage missingEnvVars={storageStatus.missingEnvVars} />;
  }

  if (!session) {
    return <AuthPage />;
  }

  if (!isAdmin && accessProfile?.status !== 'approved') {
    return (
      <AccessPendingPage
        email={session?.user?.email}
        status={accessProfile?.status}
        onRefreshStatus={handleRefreshAccess}
        onSignOut={handleSignOut}
      />
    );
  }

  const allowedPages = isAdmin
    ? [...PAGE_ACCESS_KEYS]
    : normalizeAllowedPages(accessProfile?.allowed_pages || []);
  const pagePermissions = PAGE_ACCESS_KEYS.reduce((acc, key) => {
    acc[key] = isAdmin || allowedPages.includes(key);
    return acc;
  }, {});

  function renderProtectedPage(pageKey, element) {
    if (isAdmin || pagePermissions[pageKey]) {
      return element;
    }

    return <AccessDeniedPage pageKey={pageKey} allowedPageKeys={allowedPages} />;
  }

  return (
    <>
      <SessionBar email={session?.user?.email} isAdmin={isAdmin} onSignOut={handleSignOut} />
      <Routes>
        <Route path="/" element={renderProtectedPage('dashboard', <DashboardPage pagePermissions={pagePermissions} />)} />
        <Route path="/historico" element={renderProtectedPage('historico', <HistoricoPage pagePermissions={pagePermissions} />)} />
        <Route
          path="/indicadores-manutencao"
          element={renderProtectedPage('indicadores-manutencao', (
            <Suspense fallback={<main className="page-shell"><p>Carregando indicadores...</p></main>}>
              <MaintenanceMetricsDashboard />
            </Suspense>
          ))}
        />
        <Route path="/relatorio-turnos" element={renderProtectedPage('relatorio-turnos', <RelatorioPorTurnoPage />)} />
        <Route path="/historico-opcoes" element={renderProtectedPage('historico-opcoes', <HistoricoOpcoesPage />)} />
        <Route path="/filtro-datas" element={renderProtectedPage('historico-datas', <HistoricoDatasPage />)} />
        <Route path="/dashboard-turnos" element={renderProtectedPage('dashboard-turnos', <DashboardTurnosPage />)} />
        <Route path="/graficos-supervisao" element={renderProtectedPage('graficos-supervisao', <GraficosSupervisaoPage />)} />
        <Route
          path="/comparativo-supervisao-mensal"
          element={renderProtectedPage('comparativo-supervisao-mensal', (
            <Suspense fallback={<main className="page-shell"><p>Carregando comparativo...</p></main>}>
              <MonthlySupervisorComparisonPage />
            </Suspense>
          ))}
        />
        <Route
          path="/lubrificadores"
          element={renderProtectedPage('lubrificadores', (
            <Suspense fallback={<main className="page-shell"><p>Carregando...</p></main>}>
              <LubrificadoresPage pagePermissions={pagePermissions} />
            </Suspense>
          ))}
        />
        <Route
          path="/gestao-lubrificacao"
          element={renderProtectedPage('gestao-lubrificacao', (
            <Suspense fallback={<main className="page-shell"><p>Carregando...</p></main>}>
              <GestaoLubrificacaoPage pagePermissions={pagePermissions} />
            </Suspense>
          ))}
        />
        <Route
          path="/gestao-lubrificacao-graficos"
          element={renderProtectedPage('gestao-lubrificacao-graficos', (
            <Suspense fallback={<main className="page-shell"><p>Carregando graficos...</p></main>}>
              <GestaoLubrificacaoGraficosPage pagePermissions={pagePermissions} />
            </Suspense>
          ))}
        />
        <Route path="/agente-ia" element={renderProtectedPage('agente-ia', <AgenteIAPage />)} />
        <Route path="/admin-acessos" element={<AdminAccessPage isAdmin={isAdmin} />} />
        <Route path="/admin-auditoria" element={<AdminAuditoriaPage isAdmin={isAdmin} />} />
        <Route
          path="/exportacao-dados"
          element={(
            <Suspense fallback={<main className="page-shell"><p>Carregando...</p></main>}>
              <ExportacaoDadosPage isAdmin={isAdmin} />
            </Suspense>
          )}
        />
      </Routes>
    </>
  );
}
