document.addEventListener('DOMContentLoaded', function() {
    const loginForm = document.getElementById('login-form');
    const errorMessage = document.getElementById('error-message');

    loginForm.addEventListener('submit', async function(event) {
        event.preventDefault();
        
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;

        try {
            const response = await fetch('/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            const data = await response.json();

            if (response.ok) {
                // Redirecionamento baseado na função (role) do usuário
                if (data.user && data.user.role === 'motorista') {
                    window.location.href = '/motorista.html';
                } else {
                    window.location.href = '/index.html';
                }
            } else {
                errorMessage.textContent = data.message || 'Erro ao fazer login.';
                errorMessage.style.display = 'block';
            }
        } catch (error) {
            errorMessage.textContent = 'Erro de conexão com o servidor.';
            errorMessage.style.display = 'block';
        }
    });
});