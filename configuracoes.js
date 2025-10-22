document.addEventListener('DOMContentLoaded', function () {
    const API_URL = '/api';
    const costForm = document.getElementById('cost-settings-form');
    const inputGrande = document.getElementById('custo-grande');
    const inputPequeno = document.getElementById('custo-pequeno');
    const feedbackMessage = document.getElementById('save-feedback');

    // --- MELHORIA 3: Elementos para Gerenciamento de CDs ---
    const cdTableBody = document.getElementById('cd-table-body');
    const addCdBtn = document.getElementById('add-cd-btn');
    const cdModal = document.getElementById('add-cd-modal');
    const cancelCdModalBtn = document.getElementById('cancel-cd-modal-btn');
    const addCdForm = document.getElementById('add-cd-form');
    const cdModalError = document.getElementById('cd-modal-error');


    async function fetchConfig() {
        try {
            const response = await fetch(`${API_URL}/configuracoes`);
            const configs = await response.json();
            
            const custoGrande = configs.find(c => c.chave === 'CUSTO_KM_VEICULO_GRANDE');
            const custoPequeno = configs.find(c => c.chave === 'CUSTO_KM_VEICULO_PEQUENO');

            if (custoGrande) inputGrande.value = custoGrande.valor.toFixed(2);
            if (custoPequeno) inputPequeno.value = custoPequeno.valor.toFixed(2);

        } catch (error) {
            console.error('Erro ao buscar configurações:', error);
            feedbackMessage.textContent = "Erro ao carregar configurações.";
            feedbackMessage.style.color = 'var(--color-red)';
        }
    }
    
    // --- MELHORIA 3: Funções para Gerenciamento de CDs ---
    async function fetchAndRenderCDs() {
        try {
            const response = await fetch(`${API_URL}/centros_distribuicao`);
            const cds = await response.json();
            cdTableBody.innerHTML = '';
            if (cds.length === 0) {
                cdTableBody.innerHTML = `<tr><td colspan="4">Nenhum centro logístico cadastrado.</td></tr>`;
            } else {
                cds.forEach(cd => {
                    const row = `<tr>
                        <td>${cd.nome}</td>
                        <td>${cd.cidade}</td>
                        <td>${cd.estado}</td>
                        <td>${cd.tipo}</td>
                    </tr>`;
                    cdTableBody.innerHTML += row;
                });
            }
        } catch (error) {
            console.error('Erro ao buscar CDs:', error);
            cdTableBody.innerHTML = `<tr><td colspan="4" class="error-message">Falha ao carregar centros.</td></tr>`;
        }
    }

    addCdBtn.addEventListener('click', () => cdModal.style.display = 'flex');
    cancelCdModalBtn.addEventListener('click', () => cdModal.style.display = 'none');
    window.addEventListener('click', (e) => {
        if (e.target === cdModal) cdModal.style.display = 'none';
    });

    addCdForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        cdModalError.style.display = 'none';

        const newCD = {
            nome: document.getElementById('cd-nome').value,
            cidade: document.getElementById('cd-cidade').value,
            estado: document.getElementById('cd-estado').value.toUpperCase(),
            tipo: document.getElementById('cd-tipo').value,
            latitude: parseFloat(document.getElementById('cd-lat').value),
            longitude: parseFloat(document.getElementById('cd-lon').value)
        };

        try {
            const response = await fetch(`${API_URL}/centros_distribuicao`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newCD)
            });

            if (response.ok) {
                cdModal.style.display = 'none';
                addCdForm.reset();
                fetchAndRenderCDs(); // Atualiza a tabela
            } else {
                const error = await response.json();
                cdModalError.textContent = `Erro: ${error.message || 'Verifique os dados.'}`;
                cdModalError.style.display = 'block';
            }
        } catch (error) {
            console.error('Erro ao adicionar CD:', error);
            cdModalError.textContent = 'Erro de conexão com o servidor.';
            cdModalError.style.display = 'block';
        }
    });

    costForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        
        const configsToSave = [
            { chave: 'CUSTO_KM_VEICULO_GRANDE', valor: parseFloat(inputGrande.value) },
            { chave: 'CUSTO_KM_VEICULO_PEQUENO', valor: parseFloat(inputPequeno.value) }
        ];

        try {
            const response = await fetch(`${API_URL}/configuracoes`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(configsToSave)
            });

            if (response.ok) {
                feedbackMessage.textContent = "Configurações salvas com sucesso!";
                feedbackMessage.style.color = 'var(--color-green)';
            } else {
                throw new Error('Falha ao salvar');
            }
        } catch (error) {
            console.error('Erro ao salvar configurações:', error);
            feedbackMessage.textContent = "Erro ao salvar configurações.";
            feedbackMessage.style.color = 'var(--color-red)';
        } finally {
            setTimeout(() => feedbackMessage.textContent = '', 3000);
        }
    });

    // Carrega os dados iniciais
    fetchConfig();
    fetchAndRenderCDs(); // Carrega a lista de CDs ao entrar na página
});