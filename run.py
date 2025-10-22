from app import app, socketio, db

if __name__ == '__main__':
    with app.app_context():
        # Garante que todas as tabelas sejam criadas se o banco de dados não existir
        db.create_all()
        
        # Garante que o usuário admin exista ao iniciar.
        from app import User # Importa o modelo User aqui dentro para evitar importação circular
        if not User.query.filter_by(username='admin').first():
            new_admin = User(username='admin', role='admin')
            new_admin.set_password('admin')
            db.session.add(new_admin)
            db.session.commit()
            print(">>> Usuário 'admin' padrão criado.")
            
    # Inicia o servidor usando o SocketIO para manter o suporte a WebSockets
    # use_reloader=True garante que o servidor reinicie APENAS quando você salvar seus próprios arquivos.
    socketio.run(app, debug=True, use_reloader=True)