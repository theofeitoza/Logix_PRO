document.addEventListener('DOMContentLoaded', function() {
    const API_URL = '/api';
    
    const picker = new Litepicker({
        element: document.getElementById('date-range-picker'),
        singleMode: false,
        format: 'YYYY-MM-DD'
    });

    const table = $('#table-relatorio-giro').DataTable({
        columns: [
            { data: 'sku' },
            { data: 'nome' },
            { data: 'saidas' }
        ],
        language: { url: '/json/pt-BR.json' }, // CORREÇÃO: Aponta para o arquivo local
        searching: true,
        data: []
    });

    document.getElementById('gerar-relatorio-giro').addEventListener('click', async () => {
        // CORREÇÃO: Verifica se o picker e as datas existem antes de usá-los
        if (!picker.getStartDate() || !picker.getEndDate()) {
            showToast('Por favor, selecione um período de datas completo.', 'error');
            return;
        }

        const startDate = picker.getStartDate().dateInstance.toISOString().split('T')[0];
        const endDate = picker.getEndDate().dateInstance.toISOString().split('T')[0];

        showLoading();
        try {
            const response = await fetch(`${API_URL}/relatorios/giro-estoque?start_date=${startDate}&end_date=${endDate}`);
            const data = await response.json();
            table.clear().rows.add(data).draw();
            if(data.length === 0){
                showToast('Nenhum dado encontrado para o período selecionado.', 'info');
            }
        } catch (error) {
            showToast('Erro ao gerar relatório.', 'error');
        } finally {
            hideLoading();
        }
    });
});