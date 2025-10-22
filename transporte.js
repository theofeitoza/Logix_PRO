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
            const [cargasRes, frotaRes, usersRes] = await Promise.all([
                fetch(`${API_URL}/cargas`),
                fetch(`${API_URL}/frota`),
                fetch(`${API_URL}/users`)
            ]);

            if (!cargasRes.ok || !frotaRes.ok || !usersRes.ok) {
                throw new Error('Falha ao carregar dados dos formulários.');
            }

            const cargas = await cargasRes.json();
            const frota = await frotaRes.json(); // CORREÇÃO: Acessa o array diretamente
            const users = await usersRes.json();

            cargaSelect.innerHTML = '<option value="">Selecione uma carga</option>';
            cargas.filter(c => c.status === 'Pendente').forEach(c => {
                cargaSelect.innerHTML += `<option value="${c.id}">Carga #${c.id} (${c.origem.cidade} -> ${c.destino.cidade})</option>`;
            });
            
            veiculoSelect.innerHTML = '<option value="">Selecione um veículo</option>';
            frota.filter(v => v.status === 'Disponível').forEach(v => {
                veiculoSelect.innerHTML += `<option value="${v.id}">${v.placa} - ${v.modelo}</option>`;
            });

            motoristaSelect.innerHTML = '<option value="">Selecione um motorista</option>';
            users.filter(u => u.role === 'motorista').forEach(u => {
                motoristaSelect.innerHTML += `<option value="${u.id}">${u.username}</option>`;
            });

        } catch (error) {
            showToast(error.message, 'error');
        }
    }

    document.getElementById('create-route-form').addEventListener('submit', async function(e) {
        e.preventDefault();
        const routeData = {
            carga_id: document.getElementById('carga-select').value,
            veiculo_id: document.getElementById('veiculo-select').value,
            motorista_user_id: document.getElementById('motorista-select').value
        };

        if (!routeData.carga_id || !routeData.veiculo_id || !routeData.motorista_user_id) {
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
            const result = await response.json();
            if (response.ok) {
                showToast(`Rota #${result.id} criada e despachada com sucesso!`, 'success');
                this.reset();
                populateSelects();
            } else {
                showToast(`Erro: ${result.message}`, 'error');
            }
        } catch (error) {
            showToast('Erro de conexão ao criar a rota.', 'error');
        } finally {
            hideLoading();
        }
    });

    populateSelects();
});