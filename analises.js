document.addEventListener('DOMContentLoaded', function () {
    const API_URL = '/api';

    function showChart(chartId) {
        const canvas = document.getElementById(chartId);
        if (canvas) {
            const loader = canvas.parentElement.querySelector('.chart-loader');
            if (loader) {
                loader.style.display = 'none';
            }
            canvas.style.display = 'block';
        }
    }

    async function fetchDataAndRenderCharts() {
        try {
            const response = await fetch(`${API_URL}/analises/kpis`);
            if (!response.ok) {
                throw new Error('Falha ao buscar dados da API.');
            }
            const data = await response.json();

            renderPedidosStatusChart(data.pedidos_por_status);
            renderProdutosPorCDChart(data.produtos_por_cd);
            renderPedidos30DiasChart(data.pedidos_ultimos_30_dias);
            renderBaixoEstoqueChart(data.baixo_estoque);

        } catch (error) {
            console.error('Erro ao buscar dados para análises:', error);
            document.querySelectorAll('.chart-loader').forEach(loader => {
                loader.innerHTML = '<p style="color: var(--color-red); text-align: center;">Falha ao carregar dados.</p>';
            });
        }
    }

    function renderPedidosStatusChart(pedidosData) {
        const ctx = document.getElementById('pedidosStatusChart').getContext('2d');
        new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: Object.keys(pedidosData),
                datasets: [{
                    data: Object.values(pedidosData),
                    backgroundColor: ['#28a745', '#007bff', '#ffc107', '#dc3545', '#17a2b8'],
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: { position: 'top', labels: { color: '#ffffff'} },
                }
            }
        });
        showChart('pedidosStatusChart');
    }

    function renderProdutosPorCDChart(produtosData) {
        const ctx = document.getElementById('produtosPorCDChart').getContext('2d');
        new Chart(ctx, {
            type: 'bar',
            data: {
                labels: Object.keys(produtosData),
                datasets: [{
                    label: 'Nº de SKUs Únicos',
                    data: Object.values(produtosData),
                    backgroundColor: '#17a2b8',
                }]
            },
            options: {
                responsive: true,
                indexAxis: 'y',
                plugins: { legend: { display: false } },
                scales: {
                    y: { ticks: { color: '#a9b1c2' } },
                    x: { ticks: { color: '#a9b1c2' } }
                }
            }
        });
        showChart('produtosPorCDChart');
    }

    function renderPedidos30DiasChart(pedidosData) {
        const ctx = document.getElementById('pedidos30DiasChart').getContext('2d');
        new Chart(ctx, {
            type: 'line',
            data: {
                labels: Object.keys(pedidosData),
                datasets: [{
                    label: 'Pedidos por Dia',
                    data: Object.values(pedidosData),
                    borderColor: '#dc3545',
                    tension: 0.1,
                    fill: true,
                    backgroundColor: 'rgba(220, 53, 69, 0.1)'
                }]
            },
             options: {
                responsive: true,
                plugins: { legend: { display: false } },
                 scales: {
                    y: { ticks: { color: '#a9b1c2' } },
                    x: { ticks: { color: '#a9b1c2' } }
                }
            }
        });
        showChart('pedidos30DiasChart');
    }

    function renderBaixoEstoqueChart(estoqueData) {
        const ctx = document.getElementById('baixoEstoqueChart').getContext('2d');
        new Chart(ctx, {
            type: 'bar',
            data: {
                labels: Object.keys(estoqueData),
                datasets: [{
                    label: 'Quantidade Restante',
                    data: Object.values(estoqueData),
                    backgroundColor: '#ffc107',
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: { display: false },
                },
                scales: {
                    y: { ticks: { color: '#a9b1c2' } },
                    x: { ticks: { color: '#a9b1c2' } }
                }
            }
        });
        showChart('baixoEstoqueChart');
    }

    fetchDataAndRenderCharts();
});