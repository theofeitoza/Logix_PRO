document.addEventListener('DOMContentLoaded', function () {
    const API_URL = '/api';
    const modal = document.getElementById('add-vehicle-modal');
    
    const table = $('#data-table-frota').DataTable({
        "processing": true,
        "serverSide": true,
        "ajax": {
            "url": `${API_URL}/frota`,
            "type": "GET",
            "error": () => showToast('Erro ao carregar dados da frota.', 'error')
        },
        "columns": [
            { "data": "placa" },
            { "data": "modelo" },
            { "data": "ano" },
            { "data": "tipo" },
            { "data": "status" },
            {
                "data": null, 
                "orderable": false,
                "render": (data, type, row) => `
                    <button class="btn-secondary history-btn" data-id="${row.id}" title="Ver/Adicionar Manutenções"><i class="fa-solid fa-wrench"></i></button>
                `
            }
        ],
        "language": { "url": "/json/pt-BR.json" },
        "searching": true, 
        "lengthChange": false, 
        "pageLength": 10
    });

    // MELHORIA: Verifica a URL por uma placa e filtra a tabela
    const urlParams = new URLSearchParams(window.location.search);
    const placaFromUrl = urlParams.get('placa');
    if (placaFromUrl) {
        // Usa a API do DataTables para pré-filtrar a busca
        table.search(placaFromUrl).draw();
        // Atualiza visualmente o campo de busca
        document.querySelector('.filters input').value = placaFromUrl;
    }
    
    document.querySelector('.filters input').addEventListener('keyup', (e) => table.search(e.target.value).draw());
    
    document.getElementById('add-vehicle-btn').addEventListener('click', () => modal.style.display = 'flex');
    document.getElementById('cancel-vehicle-modal-btn').addEventListener('click', () => modal.style.display = 'none');
    window.addEventListener('click', (e) => {
        if (e.target === modal) modal.style.display = 'none';
    });

    document.getElementById('add-vehicle-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        showLoading();
        const newVehicle = {
            placa: document.getElementById('placa-input').value.toUpperCase(),
            modelo: document.getElementById('modelo-input').value,
            ano: parseInt(document.getElementById('ano-input').value),
            tipo: document.getElementById('tipo-select').value
        };
        try {
            const response = await fetch(`${API_URL}/frota`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newVehicle)
            });
            const result = await response.json();
            if (response.ok) {
                modal.style.display = 'none';
                e.target.reset();
                showToast('Veículo adicionado com sucesso!', 'success');
                table.ajax.reload();
            } else {
                showToast(`Erro: ${result.message || 'Verifique os dados.'}`, 'error');
            }
        } catch (error) {
            showToast('Erro de conexão ao adicionar veículo.', 'error');
        } finally {
            hideLoading();
        }
    });

    $('#data-table-frota tbody').on('click', '.history-btn', async function () {
        const vehicleId = $(this).data('id');
        showLoading();
        try {
            const response = await fetch(`${API_URL}/frota/${vehicleId}/manutencoes`);
            const manutencoes = await response.json();
            
            let historyHtml = `
                <div style="text-align: left;">
                    <button id="add-maintenance-btn" class="swal2-confirm swal2-styled" style="display: inline-block; margin-bottom: 15px;">Adicionar Nova Manutenção</button>
                    <table class="swal-table" style="width: 100%; border-collapse: collapse;">
                        <thead><tr><th>Data</th><th>Descrição</th><th>Custo</th></tr></thead>
                        <tbody>`;
            
            if (manutencoes.length > 0) {
                manutencoes.forEach(m => {
                    historyHtml += `<tr>
                        <td>${new Date(m.data).toLocaleDateString('pt-BR')}</td>
                        <td>${m.descricao}</td>
                        <td>R$ ${m.custo.toFixed(2)}</td>
                    </tr>`;
                });
            } else {
                historyHtml += '<tr><td colspan="3">Nenhum registro de manutenção encontrado.</td></tr>';
            }

            historyHtml += '</tbody></table></div>';

            Swal.fire({
                title: 'Histórico de Manutenções',
                html: historyHtml,
                width: '800px',
                showConfirmButton: false,
                showCloseButton: true,
                background: '#252830', color: '#ffffff',
                didOpen: () => {
                    document.getElementById('add-maintenance-btn').addEventListener('click', () => {
                        showAddMaintenanceModal(vehicleId);
                    });
                }
            });
        } catch (error) {
            showToast('Erro ao buscar histórico de manutenções.', 'error');
        } finally {
            hideLoading();
        }
    });

    function showAddMaintenanceModal(vehicleId) {
        Swal.fire({
            title: 'Adicionar Nova Manutenção',
            html: `
                <input id="swal-input-desc" class="swal2-input" placeholder="Descrição do serviço">
                <input id="swal-input-custo" type="number" step="0.01" class="swal2-input" placeholder="Custo (ex: 150.50)">
            `,
            confirmButtonText: 'Salvar',
            showCancelButton: true,
            background: '#252830', color: '#ffffff',
            focusConfirm: false,
            preConfirm: () => {
                const descricao = document.getElementById('swal-input-desc').value;
                const custo = parseFloat(document.getElementById('swal-input-custo').value);
                if (!descricao || isNaN(custo) || custo < 0) {
                    Swal.showValidationMessage('Por favor, preencha todos os campos corretamente.');
                    return false;
                }
                return { descricao, custo };
            }
        }).then(async (result) => {
            if (result.isConfirmed) {
                showLoading();
                try {
                    const response = await fetch(`${API_URL}/frota/${vehicleId}/manutencoes`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(result.value)
                    });
                     if (response.ok) {
                        showToast('Manutenção registrada com sucesso!', 'success');
                        Swal.close();
                    } else {
                        throw new Error('Falha ao salvar');
                    }
                } catch (error) {
                    showToast('Erro ao salvar manutenção.', 'error');
                } finally {
                    hideLoading();
                }
            }
        });
    }
});