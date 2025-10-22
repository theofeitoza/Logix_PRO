document.addEventListener('DOMContentLoaded', function() {
    const API_URL = '/api';

    async function fetchData() {
        showLoading();
        try {
            const response = await fetch(`${API_URL}/kpis/avancados`);
            const data = await response.json();
            renderOcupacaoChart(data.ocupacao_frota);
            renderOTIF(data.otif);
        } catch (error) {
            console.error('Erro ao buscar KPIs:', error);
        } finally {
            hideLoading();
        }
    }

    function renderOcupacaoChart(ocupacaoData) {
        const ctx = document.getElementById('ocupacaoFrotaChart').getContext('2d');
        new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: Object.keys(ocupacaoData),
                datasets: [{
                    data: Object.values(ocupacaoData),
                    backgroundColor: ['#28a745', '#007bff', '#ffc107'],
                }]
            },
            options: { responsive: true, plugins: { legend: { position: 'top' } } }
        });
    }

    function renderOTIF(otifData) {
        document.getElementById('otif-value').textContent = `${otifData.percentual}%`;
        document.getElementById('otif-details').textContent = `(${otifData.no_prazo} de ${otifData.total} entregas no prazo)`;
    }

    fetchData();
});