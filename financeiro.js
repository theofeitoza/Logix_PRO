document.addEventListener('DOMContentLoaded', function() {
    const API_URL = '/api';

    async function fetchData() {
        showLoading();
        try {
            const response = await fetch(`${API_URL}/relatorios/financeiro`);
            const data = await response.json();
            
            document.getElementById('custo-manutencao').textContent = `R$ ${data.custo_total_manutencao.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
            document.getElementById('custo-frete').textContent = `R$ ${data.custo_total_frete_estimado.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
            document.getElementById('custo-total').textContent = `R$ ${data.custo_operacional_total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;

        } catch (error) {
            console.error('Erro ao buscar dados financeiros:', error);
        } finally {
            hideLoading();
        }
    }
    fetchData();
});