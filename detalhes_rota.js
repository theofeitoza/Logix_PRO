document.addEventListener('DOMContentLoaded', function () {
    const API_URL = '/api';
    const urlParams = new URLSearchParams(window.location.search);
    const rotaId = urlParams.get('id');
    let map = null;

    if (!rotaId) {
        document.getElementById('main-title').textContent = 'ID da Rota não fornecido!';
        return;
    }

    async function fetchRotaDetails() {
        showLoading();
        try {
            const response = await fetch(`${API_URL}/rotas/${rotaId}`);
            if (!response.ok) {
                throw new Error('Não foi possível carregar os detalhes da rota.');
            }
            const data = await response.json();
            populatePage(data);
            initializeMap(data.carga.origem, data.carga.destino);
        } catch (error) {
            showToast(error.message, 'error');
            document.getElementById('main-title').textContent = 'Erro ao Carregar Rota';
        } finally {
            hideLoading();
        }
    }

    function populatePage(data) {
        document.getElementById('main-title').textContent = `Detalhes da Rota #${data.id}`;
        
        // Carga Info
        document.getElementById('carga-status').innerHTML = `<span class="status ${data.carga.status.replace(/\s+/g, '')}">${data.carga.status}</span>`;
        document.getElementById('carga-origem').textContent = `${data.carga.origem.nome} (${data.carga.origem.cidade}/${data.carga.origem.estado})`;
        document.getElementById('carga-destino').textContent = `${data.carga.destino.nome} (${data.carga.destino.cidade}/${data.carga.destino.estado})`;
        document.getElementById('carga-data').textContent = new Date(data.data_criacao).toLocaleString('pt-BR');
        document.getElementById('carga-prazo').textContent = data.carga.prazo_entrega ? new Date(data.carga.prazo_entrega).toLocaleDateString('pt-BR') : 'Não definido';

        // Produtos
        const productBody = document.getElementById('product-list-body');
        productBody.innerHTML = '';
        data.carga.produtos.forEach(item => {
            productBody.innerHTML += `
                <tr>
                    <td>${item.produto.sku}</td>
                    <td>${item.produto.nome}</td>
                    <td>${item.quantidade}</td>
                </tr>
            `;
        });

        // Motorista Info
        document.getElementById('motorista-nome').textContent = data.motorista.nome_completo;
        document.getElementById('motorista-cnh').textContent = data.motorista.cnh;
        document.getElementById('motorista-telefone').textContent = data.motorista.telefone || 'Não informado';

        // Veículo Info
        document.getElementById('veiculo-placa').textContent = data.veiculo.placa;
        document.getElementById('veiculo-modelo').textContent = data.veiculo.modelo;
        document.getElementById('veiculo-tipo').textContent = data.veiculo.tipo;
    }

    async function initializeMap(origem, destino) {
        if (!map) {
            map = L.map('map-container').setView([origem.latitude, origem.longitude], 13);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            }).addTo(map);
        }

        const origemLatLng = [origem.latitude, origem.longitude];
        const destinoLatLng = [destino.latitude, destino.longitude];

        L.marker(origemLatLng).addTo(map).bindPopup(`<b>Origem:</b><br>${origem.nome}`);
        L.marker(destinoLatLng).addTo(map).bindPopup(`<b>Destino:</b><br>${destino.nome}`);

        // Otimização da rota
        try {
            const response = await fetch(`${API_URL}/rotas/otimizar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ origem_id: origem.id, destino_id: destino.id })
            });
            if (!response.ok) throw new Error();

            const rotaData = await response.json();
            const latLngs = rotaData.segmentos[0].geometria.map(c => [c[1], c[0]]);
            const routeLine = L.polyline(latLngs, { color: 'var(--primary-color)', weight: 5 }).addTo(map);
            map.fitBounds(routeLine.getBounds(), { padding: [50, 50] });
        } catch (error) {
            console.error("Não foi possível desenhar a rota otimizada. Mostrando linha reta.");
            L.polyline([origemLatLng, destinoLatLng], { color: 'var(--color-red)', weight: 3, dashArray: '5, 10' }).addTo(map);
            map.fitBounds([origemLatLng, destinoLatLng], { padding: [50, 50] });
        }
    }

    fetchRotaDetails();
});