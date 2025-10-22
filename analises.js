document.addEventListener('DOMContentLoaded', function () {
    const API_URL = '/api'; // MELHORIA: URL relativa

    async function fetchDataAndRenderCharts() {
        try {
            const response = await fetch(`${API_URL}/analises/kpis`);
            const data = await response.json();

            renderPedidosStatusChart(data.pedidos_por_status);
            renderProdutosPorCDChart(data.produtos_por_cd);
            renderPedidos30DiasChart(data.pedidos_ultimos_30_dias);
            renderBaixoEstoqueChart(data.baixo_estoque);

        } catch (error) {
            console.error('Erro ao buscar dados para análises:', error);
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
                    backgroundColor: ['#28a745', '#007bff', '#ffc107'],
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: { position: 'top', labels: { color: '#ffffff'} },
                    title: { display: true, text: 'Distribuição de Pedidos por Status', color: '#ffffff' }
                }
            }
        });
    }

    function renderProdutosPorCDChart(produtosData) {
        const ctx = document.getElementById('produtosPorCDChart').getContext('2d');
        new Chart(ctx, {
            type: 'bar',
            data: {
                labels: Object.keys(produtosData),
                datasets: [{
                    label: 'Nº de Tipos de Produto',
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
                    tension: 0.1
                }]
            },
             options: {
                responsive: true,
                plugins: { legend: { display: false } },
            }
        });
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
                    title: { display: true, text: 'Top 5 Produtos com Baixo Estoque (<20)', color: '#ffffff'}
                }
            }
        });
    }

    fetchDataAndRenderCharts();
});