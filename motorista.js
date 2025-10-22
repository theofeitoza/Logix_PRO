document.addEventListener('DOMContentLoaded', function() {
    const API_URL = '/api';
    const rotasContainer = document.getElementById('rotas-container');

    document.getElementById('logout-btn').addEventListener('click', async (e) => {
        e.preventDefault();
        await fetch('/logout', { method: 'POST' });
        window.location.href = '/login.html';
    });

    async function fetchRotas() {
        try {
            const response = await fetch(`${API_URL}/motorista/rotas`);
            if (!response.ok) {
                if (response.status === 401) window.location.href = '/login.html';
                throw new Error('Falha ao buscar rotas.');
            }
            const rotas = await response.json();
            renderRotas(rotas);
        } catch (error) {
            rotasContainer.innerHTML = `<p class="error-message">${error.message}</p>`;
        }
    }

    function renderRotas(rotas) {
        rotasContainer.innerHTML = '';
        if (rotas.length === 0) {
            rotasContainer.innerHTML = '<p>Nenhuma entrega ativa no momento.</p>';
            return;
        }
        rotas.forEach(rota => {
            const card = document.createElement('div');
            card.className = 'rota-card-motorista';
            card.innerHTML = `
                <h2>Carga #${rota.carga.id}</h2>
                <p><strong>Origem:</strong> ${rota.carga.origem.nome} - ${rota.carga.origem.cidade}/${rota.carga.origem.estado}</p>
                <p><strong>Destino:</strong> ${rota.carga.destino.nome} - ${rota.carga.destino.cidade}/${rota.carga.destino.estado}</p>
                <p><strong>Veículo:</strong> ${rota.veiculo.placa} (${rota.veiculo.modelo})</p>
                <button class="btn-primary concluir-btn" data-id="${rota.id}" style="width: 100%; margin-top: 15px;">Confirmar Entrega</button>
            `;
            rotasContainer.appendChild(card);
        });

        document.querySelectorAll('.concluir-btn').forEach(btn => {
            btn.addEventListener('click', async e => {
                const rotaId = e.target.dataset.id;
                if (confirm('Você confirma a conclusão desta entrega?')) {
                    e.target.disabled = true;
                    e.target.textContent = 'Processando...';
                    await concluirRota(rotaId);
                }
            });
        });
    }

    async function concluirRota(id) {
        try {
            const response = await fetch(`${API_URL}/motorista/rotas/${id}/concluir`, { method: 'POST' });
            if (response.ok) {
                alert('Entrega concluída com sucesso!');
                fetchRotas(); // Recarrega a lista
            } else {
                throw new Error(await response.json().message);
            }
        } catch (error) {
            alert(`Erro: ${error.message}`);
            fetchRotas();
        }
    }

    fetchRotas();
});