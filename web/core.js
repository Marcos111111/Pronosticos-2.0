// --- CONFIGURACIÓN GLOBAL Y ESTADO ---
export const ARCHIVOS_LISTA = [
    "gomez.json", "magliano.json", "candelaria.json", "palloni.json",
    "arturo.json", "gral. levalle.json", "chañar.json", "serrano.json",
    "villa rossi.json", "elida.json"
];

export let charts = {};
export let rawData = null;
export let selectedModel = null;
export let fechaFiltro = "all";
export let seccionActual = "resumen";

export const TRADUCCION_DIAS = {
    'Mon': 'Lun', 'Tue': 'Mar', 'Wed': 'Mié', 'Thu': 'Jue', 'Fri': 'Vie', 'Sat': 'Sáb', 'Sun': 'Dom',
    'Monday': 'Lunes', 'Tuesday': 'Martes', 'Wednesday': 'Miércoles', 'Thursday': 'Jueves',
    'Friday': 'Viernes', 'Saturday': 'Sábado', 'Sunday': 'Domingo'
};

export const MODEL_COLORS = {
    'GFS': '#0212A5', 'OpenMeteo': '#FF5757', 'SMN_WRF': '#D6D306',
    'MET_Norway': '#00CC96', 'CONSENSO': '#60a5fa'
};

// --- CÁLCULO Y CLASIFICACIÓN OK (VIENTO EN m/s) ---
export function calcularSerieOK(puntos) {
    if (!Array.isArray(puntos) || !puntos.length) return [];
    const okSerie = [];

    for (let i = 0; i < puntos.length; i++) {
        const p = puntos[i];
        const temp = Number(p?.temp);
        const rocio = Number(p?.rocio);
        const hum = Number(p?.hum);
        const viento = Number(p?.viento);

        if ([temp, rocio, hum, viento].some(v => !Number.isFinite(v))) {
            okSerie.push(null);
            continue;
        }

        const delta = temp - rocio;
        const termHum = hum > 0 ? (1 / hum) * 50 : 0;

        const okPrev1 = i >= 1 && Number.isFinite(okSerie[i - 1]) ? okSerie[i - 1] : 0;
        const okPrev2 = i >= 2 && Number.isFinite(okSerie[i - 2]) ? okSerie[i - 2] : 0;

        const base = delta * 0.6 + viento * 0.2 + termHum + temp * 0.05;
        const ok = i === 0
            ? base / 0.85
            : base + okPrev1 * 0.1 + okPrev2 * 0.05;

        okSerie.push(Number.isFinite(ok) ? Number(ok.toFixed(2)) : null);
    }

    return okSerie;
}

export function clasificarOK(valor) {
    const v = Number(valor);
    if (valor === null || valor === undefined || !Number.isFinite(v)) return null;
    if (v >= 9 && v <= 11) return 'verde';
    if ((v >= 8 && v < 9) || (v > 11 && v <= 12)) return 'amarillo';
    return 'rojo';
}

// --- PLUGIN: FRANJAS HORARIAS EN EJE X ---
export const franjasRastrilladoPlugin = {
    id: 'franjasRastrillado',
    beforeDatasetsDraw(chart) {
        const estados = chart.options?.plugins?.franjasRastrillado?.estados;
        const area = chart.chartArea;
        const x = chart.scales?.x;
        if (!area || !x || !Array.isArray(estados) || !estados.length) return;

        const colores = {
            verde: 'rgba(34, 197, 94, 0.20)',
            optimo: 'rgba(34, 197, 94, 0.20)',
            amarillo: 'rgba(234, 179, 8, 0.20)',
            alerta: 'rgba(249, 115, 22, 0.18)',
            rojo: 'rgba(239, 68, 68, 0.16)'
        };

        const { ctx } = chart;
        ctx.save();
        let i = 0;
        while (i < estados.length) {
            const estado = estados[i];
            if (!estado || !colores[estado]) { i++; continue; }

            let j = i;
            while (j < estados.length && estados[j] === estado) j++;

            const left = Math.max(area.left, x.getPixelForValue(i - 0.5));
            const right = Math.min(area.right, x.getPixelForValue(j - 0.5));
            if (right > left) {
                ctx.fillStyle = colores[estado];
                ctx.fillRect(left, area.top, right - left, area.height);
            }
            i = j;
        }
        ctx.restore();
    }
};

// --- PLUGIN: DIBUJO DE LÍNEAS EN LAS MEDIANOCHES (00:00) ---
export const divisorDiasPlugin = {
    id: 'divisorDias',
    afterDraw: (chart) => {
        const area = chart.chartArea;
        const x = chart.scales?.x;
        if (!area || !x || !chart.data || !chart.data.labels) return;

        const esHorario = chart.data.labels.some(l => l && l.toString().includes(':'));
        if (!esHorario) return;

        const { ctx } = chart;
        ctx.save();
        ctx.strokeStyle = '#475569';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.5;

        chart.data.labels.forEach((label, index) => {
            if (!label) return;
            const match = label.toString().match(/\s+(\d{2}):/);
            if (match && match[1] === '00') {
                const xPos = x.getPixelForValue(index);
                if (xPos >= x.left && xPos <= x.right) {
                    ctx.beginPath();
                    ctx.moveTo(xPos, area.top);
                    ctx.lineTo(xPos, area.bottom);
                    ctx.stroke();
                }
            }
        });
        ctx.restore();
    }
};

export function aplicarConfiguracionGlobalChart() {
    Chart.defaults.plugins.tooltip.position = 'nearest';
    Chart.defaults.plugins.tooltip.backgroundColor = '#1e293b';
    Chart.defaults.plugins.tooltip.titleColor = '#60a5fa';
    Chart.defaults.plugins.tooltip.bodyColor = '#f1f5f9';
    Chart.defaults.plugins.tooltip.borderColor = '#334155';
    Chart.defaults.plugins.tooltip.borderWidth = 1;
    Chart.defaults.plugins.tooltip.padding = 10;

    Chart.defaults.plugins.tooltip.callbacks.title = function(context) {
        if (!context || !context[0]) return '';

        let rawValue = context[0].label;
        if (typeof rawValue !== 'string' && rawValue != null) {
            rawValue = String(rawValue);
        }
        if (!rawValue && context[0].raw && context[0].raw.x) {
            rawValue = String(context[0].raw.x);
        }

        if (!rawValue) return '';
        if (!rawValue.includes('-') || !rawValue.includes(':')) {
            return rawValue;
        }

        const parts = rawValue.split(' ');
        if (parts.length < 2) return rawValue;

        const fecha = parts[0];
        const horaCorta = parts[1].substring(0, 5);

        const d = new Date(fecha + "T12:00:00");
        const diasSemanas = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        if (isNaN(d.getTime())) return rawValue;

        return `${diasSemanas[d.getDay()]} ${d.getDate()} - ${horaCorta} hs`;
    };

    Chart.register(divisorDiasPlugin, franjasRastrilladoPlugin);
}

export function formatearTextoEnEspañol(texto) {
    if (!texto) return '';
    let str = texto.toString();
    Object.keys(TRADUCCION_DIAS).forEach(diaIngles => {
        const regex = new RegExp(`\\b${diaIngles}\\b`, 'g');
        str = str.replace(regex, TRADUCCION_DIAS[diaIngles]);
    });
    return str;
}

export const ClimaFormatter = {
    aHoraMinuto(fechaStr) {
        if (!fechaStr) return '';
        const fecha = new Date(fechaStr.replace(' ', 'T'));
        const horas = String(fecha.getHours()).padStart(2, '0');
        return `${horas}:00`;
    },
    aDiaCorto(fechaStr) {
        if (!fechaStr) return '';
        const fecha = new Date(fechaStr.replace(' ', 'T'));
        const dias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        return `${dias[fecha.getDay()]} ${fecha.getDate()}`;
    },
    obtenerHoraPura(label) {
        if (label && label.includes(':')) {
            return parseInt(label.split(':')[0], 10);
        }
        return null;
    }
};

// --- CONFIGURACIÓN DINÁMICA DEL EJE X ---
export function getDynamicXConfig(isFiltered) {
    const esHoraVisible = (hora, puntosEnPantalla) => {
        if (isFiltered) return hora % 3 === 0;
        if (hora === 0) return true;
        if (puntosEnPantalla > 120) return false;
        if (puntosEnPantalla > 48) return hora === 12;
        if (puntosEnPantalla > 24) return hora % 6 === 0;
        return hora % 3 === 0;
    };

    return {
        grid: {
            display: true,
            drawOnChartArea: true,
            borderDash: [4, 4],
            color: function(context) {
                const scale = context.scale;
                const tick = context.tick;
                if (!scale || !tick) return 'rgba(255, 255, 255, 0.03)';

                const labels = context.chart?.data?.labels;
                const labelActual = labels?.[tick.value];
                if (typeof labelActual !== 'string' || !labelActual.includes(' ')) {
                    return 'rgba(255, 255, 255, 0.03)';
                }

                const hora = parseInt(labelActual.split(' ')[1].split(':')[0], 10);
                if (hora === 0) return 'rgba(255, 255, 255, 0.03)';
                if (hora % 3 === 0) return 'rgba(255, 255, 255, 0.20)';
                return 'rgba(255, 255, 255, 0.03)';
            }
        },
        ticks: {
            maxRotation: 0,
            minRotation: 0,
            autoSkip: false,
            color: '#94a3b8',
            font: { size: 10, weight: '600' },
            callback: function(val) {
                const rawLabel = this.getLabelForValue(val);
                const label = typeof rawLabel === 'string' ? rawLabel : (rawLabel != null ? String(rawLabel) : '');
                if (!label || !label.includes(' ')) return '';

                const [fechaStr, horaStr] = label.split(' ');
                const hora = parseInt(horaStr.split(':')[0], 10);
                const diasSemanas = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

                if (hora === 0) {
                    const dt = new Date(fechaStr + "T12:00:00");
                    return `${diasSemanas[dt.getDay()]} ${dt.getDate()}`;
                }

                const minVisible = this.chart.scales.x.min;
                const maxVisible = this.chart.scales.x.max;
                const puntosEnPantalla = maxVisible - minVisible;

                if (esHoraVisible(hora, puntosEnPantalla)) {
                    return `${hora}:00`;
                }
                return '';
            }
        }
    };
}

export const zoomOptions = {
    pan: { enabled: true, mode: 'x' },
    zoom: {
        wheel: { enabled: true },
        pinch: { enabled: true },
        mode: 'x'
    }
};

function crearOpcionesChart(id) {
    const isDiario = id === 'chart-diario';
    return {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
            x: {
                type: 'category',
                offset: isDiario,
                grid: getDynamicXConfig(false).grid,
                ticks: getDynamicXConfig(false).ticks
            },
            y: {
                grid: { display: true, color: 'rgba(255, 255, 255, 0.08)' },
                ticks: { color: '#64748b', font: { size: 10 } }
            }
        },
        plugins: {
            legend: { display: false },
            zoom: {
                pan: { enabled: true, mode: 'x' },
                zoom: { wheel: { enabled: true }, pinch: { enabled: true }, mode: 'x' }
            },
            divisorDias: { enabled: true },
            franjasRastrillado: { estados: [] },
            tooltip: {
                filter: function(tooltipItem) {
                    if (id === 'chart-delta') {
                        const label = tooltipItem.dataset?.label || '';
                        return label.toLowerCase().includes('delta');
                    }
                    return true;
                }
            }
        }
    };
}

function aplicarXConfigSinRecursión(chart, configDinamica) {
    if (!chart?.options?.scales?.x) return;
    chart.options.scales.x.grid = configDinamica.grid;
    chart.options.scales.x.ticks = configDinamica.ticks;
}

function obtenerModelosDisponibles() {
    if (!rawData?.horario) return [];
    const modelos = Object.keys(rawData.horario).filter(m => m !== 'CONSENSO');
    return modelos.length ? modelos : Object.keys(rawData.horario);
}

// --- CORE LOGIC FUNCTIONS ---
export async function inicializarApp() {
    aplicarConfiguracionGlobalChart();

    const selectLote = document.getElementById('selector-lote');
    const infoLotes = await Promise.all(ARCHIVOS_LISTA.map(async f => {
        try {
            const r = await fetch(`data/${f}`);
            const j = await r.json();
            return { file: f, nombre: j.metadata.lote };
        } catch (e) { return null; }
    }));

    infoLotes.filter(l => l).forEach(l => {
        const opt = document.createElement('option');
        opt.value = l.file;
        opt.textContent = l.nombre;
        selectLote.appendChild(opt);
    });

    const ctxs = ['chart-diario', 'chart-horario', 'chart-temp-rocio', 'chart-delta', 'chart-humedad', 'chart-viento', 'chart-ok'];
    ctxs.forEach(id => {
        const canvas = document.getElementById(id);
        if (!canvas) return;

        const key = id.replace('chart-', '').replace('-rocio', '');
        const type = (id === 'chart-diario' || id === 'chart-horario') ? 'bar' : 'line';

        charts[key] = new Chart(canvas, {
            type,
            data: { labels: [], datasets: [] },
            options: crearOpcionesChart(id)
        });
    });

    if (selectLote.value) cambiarLote(selectLote.value);
}

export async function cambiarLote(archivo) {
    const res = await fetch(`data/${archivo}`);
    rawData = await res.json();
    poblarSelectorFechas();
    actualizarPantalla();
}

function obtenerPuntosFiltrados(listaPuntos) {
    if (!Array.isArray(listaPuntos) || listaPuntos.length === 0) return [];

    if (fechaFiltro === "all") {
        return listaPuntos;
    } else if (fechaFiltro === "2" || fechaFiltro === "3") {
        const cantidadDias = parseInt(fechaFiltro, 10);
        const fechasUnicas = [...new Set(listaPuntos.map(p => String(p.x).split(' ')[0]))];
        const diasSeleccionados = fechasUnicas.slice(0, cantidadDias);
        return listaPuntos.filter(p => diasSeleccionados.includes(String(p.x).split(' ')[0]));
    } else {
        return listaPuntos.filter(p => String(p.x).startsWith(fechaFiltro));
    }
}

export function poblarSelectorFechas() {
    const select = document.getElementById('selector-fecha');
    if (!select || !rawData?.horario) return;

    select.innerHTML = `
        <option value="all">Próximos 7 días</option>
        <option value="2">Próximos 2 días</option>
        <option value="3">Próximos 3 días</option>
    `;

    const mKey = Object.keys(rawData.horario)[0];
    const diasUnicos = [...new Set(rawData.horario[mKey].map(p => String(p.x).split(' ')[0]))];

    diasUnicos.forEach(f => {
        const d = new Date(f + "T12:00:00");
        const dias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        const opt = document.createElement('option');
        opt.value = f;
        opt.innerText = `${dias[d.getDay()]} ${d.getDate()}`;
        select.appendChild(opt);
    });
}

export function actualizarPantalla() {
    const esResumen = seccionActual === 'resumen';
    const esAire = seccionActual === 'aire';
    const esOk = seccionActual === 'prueba';

    const secResumen = document.getElementById('sec-resumen');
    const secAire = document.getElementById('sec-aire');
    const secOk = document.getElementById('sec-ok');
    const modelSelector = document.getElementById('model-selector-container');

    if (secResumen) secResumen.style.display = esResumen ? 'grid' : 'none';
    if (secAire) {
        secAire.classList.toggle('hidden', !esAire);
        secAire.style.display = esAire ? 'block' : 'none';
    }
    if (secOk) {
        secOk.classList.toggle('hidden', !esOk);
        secOk.style.display = esOk ? 'block' : 'none';
    }

    if (esResumen) {
        renderizarResumen();
    } else if (esAire) {
        const modelos = obtenerModelosDisponibles();
        if (!selectedModel || !rawData?.horario?.[selectedModel]) {
            selectedModel = modelos.includes('OpenMeteo') ? 'OpenMeteo' : modelos[0];
        }
        if (modelSelector) modelSelector.style.display = 'flex';
        generarSelectorModelos('model-selector-container');
        renderizarClima();
    } else if (esOk) {
        const modelos = obtenerModelosDisponibles();
        if (!selectedModel || !rawData?.horario?.[selectedModel]) {
            selectedModel = modelos.includes('OpenMeteo') ? 'OpenMeteo' : modelos[0];
        }
        generarSelectorModelos('ok-model-selector-container');
        renderizarOK();
    }

    document.getElementById('footer-sync').innerText = `Sync: ${rawData.metadata.actualizado} | Lote: ${rawData.metadata.lote}`;
}

export function renderizarResumen() {
    charts.diario.data.labels = rawData.diario.labels.map(l => formatearTextoEnEspañol(l));
    charts.diario.data.datasets = [{
        label: 'Lluvia (mm)',
        data: rawData.diario.data,
        backgroundColor: '#3b82f6',
        borderRadius: 5
    }];

    charts.diario.options.scales.x = {
        type: 'category',
        ticks: { color: '#94a3b8', maxRotation: 0, minRotation: 0, autoSkip: true }
    };

    charts.diario.options.plugins.tooltip.callbacks = {
        title: function(context) {
            if (!context || !context[0]) return '';
            return context[0].label || '';
        }
    };

    charts.diario.update();

    const modelos = Object.keys(rawData.horario).filter(m => m !== 'CONSENSO');
    const dRef = obtenerPuntosFiltrados(rawData.horario['OpenMeteo'] || rawData.horario[modelos[0]]);

    charts.horario.data.labels = dRef.map(p => String(p.x));
    charts.horario.data.datasets = modelos.map(m => {
        const datosBrutos = obtenerPuntosFiltrados(rawData.horario[m]);
        return {
            type: 'bar',
            label: m,
            backgroundColor: MODEL_COLORS[m],
            borderRadius: 2,
            data: dRef.map(ref => {
                const punto = datosBrutos.find(p => p.x === ref.x);
                return punto ? punto.y : 0;
            })
        };
    });

    const configXResumen = getDynamicXConfig(fechaFiltro !== "all" && fechaFiltro !== "2" && fechaFiltro !== "3");
    if (fechaFiltro === "2" || fechaFiltro === "3") {
        configXResumen.ticks.callback = function(val) {
            const rawLabel = this.getLabelForValue(val);
            const label = typeof rawLabel === 'string' ? rawLabel : (rawLabel != null ? String(rawLabel) : '');
            if (!label || !label.includes(' ')) return '';

            const [fechaStr, horaStr] = label.split(' ');
            const hora = parseInt(horaStr.split(':')[0], 10);
            if (hora === 0) {
                const dt = new Date(fechaStr + "T12:00:00");
                const dias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
                return `${dias[dt.getDay()]} ${dt.getDate()}`;
            }
            if (hora === 12) return '12:00';
            return '';
        };
    }

    charts.horario.options.scales.x.offset = true;
    charts.horario.options.scales.x.grid = { ...configXResumen.grid, offset: true };
    charts.horario.options.scales.x.ticks = configXResumen.ticks;
    charts.horario.options.scales.y.stacked = false;

    charts.horario.update();
    actualizarKPIs(dRef);
}

export function renderizarClima() {
    const d = obtenerPuntosFiltrados(rawData.horario[selectedModel]);

    const datasetBase = (label, data, color, fill = false) => ({
        label, data, borderColor: color, backgroundColor: color + '22', fill, tension: 0.2, pointRadius: 0
    });

    const esVistaDetallada = fechaFiltro !== "all" && fechaFiltro !== "2" && fechaFiltro !== "3";
    const configDinamica = getDynamicXConfig(esVistaDetallada);

    ['temp', 'delta', 'humedad', 'viento'].forEach(key => {
        const chart = charts[key];
        if (!chart) return;

        chart.data.labels = d.map(p => String(p.x));

        if (key === 'temp') {
            chart.data.datasets = [
                datasetBase('Temp', d.map(p => p.temp), '#ef4444'),
                datasetBase('Rocío', d.map(p => p.rocio), '#06b6d4')
            ];
        } else if (key === 'delta') {
            chart.data.datasets = [
                datasetBase('Delta', d.map(p => Number((p.temp - p.rocio).toFixed(1))), '#f472b6', true),
                { ...datasetBase('Umbral Mín (8)', Array(d.length).fill(8), '#eab30866'), borderDash: [8, 1] },
                { ...datasetBase('Umbral Máx (12)', Array(d.length).fill(12), '#eab30866'), borderDash: [8, 1] },
                { ...datasetBase('Óptimo Mín (9)', Array(d.length).fill(9), '#22c55e66'), borderDash: [8, 1] },
                { ...datasetBase('Óptimo Máx (11)', Array(d.length).fill(11), '#22c55e66'), borderDash: [8, 1] }
            ];
        } else if (key === 'humedad') {
            chart.data.datasets = [datasetBase('Hum %', d.map(p => p.hum), '#10b981')];
        } else if (key === 'viento') {
            chart.data.datasets = [datasetBase('Viento m/s', d.map(p => p.viento), '#8b5cf6')];
        }

        aplicarXConfigSinRecursión(chart, configDinamica);
        chart.update();
    });

    actualizarKPIs(d);
}

export function renderizarOK() {
    const chart = charts.ok;
    if (!chart || !rawData?.horario) return;

    const modelos = obtenerModelosDisponibles();
    const modeloActivo = (selectedModel && rawData.horario[selectedModel])
        ? selectedModel
        : modelos[0];

    const d = obtenerPuntosFiltrados(rawData.horario[modeloActivo]);
    const valoresOK = calcularSerieOK(d);
    const estados = valoresOK.map(v => clasificarOK(v));

    const esVistaDetallada = fechaFiltro !== "all" && fechaFiltro !== "2" && fechaFiltro !== "3";
    const configDinamica = getDynamicXConfig(esVistaDetallada);
    const colorModelo = MODEL_COLORS[modeloActivo] || '#f8fafc';

    chart.data.labels = d.map(p => String(p.x));
    chart.data.datasets = [{
        label: `OK (${modeloActivo})`,
        data: valoresOK,
        borderColor: colorModelo,
        backgroundColor: colorModelo + '22',
        fill: false,
        tension: 0.25,
        pointRadius: 1.5,
        borderWidth: 2
    }];

    aplicarXConfigSinRecursión(chart, configDinamica);

    if (!chart.options.plugins.franjasRastrillado) {
        chart.options.plugins.franjasRastrillado = {};
    }
    chart.options.plugins.franjasRastrillado.estados = estados;

    chart.update();

    requestAnimationFrame(() => {
        if (charts.ok) charts.ok.resize();
    });

    actualizarKPIs(d);
}

export function actualizarKPIs(datos) {
    if (!datos || !datos.length) return;
    const temps = datos.map(p => p.temp).filter(v => v !== undefined);
    const vientos = datos.map(p => p.viento).filter(v => v !== undefined);
    const hums = datos.map(p => p.hum).filter(v => v !== undefined);
    const deltas = datos.map(p => p.temp - p.rocio).filter(v => !isNaN(v));

    document.getElementById('kpi-temp-max').innerText = temps.length ? Math.max(...temps).toFixed(1) : '--';
    document.getElementById('kpi-temp-min').innerText = temps.length ? Math.min(...temps).toFixed(1) : '--';
    document.getElementById('kpi-hum-max').innerText = hums.length ? Math.max(...hums).toFixed(0) : '--';
    document.getElementById('kpi-viento-max').innerText = vientos.length ? Math.max(...vientos).toFixed(1) : '--';
    document.getElementById('kpi-delta-min').innerText = deltas.length ? Math.min(...deltas).toFixed(1) : '--';
}

export function generarSelectorModelos(containerId = 'model-selector-container') {
    const container = document.getElementById(containerId);
    if (!container || !rawData?.horario) return;
    container.innerHTML = '';
    obtenerModelosDisponibles().forEach(m => {
        const btn = document.createElement('button');
        btn.innerText = m;
        btn.className = `btn-model ${m === selectedModel ? 'btn-model-active' : ''}`;
        btn.style.borderLeft = `4px solid ${MODEL_COLORS[m]}`;
        btn.onclick = () => { selectedModel = m; actualizarPantalla(); };
        container.appendChild(btn);
    });
}

export function filtrarPorFecha(val) {
    fechaFiltro = val;
    actualizarPantalla();
    setTimeout(resetAllZooms, 50);
}

export function verSeccion(sec) {
    seccionActual = sec;
    ['resumen', 'aire', 'prueba'].forEach(t => {
        const el = document.getElementById(`tab-${t}`);
        if (el) {
            el.className = t === sec
                ? 'btn-tab btn-active flex-1 px-4 py-3 rounded-xl text-[10px] font-800 uppercase tracking-widest'
                : 'btn-tab bg-slate-800 text-slate-500 flex-1 px-4 py-3 rounded-xl text-[10px] font-800 uppercase tracking-widest';
        }
    });
    actualizarPantalla();
}

export function resetAllZooms() {
    Object.values(charts).forEach(c => { if (c.resetZoom) c.resetZoom(); });
}
