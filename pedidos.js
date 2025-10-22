document.addEventListener('DOMContentLoaded', function () {
    const API_URL = '/api';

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
            { 
                data: 'carga', 
                render: (data) => data ? `Carga #${data.id} (${data.origem.cidade} -> ${data.destino.cidade})` : 'N/A' 
            },
            { data: 'motorista.nome_completo' },
            { data: 'status', render: data => `<span class="status ${data.replace(/\s+/g, '')}">${data}</span>` },
            { data: 'data_criacao', render: data => new Date(data).toLocaleDateString('pt-BR') },
            { data: 'veiculo.placa' },
            { 
                data: null, 
                orderable: false,
                render: function(data, type, row) {
                    return `<a href="/detalhes_rota.html?id=${row.id}" class="btn-secondary" title="Ver Detalhes da Rota">
                                <i class="fa-solid fa-eye"></i>
                            </a>`;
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
});