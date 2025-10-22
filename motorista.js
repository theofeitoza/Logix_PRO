document.addEventListener('DOMContentLoaded', function() {
    const API_URL = '/api';
    const rotasContainer = document.getElementById('rotas-container');

    // Função de logout permanece a mesma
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

        // MELHORIA: Usando SweetAlert para confirmação
        document.querySelectorAll('.concluir-btn').forEach(btn => {
            btn.addEventListener('click', e => {
                const rotaId = e.target.dataset.id;
                
                Swal.fire({
                    title: 'Confirmar Entrega',
                    text: "Você confirma a conclusão desta entrega?",
                    icon: 'question',
                    showCancelButton: true,
                    confirmButtonColor: '#007bff',
                    cancelButtonColor: '#6c757d',
                    confirmButtonText: 'Sim, confirmar!',
                    cancelButtonText: 'Cancelar',
                    background: '#252830',
                    color: '#ffffff'
                }).then((result) => {
                    if (result.isConfirmed) {
                        const targetButton = e.target;
                        targetButton.disabled = true;
                        targetButton.textContent = 'Processando...';
                        concluirRota(rotaId, targetButton);
                    }
                });
            });
        });
    }

    // MELHORIA: Usando showToast para feedback
    async function concluirRota(id, buttonElement) {
        try {
            const response = await fetch(`${API_URL}/motorista/rotas/${id}/concluir`, { method: 'POST' });
            if (response.ok) {
                // Como não temos a função showToast aqui, usamos alert por enquanto,
                // mas o ideal seria ter um arquivo de utilitários JS compartilhado.
                alert('Entrega concluída com sucesso!');
                fetchRotas(); // Recarrega a lista
            } else {
                const errorData = await response.json();
                throw new Error(errorData.message || 'Falha ao concluir a rota.');
            }
        } catch (error) {
            alert(`Erro: ${error.message}`);
            // Habilita o botão novamente em caso de erro
            if (buttonElement) {
                buttonElement.disabled = false;
                buttonElement.textContent = 'Confirmar Entrega';
            }
        }
    }

    // Carrega as rotas ao iniciar a página
    fetchRotas();
    
    // Injeção do SweetAlert se não estiver presente
    if (typeof Swal === 'undefined') {
        let script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/sweetalert2@11';
        document.head.appendChild(script);
    }
});