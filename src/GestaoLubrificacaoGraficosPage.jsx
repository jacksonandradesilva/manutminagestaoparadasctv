import { useEffect, useMemo, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { fetchLubrificacoes } from './store';

const EMPTY_FILTERS = {
  ano: '',
  painelLavra: '',
  equipamento: '',
  nomeLubrificador: '',
  categoriaOleo: ''
};

const MONTH_NAMES_SHORT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'
];

function pad2(value) {
  return String(value).padStart(2, '0');
}

function isHidraulico(item) {
  return String(item?.tipoOleo || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .includes('hidraul');
}

function getHoras(item) {
  const inicio = new Date(item?.inicio);
  const fim = new Date(item?.fim);
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime())) {
    return 0;
  }
  return Math.max(0, (fim - inicio) / 3600000);
}

function formatHoras(horas) {
  const minutos = Math.round((Number(horas) || 0) * 60);
  return `${Math.floor(minutos / 60)}h ${pad2(minutos % 60)}min`;
}

function formatNumero(value) {
  return (Number(value) || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  });
}

function formatMonthLabel(monthKey) {
  const [year, month] = monthKey.split('-');
  const monthIndex = Number(month) - 1;
  const monthName = MONTH_NAMES_SHORT[monthIndex] || month;
  return `${monthName}/${year}`;
}

export default function GestaoLubrificacaoGraficosPage({ pagePermissions = {} }) {
  const [registros, setRegistros] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function carregar() {
    setLoading(true);
    try {
      const dados = await fetchLubrificacoes({ incluirOcultos: true });
      setRegistros(Array.isArray(dados) ? dados : []);
      setError('');
    } catch (err) {
      setError(err?.message || 'Falha ao carregar registros de lubrificacao.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  function updateFilter(field, value) {
    setFilters((prev) => ({ ...prev, [field]: value }));
  }

  const anos = useMemo(() => {
    const set = new Set();
    registros.forEach((item) => {
      const d = new Date(item.inicio);
      if (!Number.isNaN(d.getTime())) {
        set.add(String(d.getFullYear()));
      }
    });
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [registros]);

  const paineis = useMemo(
    () => [...new Set(registros.map((r) => r.painelLavra).filter(Boolean))].sort(),
    [registros]
  );

  const equipamentos = useMemo(
    () => [...new Set(registros.map((r) => r.equipamento).filter(Boolean))].sort(),
    [registros]
  );

  const lubrificadores = useMemo(
    () => [...new Set(registros.map((r) => r.nomeLubrificador).filter(Boolean))].sort(),
    [registros]
  );

  const filtrados = useMemo(() => {
    return registros.filter((item) => {
      const d = new Date(item.inicio);
      if (Number.isNaN(d.getTime())) return false;

      if (filters.ano && String(d.getFullYear()) !== filters.ano) return false;
      if (filters.painelLavra && item.painelLavra !== filters.painelLavra) return false;
      if (filters.equipamento && item.equipamento !== filters.equipamento) return false;
      if (filters.nomeLubrificador && item.nomeLubrificador !== filters.nomeLubrificador) return false;

      if (filters.categoriaOleo === 'hidraulico' && !isHidraulico(item)) return false;
      if (filters.categoriaOleo === 'lubrificante' && isHidraulico(item)) return false;

      return true;
    });
  }, [registros, filters]);

  const dadosMensais = useMemo(() => {
    const map = new Map();

    filtrados.forEach((item) => {
      const d = new Date(item.inicio);
      const key = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
      const atual = map.get(key) || {
        monthKey: key,
        mes: formatMonthLabel(key),
        registros: 0,
        hidraulico: 0,
        lubrificante: 0,
        totalLitros: 0,
        horas: 0
      };

      const litros = Number(item.litros) || 0;
      const horas = getHoras(item);

      atual.registros += 1;
      atual.totalLitros += litros;
      atual.horas += horas;
      if (isHidraulico(item)) {
        atual.hidraulico += litros;
      } else {
        atual.lubrificante += litros;
      }

      map.set(key, atual);
    });

    return [...map.values()]
      .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
      .map((item) => ({
        ...item,
        hidraulico: Number(item.hidraulico.toFixed(1)),
        lubrificante: Number(item.lubrificante.toFixed(1)),
        totalLitros: Number(item.totalLitros.toFixed(1)),
        horas: Number(item.horas.toFixed(2))
      }));
  }, [filtrados]);

  const totais = useMemo(() => {
    return dadosMensais.reduce(
      (acc, item) => ({
        registros: acc.registros + item.registros,
        hidraulico: acc.hidraulico + item.hidraulico,
        lubrificante: acc.lubrificante + item.lubrificante,
        litros: acc.litros + item.totalLitros,
        horas: acc.horas + item.horas
      }),
      { registros: 0, hidraulico: 0, lubrificante: 0, litros: 0, horas: 0 }
    );
  }, [dadosMensais]);

  const rankingEquipamentos = useMemo(() => {
    const map = new Map();
    filtrados.forEach((item) => {
      const nome = item.equipamento || 'Nao informado';
      const atual = map.get(nome) || { nome, litros: 0, horas: 0, registros: 0 };
      atual.litros += Number(item.litros) || 0;
      atual.horas += getHoras(item);
      atual.registros += 1;
      map.set(nome, atual);
    });
    return [...map.values()].sort((a, b) => b.litros - a.litros).slice(0, 10);
  }, [filtrados]);

  const rankingLubrificadores = useMemo(() => {
    const map = new Map();
    filtrados.forEach((item) => {
      const nome = item.nomeLubrificador || 'Nao informado';
      const atual = map.get(nome) || { nome, litros: 0, horas: 0, registros: 0 };
      atual.litros += Number(item.litros) || 0;
      atual.horas += getHoras(item);
      atual.registros += 1;
      map.set(nome, atual);
    });
    return [...map.values()].sort((a, b) => b.litros - a.litros).slice(0, 10);
  }, [filtrados]);

  const maxEquipLitros = rankingEquipamentos[0]?.litros || 0;
  const maxLubLitros = rankingLubrificadores[0]?.litros || 0;

  return (
    <main className="page-shell">
      <header className="page-header">
        <div>
          <h1>Graficos Mensais - Gestao de Lubrificacao</h1>
          <p className="maintenance-dashboard-subtitle">
            Evolucao mensal de consumo de oleo, horas e registros dos lubrificadores
          </p>
        </div>
        <img className="page-header-logo" src="/img/logo-header (1).png" alt="Logo" />
      </header>

      <div className="page-actions">
        <NavLink to="/" end className="btn-link">Voltar ao painel</NavLink>
        {pagePermissions['gestao-lubrificacao'] && (
          <NavLink to="/gestao-lubrificacao" className="btn-link">Gestao de Lubrificacao</NavLink>
        )}
        {pagePermissions.lubrificadores && (
          <NavLink to="/lubrificadores" className="btn-link">Controle de Lubrificadores</NavLink>
        )}
        <button type="button" className="btn secundario" onClick={carregar} disabled={loading}>
          Atualizar
        </button>
      </div>

      <div className="filter-bar date-filter-bar">
        <div className="form-field">
          <label htmlFor="glg-ano">Ano</label>
          <select id="glg-ano" value={filters.ano} onChange={(e) => updateFilter('ano', e.target.value)}>
            <option value="">Todos</option>
            {anos.map((ano) => <option key={ano} value={ano}>{ano}</option>)}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="glg-painel">Painel de lavra</label>
          <select id="glg-painel" value={filters.painelLavra} onChange={(e) => updateFilter('painelLavra', e.target.value)}>
            <option value="">Todos</option>
            {paineis.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="glg-equip">Equipamento</label>
          <select id="glg-equip" value={filters.equipamento} onChange={(e) => updateFilter('equipamento', e.target.value)}>
            <option value="">Todos</option>
            {equipamentos.map((eq) => <option key={eq} value={eq}>{eq}</option>)}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="glg-lub">Lubrificador</label>
          <select id="glg-lub" value={filters.nomeLubrificador} onChange={(e) => updateFilter('nomeLubrificador', e.target.value)}>
            <option value="">Todos</option>
            {lubrificadores.map((lub) => <option key={lub} value={lub}>{lub}</option>)}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="glg-tipo">Categoria de oleo</label>
          <select id="glg-tipo" value={filters.categoriaOleo} onChange={(e) => updateFilter('categoriaOleo', e.target.value)}>
            <option value="">Todos</option>
            <option value="hidraulico">Hidraulico</option>
            <option value="lubrificante">Lubrificante</option>
          </select>
        </div>
        <button className="btn perigo" type="button" onClick={() => setFilters(EMPTY_FILTERS)}>
          Limpar filtros
        </button>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {loading && <div className="alert alert-info">Carregando dados de lubrificacao...</div>}

      {!loading && !error && (
        <>
          <section className="summary-cards" aria-label="Resumo da lubrificacao">
            <article className="card">
              <span>Meses com registros</span>
              <strong>{dadosMensais.length}</strong>
            </article>
            <article className="card">
              <span>Registros</span>
              <strong>{totais.registros}</strong>
            </article>
            <article className="card">
              <span>Total de oleo</span>
              <strong>{formatNumero(totais.litros)} L</strong>
            </article>
            <article className="card">
              <span>Total hidraulico</span>
              <strong>{formatNumero(totais.hidraulico)} L</strong>
            </article>
            <article className="card">
              <span>Total lubrificante</span>
              <strong>{formatNumero(totais.lubrificante)} L</strong>
            </article>
            <article className="card">
              <span>Total de horas</span>
              <strong>{formatHoras(totais.horas)}</strong>
            </article>
          </section>

          <section className="supervisor-chart" aria-labelledby="lub-litros-mes-title">
            <div className="supervisor-chart-heading">
              <div>
                <h2 id="lub-litros-mes-title">Consumo mensal de oleo (Litros)</h2>
                <p>Comparacao mensal entre oleo hidraulico e oleo lubrificante</p>
              </div>
              <span className="supervisor-chart-total">Total {formatNumero(totais.litros)} L</span>
            </div>

            {dadosMensais.length > 0 ? (
              <div style={{ width: '100%', height: 340 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dadosMensais} margin={{ top: 12, right: 20, left: 8, bottom: 8 }}>
                    <CartesianGrid stroke="var(--border-light)" strokeDasharray="3 3" />
                    <XAxis dataKey="mes" stroke="var(--text-secondary)" />
                    <YAxis width={68} tickFormatter={(v) => `${formatNumero(v)} L`} stroke="var(--text-secondary)" />
                    <Tooltip
                      formatter={(value, name) => [`${formatNumero(value)} L`, name]}
                    />
                    <Legend />
                    <Bar dataKey="hidraulico" name="Hidraulico (L)" stackId="oleo" fill="#0284c7" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="lubrificante" name="Lubrificante (L)" stackId="oleo" fill="#16a34a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="empty-state">Nenhum registro de lubrificacao encontrado para os filtros selecionados.</div>
            )}
          </section>

          <section className="supervisor-chart" aria-labelledby="lub-horas-mes-title">
            <div className="supervisor-chart-heading">
              <div>
                <h2 id="lub-horas-mes-title">Horas de lubrificacao e registros por mes</h2>
                <p>Tempo total aplicado e quantidade de atendimentos realizados em cada mes</p>
              </div>
              <span className="supervisor-chart-total">{formatHoras(totais.horas)}</span>
            </div>

            {dadosMensais.length > 0 ? (
              <div style={{ width: '100%', height: 340 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={dadosMensais} margin={{ top: 12, right: 20, left: 8, bottom: 8 }}>
                    <CartesianGrid stroke="var(--border-light)" strokeDasharray="3 3" />
                    <XAxis dataKey="mes" stroke="var(--text-secondary)" />
                    <YAxis
                      yAxisId="horas"
                      width={64}
                      tickFormatter={(v) => `${formatNumero(v)} h`}
                      stroke="var(--text-secondary)"
                    />
                    <YAxis
                      yAxisId="registros"
                      orientation="right"
                      width={48}
                      allowDecimals={false}
                      stroke="var(--text-secondary)"
                    />
                    <Tooltip
                      formatter={(value, name) => (
                        name === 'Horas' ? [formatHoras(value), name] : [value, name]
                      )}
                    />
                    <Legend />
                    <Bar yAxisId="horas" dataKey="horas" name="Horas" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    <Line
                      yAxisId="registros"
                      type="monotone"
                      dataKey="registros"
                      name="Registros"
                      stroke="#ea580c"
                      strokeWidth={3}
                      dot={{ r: 4 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="empty-state">Nenhum registro de lubrificacao encontrado para os filtros selecionados.</div>
            )}
          </section>

          <section className="supervisor-chart" aria-labelledby="lub-ranking-equip-title">
            <div className="supervisor-chart-heading">
              <div>
                <h2 id="lub-ranking-equip-title">Top 10 equipamentos por consumo de oleo</h2>
                <p>Volume total, horas e quantidade de registros no periodo filtrado</p>
              </div>
              <span className="supervisor-chart-total">{rankingEquipamentos.length} equipamentos</span>
            </div>

            {rankingEquipamentos.length > 0 ? (
              <div className="supervisor-chart-list">
                {rankingEquipamentos.map((item) => (
                  <div className="supervisor-chart-row" key={item.nome}>
                    <span className="supervisor-chart-name">{item.nome}</span>
                    <div
                      className="supervisor-chart-track"
                      role="img"
                      aria-label={`${item.nome}: ${formatNumero(item.litros)} litros em ${item.registros} registros`}
                    >
                      <div
                        className="supervisor-chart-bar"
                        style={{ width: `${maxEquipLitros ? (item.litros / maxEquipLitros) * 100 : 0}%` }}
                      />
                    </div>
                    <strong className="supervisor-chart-value">{formatNumero(item.litros)} L</strong>
                    <span className="supervisor-chart-count">{item.registros} reg. ({formatHoras(item.horas)})</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">Nenhum equipamento encontrado para os filtros selecionados.</div>
            )}
          </section>

          <section className="supervisor-chart" aria-labelledby="lub-ranking-lub-title">
            <div className="supervisor-chart-heading">
              <div>
                <h2 id="lub-ranking-lub-title">Top 10 lubrificadores por volume aplicado</h2>
                <p>Consumo total, horas e quantidade de atendimentos no periodo filtrado</p>
              </div>
              <span className="supervisor-chart-total">{rankingLubrificadores.length} lubrificadores</span>
            </div>

            {rankingLubrificadores.length > 0 ? (
              <div className="supervisor-chart-list">
                {rankingLubrificadores.map((item) => (
                  <div className="supervisor-chart-row" key={item.nome}>
                    <span className="supervisor-chart-name">{item.nome}</span>
                    <div
                      className="supervisor-chart-track"
                      role="img"
                      aria-label={`${item.nome}: ${formatNumero(item.litros)} litros em ${item.registros} registros`}
                    >
                      <div
                        className="supervisor-chart-bar"
                        style={{ width: `${maxLubLitros ? (item.litros / maxLubLitros) * 100 : 0}%` }}
                      />
                    </div>
                    <strong className="supervisor-chart-value">{formatNumero(item.litros)} L</strong>
                    <span className="supervisor-chart-count">{item.registros} reg. ({formatHoras(item.horas)})</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">Nenhum lubrificador encontrado para os filtros selecionados.</div>
            )}
          </section>

          <h2>Resumo mensal detalhado</h2>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Mes</th>
                  <th>Registros</th>
                  <th>Hidraulico (L)</th>
                  <th>Lubrificante (L)</th>
                  <th>Total oleo (L)</th>
                  <th>Horas</th>
                  <th>Media L/registro</th>
                </tr>
              </thead>
              <tbody>
                {dadosMensais.length === 0 && (
                  <tr><td colSpan="7">Nenhum registro para os filtros selecionados.</td></tr>
                )}
                {dadosMensais.map((item) => (
                  <tr key={item.monthKey}>
                    <td data-label="Mes">{item.mes}</td>
                    <td data-label="Registros">{item.registros}</td>
                    <td data-label="Hidraulico (L)">{formatNumero(item.hidraulico)}</td>
                    <td data-label="Lubrificante (L)">{formatNumero(item.lubrificante)}</td>
                    <td data-label="Total oleo (L)">{formatNumero(item.totalLitros)}</td>
                    <td data-label="Horas">{formatHoras(item.horas)}</td>
                    <td data-label="Media L/registro">
                      {formatNumero(item.registros > 0 ? item.totalLitros / item.registros : 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}

