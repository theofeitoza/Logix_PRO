document.addEventListener('DOMContentLoaded', function () {
    const API_URL = '/api';
    const modal = document.getElementById('add-carga-modal');
    const cancelBtn = document.getElementById('cancel-carga-modal-btn');
    const addCargaForm = document.getElementById('add-carga-form');
    let produtosDisponiveis = [];
    let itensCarga = [];

    const table = $('#data-table-cargas').DataTable({
        ajax: { url: `${API_URL}/cargas`, dataSrc: '' },
        columns: [
            { data: 'id', render: data => `#${data}` },
            { data: 'origem.nome' },
            { data: 'destino.nome' },
            { data: 'status' },
            { data: 'data_criacao', render: data => new Date(data).toLocaleDateString('pt-BR') },
            { 
                data: 'documentos',
                orderable: false,
                render: function(data) {
                    if (data && data.length > 0) {
                        return data.map(doc => 
                            `<a href="/uploads/${doc.filepath}" target="_blank" title="${doc.filename}"><i class="fa-solid fa-file-arrow-down"></i></a>`
                        ).join(' ');
                    }
                    return 'Nenhum';
                }
            },
            { data: null, orderable: false, defaultContent: '' } // Ações, se houver
        ],
        language: { url: '/json/pt-BR.json' },
        order: [[4, 'desc']]
    });

    document.getElementById('add-carga-btn').addEventListener('click', () => {
        addCargaForm.reset();
        itensCarga = [];
        renderCargaItems();
        populateCDSelects();
        document.getElementById('produto-select').innerHTML = '';
        modal.style.display = 'flex';
    });
    
    cancelBtn.addEventListener('click', () => {
        modal.style.display = 'none';
    });
    window.addEventListener('click', (e) => {
        if (e.target === modal) modal.style.display = 'none';
    });

    async function populateCDSelects() {
        // ... (código existente sem alteração)
        const origemSelect = document.getElementById('origem-cd-select');
        const destinoSelect = document.getElementById('destino-cd-select');
        try {
            const response = await fetch(`${API_URL}/centros_distribuicao`);
            const cds = await response.json();
            origemSelect.innerHTML = '<option value="">Selecione...</option>';
            destinoSelect.innerHTML = '<option value="">Selecione...</option>';
            cds.forEach(cd => {
                origemSelect.innerHTML += `<option value="${cd.id}">${cd.nome}</option>`;
                destinoSelect.innerHTML += `<option value="${cd.id}">${cd.nome}</option>`;
            });
        } catch (error) { console.error('Erro ao carregar CDs:', error); }
    }

    document.getElementById('origem-cd-select').addEventListener('change', async function() {
        // ... (código existente sem alteração)
        const cdId = this.value;
        const produtoSelect = document.getElementById('produto-select');
        produtoSelect.innerHTML = '<option value="">Carregando produtos...</option>';
        produtosDisponiveis = [];
        if (!cdId) {
            produtoSelect.innerHTML = '';
            return;
        }
        try {
            const response = await fetch(`${API_URL}/estoque`);
            const todosProdutos = await response.json();
            
            produtosDisponiveis = todosProdutos.filter(p => p.cd_id == cdId && p.quantidade > 0);
            produtoSelect.innerHTML = '<option value="">Selecione um produto...</option>';
            produtosDisponiveis.forEach(p => {
                produtoSelect.innerHTML += `<option value="${p.id}">${p.sku} - ${p.nome} (Disp: ${p.quantidade})</option>`;
            });
        } catch (error) { console.error('Erro ao carregar produtos:', error); }
    });

    document.getElementById('add-produto-to-carga').addEventListener('click', () => {
        // ... (código existente sem alteração)
        const produtoId = document.getElementById('produto-select').value;
        const quantidade = parseInt(document.getElementById('produto-qty-input').value);
        const produtoSelecionado = produtosDisponiveis.find(p => p.id == produtoId);

        if (produtoSelecionado && quantidade > 0) {
            if (quantidade > produtoSelecionado.quantidade) {
                showToast('Quantidade solicitada maior que o estoque disponível.', 'error');
                return;
            }
            const itemExistente = itensCarga.find(item => item.produto_id == produtoId);
            if (itemExistente) {
                itemExistente.quantidade += quantidade;
            } else {
                itensCarga.push({ produto_id: produtoId, quantidade: quantidade, sku: produtoSelecionado.sku, nome: produtoSelecionado.nome });
            }
            renderCargaItems();
        }
    });

    function renderCargaItems() {
        // ... (código existente sem alteração)
        const tbody = document.getElementById('carga-items-tbody');
        tbody.innerHTML = '';
        itensCarga.forEach((item, index) => {
            tbody.innerHTML += `
                <tr>
                    <td>${item.sku}</td>
                    <td>${item.nome}</td>
                    <td>${item.quantidade}</td>
                    <td><button type="button" class="btn-secondary remove-item" data-index="${index}"><i class="fa-solid fa-trash"></i></button></td>
                </tr>
            `;
        });
        document.querySelectorAll('.remove-item').forEach(btn => {
            btn.addEventListener('click', e => {
                itensCarga.splice(e.currentTarget.dataset.index, 1);
                renderCargaItems();
            });
        });
    }

    // MELHORIA: Lógica de submit para lidar com upload de arquivo
    addCargaForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        const cargaData = {
            origem_id: document.getElementById('origem-cd-select').value,
            destino_id: document.getElementById('destino-cd-select').value,
            prazo_entrega: document.getElementById('prazo-entrega-input').value,
            produtos: itensCarga.map(item => ({ produto_id: item.produto_id, quantidade: item.quantidade }))
        };

        if (!cargaData.origem_id || !cargaData.destino_id || !cargaData.prazo_entrega) {
            showToast("Preencha origem, destino e prazo de entrega.", 'error'); return;
        }
        if (cargaData.origem_id === cargaData.destino_id) {
            showToast("Origem e destino não podem ser iguais.", 'error'); return;
        }
        if (cargaData.produtos.length === 0) {
            showToast("Adicione pelo menos um produto à carga.", 'error'); return;
        }

        showLoading();
        try {
            // Passo 1: Criar a carga com os dados JSON
            const response = await fetch(`${API_URL}/cargas`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(cargaData)
            });
            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || 'Erro ao criar a carga.');
            }
            
            showToast('Carga criada com sucesso!', 'success');

            // Passo 2: Se houver um arquivo, fazer o upload associado à carga criada
            const fileInput = document.getElementById('documento-input');
            if (fileInput.files.length > 0) {
                const formData = new FormData();
                formData.append('file', fileInput.files[0]);
                formData.append('carga_id', result.id); // Associa o arquivo à nova carga

                const uploadResponse = await fetch(`${API_URL}/upload`, {
                    method: 'POST',
                    body: formData
                    // Headers não são definidos, o navegador faz isso para multipart/form-data
                });

                if (uploadResponse.ok) {
                    showToast('Documento anexado com sucesso!', 'info');
                } else {
                    const uploadError = await uploadResponse.json();
                    throw new Error(uploadError.message || 'Falha ao anexar o documento.');
                }
            }
            
            modal.style.display = 'none';
            table.ajax.reload();

        } catch (error) {
            showToast(`Erro: ${error.message}`, 'error');
        } finally {
            hideLoading();
        }
    });
});