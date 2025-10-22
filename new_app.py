import os
import random
from flask import Flask, request, jsonify, send_from_directory
from flask_sqlalchemy import SQLAlchemy
from flask_cors import CORS
from datetime import datetime, timedelta
from flask_login import LoginManager, UserMixin, login_user, logout_user, login_required, current_user
from flask_bcrypt import Bcrypt
from sqlalchemy.orm import joinedload
from flask_socketio import SocketIO
from flask_marshmallow import Marshmallow
from marshmallow import fields, ValidationError
from functools import wraps
from werkzeug.utils import secure_filename

# --- CONFIGURAÇÃO INICIAL ---
basedir = os.path.abspath(os.path.dirname(__file__))
app = Flask(__name__, static_folder='.', static_url_path='')
CORS(app, supports_credentials=True)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'uma-chave-secreta-muito-segura-para-desenvolvimento')
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///' + os.path.join(basedir, 'logix.db')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['UPLOAD_FOLDER'] = os.path.join(basedir, 'uploads')

db = SQLAlchemy(app)
bcrypt = Bcrypt(app)
ma = Marshmallow(app)
socketio = SocketIO(app, cors_allowed_origins="*")
login_manager = LoginManager(app)
login_manager.login_view = 'serve_root'

# --- MODELOS DO BANCO DE DADOS ---
class User(UserMixin, db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(150), unique=True, nullable=False)
    password_hash = db.Column(db.String(150), nullable=False)
    role = db.Column(db.String(20), nullable=False, default='admin')
    def set_password(self, password): self.password_hash = bcrypt.generate_password_hash(password).decode('utf-8')
    def check_password(self, password): return bcrypt.check_password_hash(self.password_hash, password)

class Configuracao(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    chave = db.Column(db.String(50), unique=True, nullable=False)
    valor = db.Column(db.Float, nullable=False)

class CentroDistribuicao(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    nome = db.Column(db.String(100), unique=True, nullable=False)
    cidade = db.Column(db.String(100), nullable=False)
    estado = db.Column(db.String(2), nullable=False)
    tipo = db.Column(db.String(3), nullable=False)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)

class Produto(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    sku = db.Column(db.String(50), unique=True, nullable=False)
    nome = db.Column(db.String(100), nullable=False)
    quantidade = db.Column(db.Integer, nullable=False)
    cd_id = db.Column(db.Integer, db.ForeignKey('centro_distribuicao.id'), nullable=False)
    centro = db.relationship('CentroDistribuicao')
    movimentacoes = db.relationship('MovimentacaoEstoque', backref='produto', lazy='dynamic', cascade="all, delete-orphan")

class Veiculo(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    placa = db.Column(db.String(10), unique=True, nullable=False)
    modelo = db.Column(db.String(50), nullable=False)
    ano = db.Column(db.Integer, nullable=False)
    tipo = db.Column(db.String(20), nullable=False)
    status = db.Column(db.String(30), nullable=False, default='Disponível')
    manutencoes = db.relationship('Manutencao', backref='veiculo', lazy='dynamic', cascade="all, delete-orphan")

class Manutencao(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    veiculo_id = db.Column(db.Integer, db.ForeignKey('veiculo.id'), nullable=False)
    data = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    descricao = db.Column(db.Text, nullable=False)
    custo = db.Column(db.Float, nullable=False)

class MovimentacaoEstoque(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    produto_id = db.Column(db.Integer, db.ForeignKey('produto.id'), nullable=False)
    data_hora = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
    tipo = db.Column(db.String(50), nullable=False)
    quantidade_alterada = db.Column(db.Integer, nullable=False)
    quantidade_anterior = db.Column(db.Integer, nullable=False)
    quantidade_nova = db.Column(db.Integer, nullable=False)
    usuario_responsavel = db.Column(db.String(150), nullable=False)
    referencia = db.Column(db.String(100), nullable=True)

class Carga(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    data_criacao = db.Column(db.DateTime, default=datetime.utcnow)
    origem_id = db.Column(db.Integer, db.ForeignKey('centro_distribuicao.id'), nullable=False)
    destino_id = db.Column(db.Integer, db.ForeignKey('centro_distribuicao.id'), nullable=False)
    status = db.Column(db.String(30), nullable=False, default='Pendente')
    prazo_entrega = db.Column(db.DateTime, nullable=True)
    origem = db.relationship('CentroDistribuicao', foreign_keys=[origem_id])
    destino = db.relationship('CentroDistribuicao', foreign_keys=[destino_id])
    produtos = db.relationship('CargaProduto', backref='carga', cascade="all, delete-orphan")

class CargaProduto(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    carga_id = db.Column(db.Integer, db.ForeignKey('carga.id'), nullable=False)
    produto_id = db.Column(db.Integer, db.ForeignKey('produto.id'), nullable=False)
    quantidade = db.Column(db.Integer, nullable=False)
    produto = db.relationship('Produto')

class Rota(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    motorista_nome = db.Column(db.String(100), nullable=False)
    status = db.Column(db.String(50), nullable=False)
    data_criacao = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    data_entrega = db.Column(db.DateTime, nullable=True)
    veiculo_id = db.Column(db.Integer, db.ForeignKey('veiculo.id'), nullable=False)
    veiculo = db.relationship('Veiculo')
    motorista_user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    motorista = db.relationship('User')
    carga_id = db.Column(db.Integer, db.ForeignKey('carga.id'), unique=True, nullable=False)
    carga = db.relationship('Carga', backref=db.backref('rota', uselist=False))

class Documento(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    filename = db.Column(db.String(255), nullable=False)
    filepath = db.Column(db.String(255), nullable=False)
    data_upload = db.Column(db.DateTime, default=datetime.utcnow)
    carga_id = db.Column(db.Integer, db.ForeignKey('carga.id'), nullable=True)
    manutencao_id = db.Column(db.Integer, db.ForeignKey('manutencao.id'), nullable=True)
    carga = db.relationship('Carga', backref='documentos')
    manutencao = db.relationship('Manutencao', backref='documentos')

class Alerta(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    tipo = db.Column(db.String(50), nullable=False)
    mensagem = db.Column(db.String(255), nullable=False)
    data_criacao = db.Column(db.DateTime, default=datetime.utcnow)
    resolvido = db.Column(db.Boolean, default=False)
    entidade_id = db.Column(db.Integer)

# --- SCHEMAS ---
class UserSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = User; exclude = ('password_hash',)
class CentroDistribuicaoSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = CentroDistribuicao
class VeiculoSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = Veiculo
class ManutencaoSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = Manutencao; include_fk = True
class MovimentacaoEstoqueSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = MovimentacaoEstoque; include_fk = True
class ProdutoSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = Produto
    centro = fields.Nested(CentroDistribuicaoSchema, dump_only=True)
    cd_id = fields.Int()
class RotaSimpleSchema(ma.SQLAlchemyAutoSchema):
     class Meta: model = Rota; fields = ('id', 'motorista_nome', 'status')
class CargaProdutoSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = CargaProduto; include_fk = True
    produto = fields.Nested(ProdutoSchema, dump_only=True)
class CargaSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = Carga; include_fk = True
    origem = fields.Nested(CentroDistribuicaoSchema, dump_only=True)
    destino = fields.Nested(CentroDistribuicaoSchema, dump_only=True)
    produtos = fields.Nested(CargaProdutoSchema, many=True)
    rota = fields.Nested(RotaSimpleSchema, dump_only=True)
    prazo_entrega = fields.DateTime(format='%Y-%m-%d')
class RotaSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = Rota; include_fk = True
    veiculo = fields.Nested(VeiculoSchema, dump_only=True)
    carga = fields.Nested(CargaSchema, dump_only=True)
    motorista = fields.Nested(UserSchema, dump_only=True)
class AlertaSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = Alerta
class DocumentoSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = Documento; include_fk = True
# Instâncias
user_schema = UserSchema(); users_schema = UserSchema(many=True)
produto_schema = ProdutoSchema(); produtos_schema = ProdutoSchema(many=True)
carga_schema = CargaSchema(); cargas_schema = CargaSchema(many=True)
rota_schema = RotaSchema(); rotas_schema = RotaSchema(many=True)
alerta_schema = AlertaSchema(); alertas_schema = AlertaSchema(many=True)
veiculo_schema = VeiculoSchema(); veiculos_schema = VeiculoSchema(many=True)
manutencao_schema = ManutencaoSchema(); manutencoes_schema = ManutencaoSchema(many=True)
documento_schema = DocumentoSchema(); documentos_schema = DocumentoSchema(many=True)

# --- FUNÇÕES AUXILIARES E DECORATORS ---
@login_manager.user_loader
def load_user(user_id):
    return db.session.get(User, int(user_id))

def role_required(role_name):
    def decorator(f):
        @wraps(f)
        def decorated_function(*args, **kwargs):
            if not current_user.is_authenticated or current_user.role != role_name:
                return jsonify({"message": "Acesso não autorizado para esta função."}), 403
            return f(*args, **kwargs)
        return decorated_function
    return decorator

# --- ROTAS DE AUTENTICAÇÃO E PERFIL ---
@app.route('/login', methods=['POST'])
def login():
    data = request.get_json()
    user = User.query.filter_by(username=data.get('username')).first()
    if user and user.check_password(data.get('password')):
        login_user(user)
        return jsonify({"message": "Login bem-sucedido!", "user": {"username": user.username, "role": user.role}})
    return jsonify({"message": "Usuário ou senha inválidos."}), 401

@app.route('/logout', methods=['POST'])
@login_required
def logout():
    logout_user()
    return jsonify({"message": "Logout bem-sucedido!"})

@app.route('/check_auth')
def check_auth():
    role = current_user.role if current_user.is_authenticated else None
    return jsonify({"is_authenticated": current_user.is_authenticated, "role": role})

@app.route('/api/users', methods=['GET'])
@login_required
@role_required('admin')
def get_users():
    users = User.query.all()
    return jsonify(users_schema.dump(users))

# --- ROTAS DE API: ESTOQUE ---
@app.route('/api/estoque', methods=['GET', 'POST'])
@login_required
@role_required('admin')
def gerenciar_estoque():
    if request.method == 'POST':
        data = request.get_json()
        try:
            produto_existente = Produto.query.filter_by(sku=data.get('sku')).first()
            if produto_existente:
                return jsonify({"message": f"SKU '{data.get('sku')}' já existe."}), 409
            
            novo_produto = produto_schema.load(data)
            db.session.add(novo_produto)
            db.session.flush()
            
            movimentacao = MovimentacaoEstoque(
                produto_id=novo_produto.id, tipo='Entrada Inicial', quantidade_alterada=novo_produto.quantidade,
                quantidade_anterior=0, quantidade_nova=novo_produto.quantidade,
                usuario_responsavel=current_user.username, referencia='Criação de produto'
            )
            db.session.add(movimentacao)
            db.session.commit()
            return jsonify(produto_schema.dump(novo_produto)), 201
        except ValidationError as err:
            return jsonify(err.messages), 400
    else: # GET
        produtos = Produto.query.options(joinedload(Produto.centro)).all()
        return jsonify(produtos_schema.dump(produtos))

@app.route('/api/estoque/<int:id>', methods=['PUT'])
@login_required
@role_required('admin')
def atualizar_estoque(id):
    produto = db.session.get(Produto, id)
    if not produto: return jsonify({"message": "Produto não encontrado."}), 404
    
    data = request.get_json()
    if 'quantidade' not in data: return jsonify({"message": "O campo 'quantidade' é obrigatório."}), 400

    quantidade_anterior = produto.quantidade
    try:
        nova_quantidade = int(data['quantidade'])
        if nova_quantidade < 0: raise ValueError
    except (ValueError, TypeError):
        return jsonify({"message": "Quantidade inválida."}), 400

    produto.quantidade = nova_quantidade
    movimentacao = MovimentacaoEstoque(
        produto_id=produto.id, tipo='Ajuste Manual', quantidade_alterada=nova_quantidade - quantidade_anterior,
        quantidade_anterior=quantidade_anterior, quantidade_nova=nova_quantidade,
        usuario_responsavel=current_user.username, referencia='Atualização via interface'
    )
    db.session.add(movimentacao)
    db.session.commit()
    return jsonify(produto_schema.dump(produto))

# --- ROTAS DE API: CARGAS ---
@app.route('/api/cargas', methods=['GET', 'POST'])
@login_required
@role_required('admin')
def gerenciar_cargas():
    if request.method == 'POST':
        data = request.get_json()
        try:
            if not all(k in data for k in ['origem_id', 'destino_id', 'produtos']) or not data['produtos']:
                raise ValidationError("Dados da carga incompletos.")
            if data['origem_id'] == data['destino_id']:
                raise ValidationError("Origem e destino não podem ser iguais.")
            prazo = datetime.strptime(data.get('prazo_entrega'), '%Y-%m-%d') if data.get('prazo_entrega') else None
            nova_carga = Carga(origem_id=data['origem_id'], destino_id=data['destino_id'], prazo_entrega=prazo)
            db.session.add(nova_carga)
            db.session.flush()
            for item in data['produtos']:
                produto = db.session.get(Produto, item['produto_id'])
                if not produto or produto.quantidade < item['quantidade']:
                    db.session.rollback(); return jsonify({"message": f"Estoque insuficiente para {produto.sku if produto else 'desconhecido'}"}), 400
                quantidade_anterior = produto.quantidade
                produto.quantidade -= item['quantidade']
                movimentacao = MovimentacaoEstoque(
                    produto_id=produto.id, tipo='Saída por Transferência', quantidade_alterada=-item['quantidade'],
                    quantidade_anterior=quantidade_anterior, quantidade_nova=produto.quantidade,
                    usuario_responsavel=current_user.username, referencia=f"Carga #{nova_carga.id}"
                )
                db.session.add(movimentacao)
                db.session.add(CargaProduto(carga=nova_carga, produto_id=produto.id, quantidade=item['quantidade']))
            db.session.commit()
            return jsonify(carga_schema.dump(nova_carga)), 201
        except ValidationError as err:
            db.session.rollback(); return jsonify({"message": str(err)}), 400
    else: # GET
        cargas = Carga.query.options(joinedload(Carga.origem), joinedload(Carga.destino)).order_by(Carga.data_criacao.desc()).all()
        return jsonify(cargas_schema.dump(cargas))

# --- ROTAS DE API: ROTAS ---
@app.route('/api/rotas', methods=['GET', 'POST'])
@login_required
@role_required('admin')
def gerenciar_rotas():
    if request.method == 'POST':
        data = request.get_json()
        try:
            carga = db.session.get(Carga, data.get('carga_id'))
            veiculo = db.session.get(Veiculo, data.get('veiculo_id'))
            motorista = db.session.get(User, data.get('motorista_user_id'))
            if not all([carga, veiculo, motorista]): return jsonify({"message":"Dados inválidos (Carga, Veículo ou Motorista não encontrado)."}), 404
            if carga.status != 'Pendente': return jsonify({"message": "Esta carga já está em uma rota."}), 409
            if veiculo.status != 'Disponível': return jsonify({"message": "Veículo não está disponível."}), 409
            if motorista.role != 'motorista': return jsonify({"message": "Usuário selecionado não é um motorista."}), 400
            nova_rota = Rota(
                motorista_nome=motorista.username, motorista_user_id=motorista.id,
                status="Em Trânsito", veiculo_id=veiculo.id, carga_id=carga.id
            )
            carga.status = "Em Trânsito"
            veiculo.status = "Em Rota"
            db.session.add(nova_rota)
            db.session.commit()
            return jsonify(rota_schema.dump(nova_rota)), 201
        except Exception as e:
            db.session.rollback(); return jsonify({"message": f"Erro interno: {str(e)}"}), 500
    else: # GET
        rotas = Rota.query.order_by(Rota.data_criacao.desc()).all()
        return jsonify(rotas_schema.dump(rotas))

# --- ROTAS DE API: MOTORISTA ---
@app.route('/api/motorista/rotas', methods=['GET'])
@login_required
@role_required('motorista')
def get_rotas_motorista():
    rotas = Rota.query.filter_by(motorista_user_id=current_user.id, status="Em Trânsito").all()
    return jsonify(rotas_schema.dump(rotas))

@app.route('/api/motorista/rotas/<int:id>/concluir', methods=['POST'])
@login_required
@role_required('motorista')
def concluir_rota_motorista(id):
    rota = db.session.get(Rota, id)
    if not rota or rota.motorista_user_id != current_user.id:
        return jsonify({"message": "Rota não encontrada ou não pertence a este motorista."}), 404
    rota.status = "Entregue"
    rota.carga.status = "Entregue"
    rota.veiculo.status = "Disponível"
    rota.data_entrega = datetime.utcnow()
    db.session.commit()
    return jsonify({"message": "Rota concluída com sucesso!"})

# --- ROTAS DE API: DOCUMENTOS ---
@app.route('/api/upload', methods=['POST'])
@login_required
def upload_documento():
    if 'file' not in request.files: return jsonify({"message": "Nenhum arquivo enviado."}), 400
    file = request.files['file']
    if file.filename == '': return jsonify({"message": "Nome de arquivo inválido."}), 400

    filename = secure_filename(file.filename)
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    file.save(filepath)
    
    novo_documento = Documento(filename=filename, filepath=filepath)
    if request.form.get('carga_id'): novo_documento.carga_id = request.form.get('carga_id')
    if request.form.get('manutencao_id'): novo_documento.manutencao_id = request.form.get('manutencao_id')
    
    db.session.add(novo_documento)
    db.session.commit()
    return jsonify(documento_schema.dump(novo_documento)), 201

@app.route('/uploads/<filename>')
@login_required
def get_uploaded_file(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

@app.route('/api/documentos/carga/<int:id>', methods=['GET'])
@login_required
def get_documentos_carga(id):
    docs = Documento.query.filter_by(carga_id=id).all()
    return jsonify(documentos_schema.dump(docs))

# --- ROTAS DE API: KPIS E RELATÓRIOS ---
@app.route('/api/kpis/avancados', methods=['GET'])
@login_required
@role_required('admin')
def get_kpis_avancados():
    total_veiculos = Veiculo.query.count()
    status_frota = db.session.query(Veiculo.status, db.func.count(Veiculo.id)).group_by(Veiculo.status).all()
    rotas_concluidas = Rota.query.filter(Rota.status == 'Entregue', Rota.carga.has(Carga.prazo_entrega != None)).all()
    total_entregas_com_prazo = len(rotas_concluidas)
    entregas_no_prazo = sum(1 for r in rotas_concluidas if r.data_entrega and r.data_entrega.date() <= r.carga.prazo_entrega.date())
    otif = (entregas_no_prazo / total_entregas_com_prazo * 100) if total_entregas_com_prazo > 0 else 0
    return jsonify({
        'ocupacao_frota': dict(status_frota), 'total_veiculos': total_veiculos,
        'otif': {'percentual': round(otif, 2), 'no_prazo': entregas_no_prazo, 'total': total_entregas_com_prazo}
    })

@app.route('/api/relatorios/financeiro', methods=['GET'])
@login_required
@role_required('admin')
def get_relatorio_financeiro():
    custos_manutencao = db.session.query(db.func.sum(Manutencao.custo)).scalar() or 0
    return jsonify({
        'custo_total_manutencao': round(custos_manutencao, 2),
        'custo_total_frete_estimado': 0,
        'custo_operacional_total': round(custos_manutencao, 2)
    })
    
# --- OUTRAS ROTAS ---
# ... (incluindo as rotas GET /api/frota, POST /api/frota, GET/POST /api/frota/<id>/manutencoes, etc.)

# --- SERVINDO ARQUIVOS ---
@app.route('/')
def serve_root():
    return send_from_directory('.', 'login.html')

@app.route('/<path:filename>')
def serve_html_pages(filename):
    if filename.endswith('.html') and filename not in ['login.html', 'motorista.html']:
        if not current_user.is_authenticated or current_user.role != 'admin':
            return send_from_directory('.', 'login.html')
    if filename == 'motorista.html':
        if not current_user.is_authenticated or current_user.role != 'motorista':
            return send_from_directory('.', 'login.html')
    return send_from_directory('.', filename)