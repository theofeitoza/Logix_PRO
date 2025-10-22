document.addEventListener('DOMContentLoaded', function () {
    const API_URL = '/api';
    const socket = io();

    socket.on('kpis_updated', data => updateKpiCards(data));

    async function fetchDashboardData() {
        try {
            const response = await fetch(`${API_URL}/analises/kpis`);
            const data = await response.json();
            updateKpiCards(data.dashboard_kpis);
            if (window.ordersChartInstance) window.ordersChartInstance.destroy();
            updateOrdersChart(document.getElementById('ordersChart'), data.pedidos_ultimos_30_dias);
        } catch (error) { showToast('Falha ao carregar dados do dashboard.', 'error'); }
    }
    
    async function fetchAlerts() {
        try {
            const response = await fetch(`${API_URL}/alertas`);
            const alertas = await response.json();
            const tbody = document.getElementById('alertas-table-body');
            tbody.innerHTML = '';
            const notificationCount = document.getElementById('notification-count');
            if (notificationCount) notificationCount.textContent = alertas.length;
            const kpiAlerts = document.getElementById('kpi-alertas-criticos');
            if (kpiAlerts) kpiAlerts.textContent = alertas.length;
            
            if (alertas.length === 0) {
                tbody.innerHTML = '<tr><td colspan="3">Nenhum alerta ativo.</td></tr>';
            } else {
                alertas.slice(0, 5).forEach(alerta => { // Mostra apenas os 5 mais recentes
                    tbody.innerHTML += `
                        <tr>
                            <td><span class="status ${alerta.tipo === 'Estoque Baixo' ? 'warning' : 'info'}">${alerta.tipo}</span></td>
                            <td>${alerta.mensagem}</td>
                            <td><button class="btn-secondary resolver-alerta-btn" data-id="${alerta.id}">Resolver</button></td>
                        </tr>
                    `;
                });
                document.querySelectorAll('.resolver-alerta-btn').forEach(btn => {
                    btn.addEventListener('click', async e => {
                        await fetch(`${API_URL}/alertas/${e.target.dataset.id}/resolver`, { method: 'POST' });
                        fetchAlerts(); // Recarrega
                    });
                });
            }
        } catch (error) { showToast('Falha ao carregar alertas.', 'error'); }
    }

    function updateKpiCards(kpis) {
        if (!kpis) return;
        document.getElementById('kpi-pedidos').textContent = kpis.total_pedidos_30d || '0';
        document.getElementById('kpi-rotas-ativas').textContent = kpis.rotas_em_transito || '0';
        document.getElementById('kpi-alertas').textContent = kpis.baixo_estoque_count || '0';
    }

    function updateOrdersChart(canvas, pedidosData) {
        if (!canvas || !pedidosData) return;
        const labels = Object.keys(pedidosData);
        const values = Object.values(pedidosData);
        window.ordersChartInstance = new Chart(canvas.getContext('2d'), {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Nº de Pedidos', data: values, backgroundColor: 'rgba(0, 123, 255, 0.2)',
                    borderColor: 'rgba(0, 123, 255, 1)', borderWidth: 2, tension: 0.3, fill: true
                }]
            },
            options: { responsive: true, plugins: { legend: { display: false } },
                scales: { y: { beginAtZero: true, grid: { color: 'rgba(255, 255, 255, 0.1)' }, ticks: { color: '#a9b1c2' } },
                          x: { grid: { display: false }, ticks: { color: '#a9b1c2' } }
                }
            }
        });
    }

    async function loadFleetMap() {
        const mapContainer = document.getElementById('map-dashboard');
        if (!mapContainer) return;

        const map = L.map('map-dashboard').setView([-15.79, -47.88], 4);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
             attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).addTo(map);

        try {
            const response = await fetch(`${API_URL}/centros_distribuicao`);
            const cds = await response.json();
            cds.forEach(cd => {
                const popupContent = `<b>${cd.nome}</b><br>${cd.cidade}, ${cd.estado}`;
                L.marker([cd.latitude, cd.longitude]).addTo(map).bindPopup(popupContent);
            });
        } catch (error) {
            console.error('Erro ao buscar Centros de Distribuição:', error);
        }
    }

    fetchDashboardData();
    fetchAlerts();
    loadFleetMap();
    setInterval(fetchAlerts, 60000); // Verifica por novos alertas a cada minuto
});