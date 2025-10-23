document.addEventListener('DOMContentLoaded', function() {
    const API_URL = '/api';

    async function populateSelects() {
        const cargaSelect = document.getElementById('carga-select');
        const veiculoSelect = document.getElementById('veiculo-select');
        const motoristaSelect = document.getElementById('motorista-select');
        
        cargaSelect.innerHTML = '<option value="">Carregando...</option>';
        veiculoSelect.innerHTML = '<option value="">Carregando...</option>';
        motoristaSelect.innerHTML = '<option value="">Carregando...</option>';

        try {
            // CORREÇÃO: Busca de /api/motoristas em vez de /api/users
            const [cargasRes, frotaRes, motoristasRes] = await Promise.all([
                fetch(`${API_URL}/cargas`),
                fetch(`${API_URL}/frota`),
                fetch(`${API_URL}/motoristas`)
            ]);

            if (!cargasRes.ok || !frotaRes.ok || !motoristasRes.ok) {
                throw new Error('Falha ao carregar dados dos formulários.');
            }

            const cargas = await cargasRes.json();
            const frota = await frotaRes.json();
            const motoristas = await motoristasRes.json();

            // Popula Cargas
            cargaSelect.innerHTML = '<option value="">Selecione uma carga</option>';
            cargas.filter(c => c.status === 'Pendente').forEach(c => {
                cargaSelect.innerHTML += `<option value="${c.id}">Carga #${c.id} (${c.origem.cidade} -> ${c.destino.cidade})</option>`;
            });
            
            // Popula Veículos
            veiculoSelect.innerHTML = '<option value="">Selecione um veículo</option>';
            frota.filter(v => v.status === 'Disponível').forEach(v => {
                veiculoSelect.innerHTML += `<option value="${v.id}">${v.placa} - ${v.modelo}</option>`;
            });

            // CORREÇÃO: Popula Motoristas com os dados corretos
            motoristaSelect.innerHTML = '<option value="">Selecione um motorista</option>';
            motoristas.forEach(m => {
                // O valor agora é o ID do motorista (m.id)
                motoristaSelect.innerHTML += `<option value="${m.id}">${m.nome_completo}</option>`;
            });

        } catch (error) {
            showToast(error.message, 'error');
        }
    }

    document.getElementById('create-route-form').addEventListener('submit', async function(e) {
        e.preventDefault();
        
        // CORREÇÃO: Envia 'motorista_id' em vez de 'motorista_user_id'
        const routeData = {
            carga_id: document.getElementById('carga-select').value,
            veiculo_id: document.getElementById('veiculo-select').value,
            motorista_id: document.getElementById('motorista-select').value
        };

        if (!routeData.carga_id || !routeData.veiculo_id || !routeData.motorista_id) {
            showToast('Por favor, preencha todos os campos.', 'error');
            return;
        }

        showLoading();
        try {
            const response = await fetch(`${API_URL}/rotas`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(routeData)
            });
            
            if (!response.ok) {
                const result = await response.json();
                throw new Error(result.message || 'Falha ao criar a rota.');
            }

            const result = await response.json();
            showToast(`Rota #${result.id} criada e despachada com sucesso!`, 'success');
            this.reset();
            populateSelects();

        } catch (error) {
            showToast(`Erro: ${error.message}`, 'error');
        } finally {
            hideLoading();
        }
    });

    populateSelects();
});