document.addEventListener('DOMContentLoaded', function () {
    const API_URL = '/api';
    const modal = document.getElementById('motorista-modal');
    const modalTitle = document.getElementById('modal-title');
    const form = document.getElementById('motorista-form');
    const motoristaIdInput = document.getElementById('motorista-id');
    const usernameInput = document.getElementById('username-input');
    const passwordGroup = document.getElementById('password-group');

    const table = $('#data-table-motoristas').DataTable({
        ajax: { 
            url: `${API_URL}/motoristas`, 
            dataSrc: '',
            error: () => showToast('Erro ao carregar lista de motoristas.', 'error')
        },
        columns: [
            { data: 'nome_completo' },
            { data: 'user.username' },
            { data: 'cnh' },
            { data: 'telefone' },
            {
                data: null, orderable: false,
                render: (data, type, row) => `
                    <button class="btn-secondary edit-btn" data-id="${row.id}" title="Editar"><i class="fa-solid fa-edit"></i></button>
                    <button class="btn-secondary delete-btn" data-id="${row.id}" title="Excluir"><i class="fa-solid fa-trash"></i></button>
                `
            }
        ],
        language: { url: '/json/pt-BR.json' }
    });

    function openModalForCreate() {
        form.reset();
        motoristaIdInput.value = '';
        modalTitle.textContent = 'Adicionar Novo Motorista';
        usernameInput.disabled = false;
        passwordGroup.style.display = 'block';
        modal.style.display = 'flex';
    }

    function openModalForEdit(data) {
        form.reset();
        motoristaIdInput.value = data.id;
        modalTitle.textContent = 'Editar Motorista';
        
        document.getElementById('nome-completo-input').value = data.nome_completo;
        document.getElementById('cnh-input').value = data.cnh;
        document.getElementById('telefone-input').value = data.telefone;
        usernameInput.value = data.user.username;
        usernameInput.disabled = true; // Não permite alterar o usuário
        passwordGroup.style.display = 'none'; // Esconde o campo de senha na edição
        
        modal.style.display = 'flex';
    }

    document.getElementById('add-motorista-btn').addEventListener('click', openModalForCreate);
    document.getElementById('cancel-modal-btn').addEventListener('click', () => modal.style.display = 'none');
    window.addEventListener('click', (e) => {
        if (e.target === modal) modal.style.display = 'none';
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        showLoading();
        const id = motoristaIdInput.value;
        const isEditing = !!id;
        
        const motoristaData = {
            nome_completo: document.getElementById('nome-completo-input').value,
            cnh: document.getElementById('cnh-input').value,
            telefone: document.getElementById('telefone-input').value,
        };

        let url = `${API_URL}/motoristas`;
        let method = 'POST';

        if (isEditing) {
            url = `${API_URL}/motoristas/${id}`;
            method = 'PUT';
        } else {
            motoristaData.username = usernameInput.value;
            const password = document.getElementById('password-input').value;
            if (password) {
                motoristaData.password = password;
            }
        }

        try {
            const response = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(motoristaData)
            });
            const result = await response.json();
            if (response.ok) {
                modal.style.display = 'none';
                showToast(`Motorista ${isEditing ? 'atualizado' : 'cadastrado'} com sucesso!`, 'success');
                table.ajax.reload();
            } else {
                showToast(`Erro: ${result.message || 'Verifique os dados.'}`, 'error');
            }
        } catch (error) {
            showToast('Erro de conexão ao salvar motorista.', 'error');
        } finally {
            hideLoading();
        }
    });

    $('#data-table-motoristas tbody').on('click', '.edit-btn', function () {
        const data = table.row($(this).parents('tr')).data();
        openModalForEdit(data);
    });

    $('#data-table-motoristas tbody').on('click', '.delete-btn', function () {
        const id = $(this).data('id');
        const data = table.row($(this).parents('tr')).data();

        Swal.fire({
            title: 'Você tem certeza?',
            text: `Deseja realmente excluir o motorista ${data.nome_completo}? Esta ação é irreversível.`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#dc3545',
            cancelButtonColor: '#6c757d',
            confirmButtonText: 'Sim, excluir!',
            cancelButtonText: 'Cancelar',
            background: '#252830', color: '#ffffff'
        }).then(async (result) => {
            if (result.isConfirmed) {
                showLoading();
                try {
                    const response = await fetch(`${API_URL}/motoristas/${id}`, { method: 'DELETE' });
                    if (response.ok) {
                        showToast('Motorista excluído com sucesso!', 'success');
                        table.ajax.reload();
                    } else {
                        const error = await response.json();
                        showToast(`Erro: ${error.message || 'Não foi possível excluir.'}`, 'error');
                    }
                } catch (error) {
                    showToast('Erro de conexão ao excluir motorista.', 'error');
                } finally {
                    hideLoading();
                }
            }
        });
    });
});