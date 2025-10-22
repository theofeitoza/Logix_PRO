document.addEventListener('DOMContentLoaded', function () {
    const sidebarContainer = document.querySelector('.sidebar');

    function createGlobalElements() {
        const notificationContainer = document.createElement('div');
        notificationContainer.id = 'notification-container';
        document.body.appendChild(notificationContainer);

        const loadingOverlay = document.createElement('div');
        loadingOverlay.id = 'loading-overlay';
        loadingOverlay.innerHTML = '<div class="spinner"></div>';
        document.body.appendChild(loadingOverlay);
    }

    window.showToast = function(message, type = 'info') {
        const container = document.getElementById('notification-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        container.appendChild(toast);
        setTimeout(() => toast.classList.add('show'), 10);
        setTimeout(() => {
            toast.classList.remove('show');
            toast.addEventListener('transitionend', () => toast.remove());
        }, 5000);
    }

    window.showLoading = function() { document.getElementById('loading-overlay').style.display = 'flex'; }
    window.hideLoading = function() { document.getElementById('loading-overlay').style.display = 'none'; }
    
    fetch('/check_auth')
        .then(response => response.json())
        .then(data => {
            if (!data.is_authenticated) {
                if (!window.location.pathname.endsWith('login.html') && !window.location.pathname.endsWith('motorista.html')) {
                    window.location.href = '/login.html';
                }
            } else {
                if (sidebarContainer) {
                    buildSidebar();
                }
            }
        });

    function buildSidebar() {
        const menuItems = [
            { href: 'index.html', icon: 'fa-table-columns', text: 'Dashboard' },
            { href: 'kpis.html', icon: 'fa-tachometer-alt', text: 'KPIs Avançados' },
            { href: 'financeiro.html', icon: 'fa-wallet', text: 'Financeiro' },
            { href: 'pedidos.html', icon: 'fa-box-open', text: 'Pedidos' },
            { href: 'cargas.html', icon: 'fa-boxes-packing', text: 'Cargas' },
            { href: 'transporte.html', icon: 'fa-truck', text: 'Transporte' },
            { href: 'estoque.html', icon: 'fa-warehouse', text: 'Estoque' },
            { href: 'frota.html', icon: 'fa-car-side', text: 'Frota' },
            { href: 'motoristas.html', icon: 'fa-id-card', text: 'Motoristas' }, // <-- NOVO ITEM AQUI
            { href: 'relatorios.html', icon: 'fa-chart-pie', text: 'Relatórios' },
            { href: 'configuracoes.html', icon: 'fa-gear', text: 'Configurações' }
        ];
        const currentPath = window.location.pathname.split('/').pop();
        const sidebarHTML = `
            <div class="logo"><i class="fa-solid fa-truck-fast"></i> Logix PRO</div>
            <nav>
                <ul>
                    ${menuItems.map(item => `
                        <li><a href="${item.href}" class="${(currentPath === item.href || (currentPath === '' && item.href === 'index.html')) ? 'active' : ''}">
                            <i class="fa-solid ${item.icon}"></i> ${item.text}
                        </a></li>`).join('')}
                </ul>
            </nav>
            <div class="sidebar-footer">
                <a href="#" id="logout-btn"><i class="fa-solid fa-right-from-bracket"></i> Sair</a>
            </div>`;
        sidebarContainer.innerHTML = sidebarHTML;
        document.getElementById('logout-btn').addEventListener('click', async (e) => {
            e.preventDefault();
            await fetch('/logout', { method: 'POST' });
            window.location.href = '/login.html';
        });
    }

    const timeElement = document.getElementById('current-time');
    if (timeElement) {
        function updateTime() {
            const now = new Date();
            const options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' };
            timeElement.textContent = now.toLocaleDateString('pt-BR', options);
        }
        setInterval(updateTime, 60000);
        updateTime();
    }
    
    createGlobalElements();
});