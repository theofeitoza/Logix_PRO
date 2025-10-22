document.addEventListener('DOMContentLoaded', function() {
    const API_URL = '/api';
    
    const picker = new Litepicker({
        element: document.getElementById('date-range-picker'),
        singleMode: false,
        format: 'YYYY-MM-DD'
    });

    const table = $('#table-relatorio-giro').DataTable({
        // MELHORIA: Adiciona os botões de exportação (CSV, Excel)
        dom: 'Bfrtip', // Define a posição dos botões na tabela
        buttons: [
            {
                extend: 'csvHtml5',
                text: '<i class="fa-solid fa-file-csv"></i> Exportar CSV',
                className: 'btn-secondary'
            },
            {
                extend: 'excelHtml5',
                text: '<i class="fa-solid fa-file-excel"></i> Exportar Excel',
                className: 'btn-secondary'
            }
        ],
        columns: [
            { data: 'sku' },
            { data: 'nome' },
            { data: 'saidas' }
        ],
        language: { url: '/json/pt-BR.json' },
        searching: true,
        data: []
    });

    document.getElementById('gerar-relatorio-giro').addEventListener('click', async () => {
        if (!picker.getStartDate() || !picker.getEndDate()) {
            showToast('Por favor, selecione um período de datas completo.', 'error');
            return;
        }

        const startDate = picker.getStartDate().dateInstance.toISOString().split('T')[0];
        const endDate = picker.getEndDate().dateInstance.toISOString().split('T')[0];

        showLoading();
        try {
            const response = await fetch(`${API_URL}/relatorios/giro-estoque?start_date=${startDate}&end_date=${endDate}`);
            if (!response.ok) {
                throw new Error('Falha ao gerar o relatório.');
            }
            const data = await response.json();
            
            table.clear().rows.add(data).draw();
            
            if(data.length === 0){
                showToast('Nenhum dado encontrado para o período selecionado.', 'info');
            }
        } catch (error) {
            showToast(error.message, 'error');
        } finally {
            hideLoading();
        }
    });
});