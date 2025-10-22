import random
from faker import Faker
from datetime import datetime, timedelta
from app import app, db, CentroDistribuicao, Produto, Rota, User, Configuracao, Veiculo, Manutencao, MovimentacaoEstoque, Carga, CargaProduto, Alerta, Motorista

# --- CONFIGURAÇÃO ---
NUM_PRODUTOS = 50
NUM_VEICULOS = 40
NUM_CARGAS_E_ROTAS = 35
NUM_MANUTENCOES = 50
NUM_MOTORISTAS = 30

fake = Faker('pt_BR')

CENTROS = [
    {"nome": "CD São Paulo", "cidade": "Cajamar", "estado": "SP", "tipo": "CD", "latitude": -23.3619, "longitude": -46.8792},
    {"nome": "CD Minas Gerais", "cidade": "Betim", "estado": "MG", "tipo": "CD", "latitude": -19.9672, "longitude": -44.1958},
    {"nome": "CD Paraná", "cidade": "Curitiba", "estado": "PR", "tipo": "CD", "latitude": -25.4284, "longitude": -49.2733},
    {"nome": "CD Rio de Janeiro", "cidade": "Duque de Caxias", "estado": "RJ", "tipo": "CRD", "latitude": -22.7859, "longitude": -43.3108},
    {"nome": "CD Bahia", "cidade": "Feira de Santana", "estado": "BA", "tipo": "CRD", "latitude": -12.2669, "longitude": -38.9668},
]

PRODUTOS_EXEMPLO = [
    ("Fone de Ouvido Bluetooth", "ELE-"), ("Mouse sem Fio Gamer", "ELE-"),
    ("Monitor Ultrawide 34\"", "INF-"), ("Cadeira Gamer Ergonômica", "MOB-"),
]

VEICULOS_EXEMPLO = [
    ("Mercedes-Benz Sprinter", "Pequeno"), ("Renault Master", "Pequeno"),
    ("VW Delivery Express", "Médio"), ("Scania R450", "Grande"),
]

with app.app_context():
    print("Iniciando a população completa do banco de dados...")
    db.drop_all()
    db.create_all()

    print(f"1. Criando usuários e motoristas...")
    # Criar Admin
    admin_user = User(username='admin', role='admin')
    admin_user.set_password('admin')
    db.session.add(admin_user)

    # Criar Motoristas
    motoristas_db = []
    for i in range(NUM_MOTORISTAS):
        # Cria o User associado
        motorista_user = User(username=f'motorista{i+1}', role='motorista')
        motorista_user.set_password('12345')
        db.session.add(motorista_user)
        db.session.flush()

        # Cria a entidade Motorista
        motorista_details = Motorista(
            nome_completo=fake.name(),
            cnh=fake.unique.numerify(text='###########'),
            telefone=fake.phone_number(),
            user_id=motorista_user.id
        )
        motoristas_db.append(motorista_details)
        db.session.add(motorista_details)
    db.session.commit()
    
    print("2. Criando configurações de custo...")
    db.session.add_all([
        Configuracao(chave='CUSTO_KM_VEICULO_GRANDE', valor=6.00),
        Configuracao(chave='CUSTO_KM_VEICULO_MEDIO', valor=4.00),
        Configuracao(chave='CUSTO_KM_VEICULO_PEQUENO', valor=2.50)
    ])
    db.session.commit()

    print(f"3. Criando {len(CENTROS)} centros logísticos...")
    cds_db = [CentroDistribuicao(**cd_data) for cd_data in CENTROS]
    db.session.add_all(cds_db)
    db.session.commit()

    print(f"4. Criando {NUM_PRODUTOS} produtos e seus históricos iniciais...")
    produtos_db = []
    for i in range(NUM_PRODUTOS):
        nome_base, sku_prefix = random.choice(PRODUTOS_EXEMPLO)
        quantidade_inicial = random.randint(50, 200)
        produto = Produto(
            sku=f"{sku_prefix}{random.randint(1000, 9999)}", nome=f"{nome_base} Modelo {chr(65 + i % 10)}",
            quantidade=quantidade_inicial, cd_id=random.choice(cds_db).id
        )
        db.session.add(produto)
        db.session.flush()
        movimentacao = MovimentacaoEstoque(
            produto_id=produto.id, tipo='Entrada Inicial', quantidade_alterada=quantidade_inicial,
            quantidade_anterior=0, quantidade_nova=quantidade_inicial,
            usuario_responsavel='system_populate', referencia='Carga inicial de dados'
        )
        db.session.add(movimentacao)
        produtos_db.append(produto)
    db.session.commit()

    print(f"5. Criando {NUM_VEICULOS} veículos na frota...")
    veiculos_db = []
    for _ in range(NUM_VEICULOS):
        modelo, tipo = random.choice(VEICULOS_EXEMPLO)
        veiculo = Veiculo(
            placa=f"{fake.lexify(text='???').upper()}-{random.randint(1000, 9999)}",
            modelo=modelo, ano=random.randint(2018, 2024), tipo=tipo, status='Disponível'
        )
        veiculos_db.append(veiculo)
    db.session.add_all(veiculos_db)
    db.session.commit()

    print(f"6. Criando {NUM_CARGAS_E_ROTAS} cargas e movimentações de saída...")
    cargas_db = []
    for _ in range(NUM_CARGAS_E_ROTAS):
        origem, destino = random.sample(cds_db, 2)
        prazo_aleatorio = datetime.now() + timedelta(days=random.randint(2, 10))
        carga = Carga(origem_id=origem.id, destino_id=destino.id, status='Pendente', prazo_entrega=prazo_aleatorio)
        db.session.add(carga)
        db.session.flush()
        
        produtos_da_origem = [p for p in produtos_db if p.cd_id == origem.id and p.quantidade > 10]
        if not produtos_da_origem: continue
            
        for _ in range(random.randint(1, 3)):
            produto_para_carga = random.choice(produtos_da_origem)
            qtd = random.randint(1, 5)
            
            if produto_para_carga.quantidade >= qtd:
                cp = CargaProduto(carga_id=carga.id, produto_id=produto_para_carga.id, quantidade=qtd)
                quantidade_anterior = produto_para_carga.quantidade
                produto_para_carga.quantidade -= qtd
                quantidade_nova = produto_para_carga.quantidade
                movimentacao = MovimentacaoEstoque(
                    produto_id=produto_para_carga.id, tipo='Saída por Transferência', quantidade_alterada=-qtd,
                    quantidade_anterior=quantidade_anterior, quantidade_nova=quantidade_nova,
                    usuario_responsavel='system_populate', referencia=f'Carga #{carga.id}'
                )
                db.session.add(cp)
                db.session.add(movimentacao)
        cargas_db.append(carga)
    db.session.commit()

    print("7. Vinculando cargas a rotas e simulando entregas...")
    rotas_criadas = 0
    cargas_pendentes = Carga.query.filter_by(status='Pendente').all()
    veiculos_disponiveis = [v for v in veiculos_db if v.status == 'Disponível']
    
    for carga in cargas_pendentes:
        if not carga.produtos: continue
        if not veiculos_disponiveis or not motoristas_db: break

        veiculo = veiculos_disponiveis.pop(0)
        motorista = random.choice(motoristas_db)
        
        # CORREÇÃO APLICADA AQUI
        rota = Rota(
            motorista_id=motorista.id,
            status="Em Trânsito", 
            veiculo_id=veiculo.id, 
            carga_id=carga.id,
            distancia_km=random.uniform(100.0, 1000.0) # Adiciona distância simulada
        )
        carga.status = "Em Trânsito"
        veiculo.status = "Em Rota"
        db.session.add(rota)
        rotas_criadas += 1
    db.session.commit()
    print(f"{rotas_criadas} rotas criadas.")

    rotas_para_finalizar = Rota.query.filter_by(status='Em Trânsito').limit(int(rotas_criadas / 2)).all()
    print(f"Simulando {len(rotas_para_finalizar)} entregas concluídas...")
    for i, rota in enumerate(rotas_para_finalizar):
        rota.status = "Entregue"
        rota.carga.status = "Entregue"
        rota.veiculo.status = "Disponível"
        if i % 2 == 0: 
            rota.data_entrega = rota.carga.prazo_entrega + timedelta(days=1)
        else: 
            rota.data_entrega = rota.carga.prazo_entrega - timedelta(days=1)
    db.session.commit()

    print(f"8. Criando {NUM_MANUTENCOES} registros de manutenção...")
    for _ in range(NUM_MANUTENCOES):
        manutencao = Manutencao(
            veiculo_id=random.choice(veiculos_db).id,
            data=datetime.now() - timedelta(days=random.randint(5, 365)),
            descricao=random.choice(["Troca de óleo e filtros", "Revisão de freios", "Alinhamento"]),
            custo=round(random.uniform(300.0, 2500.0), 2)
        )
        db.session.add(manutencao)
    db.session.commit()

    print("\nPopulação concluída com sucesso! ✅")