document.addEventListener('DOMContentLoaded', function() {
    const API_URL = '/api';

    function showChart(chartId) {
        const canvas = document.getElementById(chartId);
        if (canvas) {
            const loader = canvas.parentElement.querySelector('.chart-loader');
            if (loader) loader.style.display = 'none';
            canvas.style.display = 'block';
        }
    }

    async function fetchData() {
        showLoading();
        try {
            const response = await fetch(`${API_URL}/relatorios/financeiro`);
            if (!response.ok) {
                throw new Error('Falha ao buscar dados financeiros.');
            }
            const data = await response.json();
            
            // KPIs Principais
            document.getElementById('custo-manutencao').textContent = `R$ ${data.custo_total_manutencao.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
            document.getElementById('custo-frete').textContent = `R$ ${data.custo_total_frete_estimado.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
            document.getElementById('custo-total').textContent = `R$ ${data.custo_operacional_total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;

            // Gráficos Avançados
            renderCustosMensaisChart(data.custos_mensais);
            renderRankingVeiculosChart(data.ranking_custo_veiculos);

            // KPI Custo Médio por Rota
            const totalRotasConcluidas = data.total_rotas_concluidas || 0;
            const custoMedio = totalRotasConcluidas > 0 ? data.custo_operacional_total / totalRotasConcluidas : 0;
            document.getElementById('custo-medio-rota').textContent = `R$ ${custoMedio.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;

        } catch (error) {
            console.error('Erro ao buscar dados financeiros:', error);
            showToast(error.message, 'error');
        } finally {
            hideLoading();
        }
    }

    function renderCustosMensaisChart(custosData) {
        const ctx = document.getElementById('custosMensaisChart').getContext('2d');
        new Chart(ctx, {
            type: 'line',
            data: {
                labels: Object.keys(custosData),
                datasets: [{
                    label: 'Custo de Manutenção',
                    data: Object.values(custosData).map(item => item.manutencao),
                    borderColor: 'rgba(220, 53, 69, 1)',
                    backgroundColor: 'rgba(220, 53, 69, 0.1)',
                    fill: true,
                    tension: 0.3
                }]
            },
            options: {
                responsive: true,
                plugins: { legend: { labels: { color: '#ffffff' } } },
                scales: { y: { ticks: { color: '#a9b1c2' } }, x: { ticks: { color: '#a9b1c2' } } }
            }
        });
        showChart('custosMensaisChart');
    }

    function renderRankingVeiculosChart(rankingData) {
        const ctx = document.getElementById('rankingVeiculosChart').getContext('2d');
        new Chart(ctx, {
            type: 'bar',
            data: {
                labels: Object.keys(rankingData),
                datasets: [{
                    label: 'Custo Total de Manutenção (R$)',
                    data: Object.values(rankingData),
                    backgroundColor: '#ffc107',
                }]
            },
            options: {
                responsive: true,
                indexAxis: 'y',
                plugins: { legend: { display: false } },
                scales: { y: { ticks: { color: '#a9b1c2' } }, x: { ticks: { color: '#a9b1c2' } } }
            }
        });
        showChart('rankingVeiculosChart');
    }

    fetchData();
});