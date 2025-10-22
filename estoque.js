document.addEventListener('DOMContentLoaded', function () {
    const API_URL = '/api';
    const modal = document.getElementById('add-product-modal');
    const cancelBtn = document.getElementById('cancel-modal-btn');
    const addProductForm = document.getElementById('add-product-form');
    const cdSelect = document.getElementById('cd-select');

    const table = $('#data-table-estoque').DataTable({
        ajax: { 
            url: `${API_URL}/estoque`, 
            dataSrc: '',
            error: () => showToast('Erro ao carregar dados do estoque.', 'error') 
        },
        columns: [
            { data: 'sku' },
            { data: 'nome' },
            { data: 'centro.nome' },
            { data: 'quantidade' },
            { 
                data: 'quantidade',
                render: function (data) {
                    const statusClass = data === 0 ? 'out-of-stock' : (data < 20 ? 'cancelled' : 'delivered');
                    const statusText = data === 0 ? 'Sem Estoque' : (data < 20 ? 'Estoque Baixo' : 'Em Estoque');
                    return `<span class="status ${statusClass}">${statusText}</span>`;
                }
            },
            {
                data: null, orderable: false,
                render: function (data, type, row) {
                    return `
                        <button class="btn-secondary edit-btn" data-id="${row.id}" data-qty="${row.quantidade}" data-sku="${row.sku}" title="Atualizar Quantidade"><i class="fa-solid fa-edit"></i></button>
                        <button class="btn-secondary history-btn" data-id="${row.id}" data-sku="${row.sku}" title="Ver Histórico"><i class="fa-solid fa-history"></i></button>
                    `;
                }
            }
        ],
        language: { url: '/json/pt-BR.json' }, // CORREÇÃO: Aponta para o arquivo local
        searching: true, 
        lengthChange: false, 
        pageLength: 10
    });
    
    // ... o restante do arquivo permanece o mesmo
    
    document.querySelector('.filters input[type="text"]').addEventListener('keyup', (e) => table.search(e.target.value).draw());
    document.getElementById('add-product-btn').addEventListener('click', () => {
        modal.style.display = 'flex';
        fetchCDs();
    });
    cancelBtn.addEventListener('click', () => modal.style.display = 'none');
    window.addEventListener('click', (e) => { if (e.target === modal) modal.style.display = 'none'; });
    
    async function fetchCDs() {
        try {
            const response = await fetch(`${API_URL}/centros_distribuicao`);
            const cds = await response.json();
            cdSelect.innerHTML = '<option value="">Selecione um CD</option>';
            cds.forEach(cd => { cdSelect.innerHTML += `<option value="${cd.id}">${cd.nome}</option>`; });
        } catch (error) {
            cdSelect.innerHTML = '<option value="">Erro ao carregar CDs</option>';
        }
    }

    $('#data-table-estoque tbody').on('click', '.edit-btn', function () {
        const id = $(this).data('id'), currentQty = $(this).data('qty'), sku = $(this).data('sku');
        Swal.fire({
            title: `Atualizar Estoque do SKU ${sku}`,
            input: 'number', inputValue: currentQty, showCancelButton: true,
            confirmButtonText: 'Salvar', cancelButtonText: 'Cancelar',
            background: '#252830', color: '#ffffff', confirmButtonColor: '#007bff',
            inputValidator: (value) => {
                if (!value || value < 0) return 'Por favor, insira uma quantidade válida (maior ou igual a 0).';
            }
        }).then((result) => {
            if (result.isConfirmed) {
                const newQty = parseInt(result.value, 10);
                if (newQty !== currentQty) sendQuantityUpdate(id, newQty);
                else showToast('Nenhuma alteração foi feita.', 'info');
            }
        });
    });

    async function sendQuantityUpdate(id, novaQuantidade) {
        showLoading();
        try {
            const response = await fetch(`${API_URL}/estoque/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ quantidade: novaQuantidade })
            });
            if(response.ok) {
                showToast('Quantidade atualizada com sucesso!', 'success');
                table.ajax.reload();
            } else {
                showToast(`Erro: ${await response.json().message || 'Falha ao atualizar'}`, 'error');
            }
        } catch (error) {
            showToast("Erro de conexão ao atualizar a quantidade.", 'error');
        } finally {
            hideLoading();
        }
    }

    $('#data-table-estoque tbody').on('click', '.history-btn', async function () {
        const productId = $(this).data('id'), sku = $(this).data('sku');
        showLoading();
        try {
            const response = await fetch(`${API_URL}/estoque/${productId}/movimentacoes`);
            const movimentacoes = await response.json();
            let historyHtml = `
                <div style="text-align: left; max-height: 400px; overflow-y: auto;">
                    <table class="swal-table" style="width: 100%; border-collapse: collapse;">
                        <thead><tr><th>Data</th><th>Tipo</th><th>Alteração</th><th>Anterior</th><th>Novo</th><th>Usuário</th></tr></thead>
                        <tbody>`;
            if (movimentacoes.length > 0) {
                movimentacoes.forEach(m => {
                    const alteracao = m.quantidade_alterada > 0 ? `+${m.quantidade_alterada}` : m.quantidade_alterada;
                    const cor = m.quantidade_alterada > 0 ? 'var(--color-green)' : 'var(--color-red)';
                    historyHtml += `<tr>
                        <td>${new Date(m.data_hora).toLocaleString('pt-BR')}</td>
                        <td>${m.tipo}</td><td style="color: ${cor}; font-weight: bold;">${alteracao}</td>
                        <td>${m.quantidade_anterior}</td><td>${m.quantidade_nova}</td><td>${m.usuario_responsavel}</td>
                    </tr>`;
                });
            } else {
                historyHtml += '<tr><td colspan="6">Nenhum histórico de movimentação encontrado.</td></tr>';
            }
            historyHtml += '</tbody></table></div>';
            Swal.fire({
                title: `Histórico de Movimentação - SKU ${sku}`,
                html: historyHtml, width: '900px', showConfirmButton: false, showCloseButton: true,
                background: '#252830', color: '#ffffff',
            });
        } catch (error) {
            showToast('Erro ao buscar histórico do produto.', 'error');
        } finally {
            hideLoading();
        }
    });

    addProductForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        showLoading();
        const newProduct = {
            sku: document.getElementById('sku-input').value,
            nome: document.getElementById('nome-input').value,
            quantidade: parseInt(document.getElementById('quantidade-input').value),
            cd_id: document.getElementById('cd-select').value
        };
        try {
            const response = await fetch(`/api/estoque`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newProduct)
            });
            const result = await response.json();
            if(response.ok) {
                modal.style.display = 'none';
                addProductForm.reset();
                showToast('Produto adicionado com sucesso!', 'success');
                table.ajax.reload();
            } else {
                let errorMessage = result.message || 'Erro desconhecido.';
                if (typeof result === 'object') {
                    errorMessage = Object.keys(result).map(key => `${key}: ${result[key].join(', ')}`).join('; ');
                }
                showToast(`Erro: ${errorMessage}`, 'error');
            }
        } catch (error) {
            showToast('Erro de conexão com o servidor.', 'error');
        } finally {
            hideLoading();
        }
    });
});