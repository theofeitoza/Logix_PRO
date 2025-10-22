document.addEventListener('DOMContentLoaded', function () {
    const API_URL = '/api';
    const mapModal = document.getElementById('map-modal');
    const cancelMapModalBtn = document.getElementById('cancel-map-modal-btn');
    let map = null; // Variável para manter a instância do mapa

    const table = $('#data-table-pedidos').DataTable({
        ajax: {
            url: `${API_URL}/rotas`,
            dataSrc: '',
            error: function (xhr, error, thrown) {
                showToast('Erro ao carregar dados de pedidos.', 'error');
            }
        },
        columns: [
            { data: 'id', render: data => `#${data}` },
            { data: 'carga', render: (data) => `Carga #${data.id} (${data.origem.cidade} -> ${data.destino.cidade})` },
            { data: 'motorista_nome' },
            { data: 'status', render: data => `<span class="status ${data.replace(/\s+/g, '')}">${data}</span>` },
            { data: 'data_criacao', render: data => new Date(data).toLocaleDateString('pt-BR') },
            { data: 'veiculo.placa' },
            { 
                data: null, 
                orderable: false,
                render: function(data, type, row) {
                    // Adiciona o botão com data-attributes para obter os IDs de origem e destino
                    return `<button class="btn-secondary map-btn" 
                                    data-rota-id="${row.id}"
                                    data-origem-id="${row.carga.origem.id}" 
                                    data-destino-id="${row.carga.destino.id}">
                                <i class="fa-solid fa-map-location-dot"></i>
                            </button>`;
                }
            }
        ],
        language: { url: '/json/pt-BR.json' },
        searching: true,
        lengthChange: false,
        pageLength: 10,
        order: [[4, 'desc']]
    });
    
    const searchInput = document.querySelector('.filters input[type="text"]');
    if (searchInput) {
        searchInput.addEventListener('keyup', function() {
            table.search(this.value).draw();
        });
    }

    // Lógica para o modal do mapa
    $('#data-table-pedidos tbody').on('click', '.map-btn', async function () {
        const rotaId = $(this).data('rota-id');
        const origemId = $(this).data('origem-id');
        const destinoId = $(this).data('destino-id');
        
        document.getElementById('map-modal-title').textContent = `Visualização da Rota #${rotaId}`;
        document.getElementById('map-info-content').innerHTML = '<div class="spinner"></div>';
        mapModal.style.display = 'flex';

        // Inicializa o mapa se ainda não foi
        if (!map) {
            map = L.map('map-container').setView([-15.79, -47.88], 4);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map);
        } else {
             // Limpa camadas antigas
            map.eachLayer(function (layer) {
                if (!!layer.toGeoJSON) {
                    map.removeLayer(layer);
                }
            });
        }
        
        try {
            const response = await fetch(`${API_URL}/rotas/otimizar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ origem_id: origemId, destino_id: destinoId })
            });
            if (!response.ok) throw new Error('Falha ao calcular a rota.');

            const rotaData = await response.json();
            
            // Desenha a rota no mapa
            const latLngs = rotaData.segmentos[0].geometria.map(c => [c[1], c[0]]);
            const routeLine = L.polyline(latLngs, { color: 'var(--primary-color)', weight: 5 }).addTo(map);
            map.fitBounds(routeLine.getBounds(), { padding: [50, 50] });

            // Adiciona marcadores de início e fim
            L.marker(latLngs[0]).addTo(map).bindPopup(`Origem: ${rotaData.segmentos[0].origem}`);
            L.marker(latLngs[latLngs.length - 1]).addTo(map).bindPopup(`Destino: ${rotaData.segmentos[0].destino}`);

            // Atualiza o painel de informações
            document.getElementById('map-info-content').innerHTML = `
                <p><strong>Distância:</strong> ${rotaData.distancia_total.toFixed(2)} km</p>
                <p><strong>Duração Estimada:</strong> ${formatDuration(rotaData.duracao_total)}</p>
                <p><strong>Custo Estimado:</strong> R$ ${rotaData.custo_total.toFixed(2)}</p>
            `;

        } catch (error) {
            document.getElementById('map-info-content').innerHTML = `<p class="error-message">${error.message}</p>`;
        }
    });

    cancelMapModalBtn.addEventListener('click', () => {
        mapModal.style.display = 'none';
    });

    function formatDuration(totalSeconds) {
        const minutes = Math.floor((totalSeconds / 60) % 60);
        const hours = Math.floor((totalSeconds / (60 * 60)) % 24);
        const days = Math.floor(totalSeconds / (60 * 60 * 24));
        let result = '';
        if (days > 0) result += `${days}d `;
        if (hours > 0) result += `${hours}h `;
        if (minutes > 0) result += `${minutes}m`;
        return result.trim() || 'N/A';
    }
});