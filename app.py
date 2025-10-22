import os
import requests
from flask import Flask, request, jsonify, send_from_directory
from flask_sqlalchemy import SQLAlchemy
from flask_cors import CORS
from datetime import datetime, timedelta
from sqlalchemy import extract, func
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
    motorista = db.relationship('Motorista', backref='user', uselist=False, cascade="all, delete-orphan")
    def set_password(self, password): self.password_hash = bcrypt.generate_password_hash(password).decode('utf-8')
    def check_password(self, password): return bcrypt.check_password_hash(self.password_hash, password)

class Motorista(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    nome_completo = db.Column(db.String(200), nullable=False)
    cnh = db.Column(db.String(20), unique=True, nullable=False)
    telefone = db.Column(db.String(20), nullable=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), unique=True, nullable=False)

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
    status = db.Column(db.String(50), nullable=False)
    data_criacao = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    data_entrega = db.Column(db.DateTime, nullable=True)
    distancia_km = db.Column(db.Float, nullable=True)
    veiculo_id = db.Column(db.Integer, db.ForeignKey('veiculo.id'), nullable=False)
    veiculo = db.relationship('Veiculo')
    motorista_id = db.Column(db.Integer, db.ForeignKey('motorista.id'), nullable=False)
    motorista = db.relationship('Motorista', backref='rotas')
    carga_id = db.Column(db.Integer, db.ForeignKey('carga.id'), unique=True, nullable=False)
    carga = db.relationship('Carga', backref=db.backref('rota', uselist=False))

class Documento(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    filename = db.Column(db.String(255), nullable=False)
    filepath = db.Column(db.String(255), nullable=False)
    data_upload = db.Column(db.DateTime, default=datetime.utcnow)
    carga_id = db.Column(db.Integer, db.ForeignKey('carga.id'), nullable=True)
    carga = db.relationship('Carga', backref='documentos')

class Alerta(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    tipo = db.Column(db.String(50), nullable=False)
    mensagem = db.Column(db.String(255), nullable=False)
    data_criacao = db.Column(db.DateTime, default=datetime.utcnow)
    resolvido = db.Column(db.Boolean, default=False)
    entidade_id = db.Column(db.Integer)

# --- SCHEMAS ---
class UserSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = User; exclude = ('password_hash',); load_instance = True
class MotoristaSchema(ma.SQLAlchemyAutoSchema):
    user = fields.Nested(UserSchema, dump_only=True)
    username = fields.String(required=True, load_only=True)
    password = fields.String(load_only=True)
    class Meta: model = Motorista; include_fk = True; load_instance = True
class CentroDistribuicaoSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = CentroDistribuicao; load_instance = True
class VeiculoSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = Veiculo; load_instance = True
class ManutencaoSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = Manutencao; include_fk = True; load_instance = True
class MovimentacaoEstoqueSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = MovimentacaoEstoque; include_fk = True
class ProdutoSchema(ma.SQLAlchemyAutoSchema):
    centro = fields.Nested(CentroDistribuicaoSchema, dump_only=True)
    cd_id = fields.Int(required=True, load_only=True)
    class Meta: model = Produto; load_instance = True; include_fk = True
class RotaSimpleSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = Rota; fields = ('id', 'status')
class CargaProdutoSchema(ma.SQLAlchemyAutoSchema):
    produto = fields.Nested(ProdutoSchema, dump_only=True)
    class Meta: model = CargaProduto; include_fk = True
class DocumentoSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = Documento; include_fk = True
class CargaSchema(ma.SQLAlchemyAutoSchema):
    origem = fields.Nested(CentroDistribuicaoSchema, dump_only=True)
    destino = fields.Nested(CentroDistribuicaoSchema, dump_only=True)
    produtos = fields.Nested(CargaProdutoSchema, many=True, dump_only=True)
    rota = fields.Nested(RotaSimpleSchema, dump_only=True)
    documentos = fields.Nested(DocumentoSchema, many=True, dump_only=True)
    class Meta: model = Carga; include_fk = True; load_instance = True
class RotaSchema(ma.SQLAlchemyAutoSchema):
    veiculo = fields.Nested(VeiculoSchema, dump_only=True)
    carga = fields.Nested(CargaSchema, dump_only=True)
    motorista = fields.Nested(MotoristaSchema, dump_only=True)
    class Meta: model = Rota; include_fk = True
class AlertaSchema(ma.SQLAlchemyAutoSchema):
    class Meta: model = Alerta

# Instâncias
user_schema = UserSchema(); users_schema = UserSchema(many=True)
motorista_schema = MotoristaSchema(); motoristas_schema = MotoristaSchema(many=True)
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

def role_required(role_names):
    if not isinstance(role_names, list):
        role_names = [role_names]
    def decorator(f):
        @wraps(f)
        def decorated_function(*args, **kwargs):
            if not current_user.is_authenticated or current_user.role not in role_names:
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

# --- ROTA DE GESTÃO DE MOTORISTAS ---
@app.route('/api/motoristas', methods=['GET', 'POST'])
@login_required
@role_required('admin')
def gerenciar_motoristas():
    if request.method == 'POST':
        data = request.get_json()
        try:
            if User.query.filter_by(username=data.get('username')).first():
                return jsonify({'message': 'Este nome de usuário já está em uso.'}), 409
            if Motorista.query.filter_by(cnh=data.get('cnh')).first():
                return jsonify({'message': 'Esta CNH já está cadastrada.'}), 409
            new_user = User(username=data.get('username'), role='motorista')
            new_user.set_password(data.get('password', '12345'))
            db.session.add(new_user)
            db.session.flush()
            new_motorista = Motorista(
                nome_completo=data.get('nome_completo'), cnh=data.get('cnh'),
                telefone=data.get('telefone'), user_id=new_user.id
            )
            db.session.add(new_motorista)
            db.session.commit()
            return jsonify(motorista_schema.dump(new_motorista)), 201
        except Exception as e:
            db.session.rollback()
            return jsonify({"error": str(e)}), 500
    else: # GET
        motoristas = Motorista.query.options(joinedload(Motorista.user)).all()
        return jsonify(motoristas_schema.dump(motoristas))

@app.route('/api/motoristas/<int:id>', methods=['PUT', 'DELETE'])
@login_required
@role_required('admin')
def gerenciar_motorista_id(id):
    motorista = db.session.get(Motorista, id)
    if not motorista: return jsonify({"message": "Motorista não encontrado."}), 404
    if request.method == 'PUT':
        data = request.get_json()
        try:
            motorista.nome_completo = data.get('nome_completo', motorista.nome_completo)
            motorista.cnh = data.get('cnh', motorista.cnh)
            motorista.telefone = data.get('telefone', motorista.telefone)
            db.session.commit()
            return jsonify(motorista_schema.dump(motorista))
        except Exception as e:
            db.session.rollback()
            return jsonify({"error": str(e)}), 500
    elif request.method == 'DELETE':
        try:
            user_to_delete = motorista.user
            db.session.delete(motorista)
            if user_to_delete: db.session.delete(user_to_delete)
            db.session.commit()
            return jsonify({"message": "Motorista deletado com sucesso."})
        except Exception as e:
            db.session.rollback()
            return jsonify({"error": str(e)}), 500

# --- ROTAS DE API: ESTOQUE ---
@app.route('/api/estoque', methods=['GET', 'POST'])
@login_required
@role_required('admin')
def gerenciar_estoque():
    if request.method == 'POST':
        data = request.get_json()
        try:
            if Produto.query.filter_by(sku=data.get('sku')).first():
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
        except ValidationError as err: return jsonify(err.messages), 400
        except Exception as e:
            db.session.rollback()
            return jsonify({"error": str(e)}), 500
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
    try:
        nova_quantidade = int(data['quantidade'])
        if nova_quantidade < 0: raise ValueError
        quantidade_anterior = produto.quantidade
        produto.quantidade = nova_quantidade
        movimentacao = MovimentacaoEstoque(
            produto_id=produto.id, tipo='Ajuste Manual', quantidade_alterada=nova_quantidade - quantidade_anterior,
            quantidade_anterior=quantidade_anterior, quantidade_nova=nova_quantidade,
            usuario_responsavel=current_user.username, referencia='Atualização via interface'
        )
        db.session.add(movimentacao)
        db.session.commit()
        return jsonify(produto_schema.dump(produto))
    except (ValueError, TypeError): return jsonify({"message": "Quantidade inválida."}), 400
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 500

@app.route('/api/estoque/<int:id>/movimentacoes', methods=['GET'])
@login_required
@role_required('admin')
def get_movimentacoes_produto(id):
    produto = db.session.get(Produto, id)
    if not produto: return jsonify({"message": "Produto não encontrado."}), 404
    movimentacoes = produto.movimentacoes.order_by(MovimentacaoEstoque.data_hora.desc()).all()
    return jsonify(MovimentacaoEstoqueSchema(many=True).dump(movimentacoes))

# --- ROTAS DE API: CARGAS E ROTAS ---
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
        except (ValidationError, Exception) as err:
            db.session.rollback(); return jsonify({"error": str(err)}), 400
    else: # GET
        cargas = Carga.query.options(joinedload(Carga.origem), joinedload(Carga.destino)).order_by(Carga.data_criacao.desc()).all()
        return jsonify(cargas_schema.dump(cargas))

@app.route('/api/rotas/<int:id>', methods=['GET'])
@login_required
@role_required(['admin', 'motorista'])
def get_rota_detalhes(id):
    rota = db.session.get(Rota, id)
    if not rota: return jsonify({"message": "Rota não encontrada"}), 404
    return jsonify(rota_schema.dump(rota))

@app.route('/api/rotas/otimizar', methods=['POST'])
@login_required
@role_required('admin')
def otimizar_rota():
    data = request.get_json()
    origem = db.session.get(CentroDistribuicao, data.get('origem_id'))
    destino = db.session.get(CentroDistribuicao, data.get('destino_id'))
    if not origem or not destino: return jsonify({"message": "Centro de distribuição não encontrado."}), 404
    url = f"http://router.project-osrm.org/route/v1/driving/{origem.longitude},{origem.latitude};{destino.longitude},{destino.latitude}?overview=full&geometries=geojson"
    try:
        api_response = requests.get(url, timeout=10)
        api_response.raise_for_status()
        route_data = api_response.json()
        if route_data['code'] != 'Ok' or not route_data.get('routes'):
            return jsonify({"message": "Não foi possível calcular a rota."}), 500
        route = route_data['routes'][0]
        return jsonify({"distancia_total": route['distance'] / 1000, "duracao_total": route['duration'], "segmentos": [{"geometria": route['geometry']['coordinates']}]})
    except requests.exceptions.RequestException as e:
        return jsonify({"message": f"Erro ao contatar o serviço de rotas: {e}"}), 503

@app.route('/api/rotas', methods=['GET', 'POST'])
@login_required
@role_required('admin')
def gerenciar_rotas():
    if request.method == 'POST':
        data = request.get_json()
        try:
            carga = db.session.get(Carga, data.get('carga_id'))
            veiculo = db.session.get(Veiculo, data.get('veiculo_id'))
            motorista = db.session.get(Motorista, data.get('motorista_id'))
            distancia_km = data.get('distancia_km')

            if not all([carga, veiculo, motorista]): return jsonify({"message":"Dados inválidos"}), 404
            if carga.status != 'Pendente': return jsonify({"message": "Esta carga já está em uma rota."}), 409
            if veiculo.status != 'Disponível': return jsonify({"message": "Veículo não está disponível."}), 409
            
            nova_rota = Rota(status="Em Trânsito", veiculo_id=veiculo.id, carga_id=carga.id, motorista_id=motorista.id, distancia_km=distancia_km)
            carga.status = "Em Trânsito"
            veiculo.status = "Em Rota"
            db.session.add(nova_rota)
            db.session.commit()
            return jsonify(rota_schema.dump(nova_rota)), 201
        except Exception as e:
            db.session.rollback(); return jsonify({"error": str(e)}), 500
    else: # GET
        rotas = Rota.query.order_by(Rota.data_criacao.desc()).all()
        return jsonify(rotas_schema.dump(rotas))

@app.route('/api/motorista/rotas', methods=['GET'])
@login_required
@role_required('motorista')
def get_rotas_motorista():
    if not current_user.motorista: return jsonify([])
    rotas = Rota.query.filter_by(motorista_id=current_user.motorista.id, status="Em Trânsito").all()
    return jsonify(rotas_schema.dump(rotas))

@app.route('/api/motorista/rotas/<int:id>/concluir', methods=['POST'])
@login_required
@role_required('motorista')
def concluir_rota_motorista(id):
    rota = db.session.get(Rota, id)
    if not rota or not current_user.motorista or rota.motorista_id != current_user.motorista.id:
        return jsonify({"message": "Rota não encontrada ou não pertence a este motorista."}), 404
    rota.status = "Entregue"
    rota.carga.status = "Entregue"
    rota.veiculo.status = "Disponível"
    rota.data_entrega = datetime.utcnow()
    db.session.commit()
    return jsonify({"message": "Rota concluída com sucesso!"})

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
    db.session.add(novo_documento)
    db.session.commit()
    return jsonify(documento_schema.dump(novo_documento)), 201

@app.route('/uploads/<path:filename>')
@login_required
def get_uploaded_file(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

@app.route('/api/alertas', methods=['GET'])
@login_required
@role_required('admin')
def get_alertas():
    try:
        now = datetime.utcnow()
        Alerta.query.filter(Alerta.resolvido == True, Alerta.data_criacao < now - timedelta(days=7)).delete()
        produtos_baixos = Produto.query.filter(Produto.quantidade > 0, Produto.quantidade < 20).all()
        for p in produtos_baixos:
            if not Alerta.query.filter_by(tipo='Estoque Baixo', entidade_id=p.id, resolvido=False).first():
                db.session.add(Alerta(tipo='Estoque Baixo', mensagem=f"Estoque baixo para {p.sku} ({p.nome}). Restam: {p.quantidade}", entidade_id=p.id))
        veiculos = Veiculo.query.all()
        for v in veiculos:
            ultima_manutencao = Manutencao.query.filter_by(veiculo_id=v.id).order_by(Manutencao.data.desc()).first()
            if ultima_manutencao and (now - ultima_manutencao.data).days > 60:
                if not Alerta.query.filter_by(tipo='Manutenção Preventiva', entidade_id=v.id, resolvido=False).first():
                    db.session.add(Alerta(tipo='Manutenção Preventiva', mensagem=f"Manutenção recomendada para o veículo {v.placa} ({v.modelo}).", entidade_id=v.id))
        db.session.commit()
        alertas = Alerta.query.filter_by(resolvido=False).order_by(Alerta.data_criacao.desc()).all()
        return jsonify(alertas_schema.dump(alertas))
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 500

@app.route('/api/alertas/<int:id>/resolver', methods=['POST'])
@login_required
@role_required('admin')
def resolver_alerta(id):
    alerta = db.session.get(Alerta, id)
    if not alerta: return jsonify({"message": "Alerta não encontrado."}), 404
    alerta.resolvido = True
    db.session.commit()
    return jsonify({"message": "Alerta resolvido."})

@app.route('/api/frota', methods=['GET', 'POST'])
@login_required
@role_required('admin')
def gerenciar_frota():
    if request.method == 'POST':
        data = request.get_json()
        try:
            if Veiculo.query.filter_by(placa=data['placa']).first():
                return jsonify({"message": f"A placa '{data['placa']}' já está cadastrada."}), 409
            novo_veiculo = veiculo_schema.load(data)
            db.session.add(novo_veiculo)
            db.session.commit()
            return jsonify(veiculo_schema.dump(novo_veiculo)), 201
        except ValidationError as err: return jsonify(err.messages), 400
        except Exception as e:
            db.session.rollback()
            return jsonify({'message': str(e)}), 400
    
    if 'draw' in request.args:
        params = request.args
        draw, start, length = int(params.get('draw', 1)), int(params.get('start', 0)), int(params.get('length', 10))
        search_value = params.get('search[value]', '').strip()
        query = Veiculo.query
        total_records = query.count()
        if search_value:
            query = query.filter(db.or_(Veiculo.placa.ilike(f'%{search_value}%'), Veiculo.modelo.ilike(f'%{search_value}%')))
        filtered_records = query.count()
        veiculos = query.offset(start).limit(length).all()
        return jsonify({"draw": draw, "recordsTotal": total_records, "recordsFiltered": filtered_records, "data": veiculos_schema.dump(veiculos)})
    else:
        veiculos = Veiculo.query.all()
        return jsonify(veiculos_schema.dump(veiculos))

@app.route('/api/frota/<int:id>/manutencoes', methods=['GET', 'POST'])
@login_required
@role_required('admin')
def gerenciar_manutencoes(id):
    veiculo = db.session.get(Veiculo, id)
    if not veiculo: return jsonify({"message": "Veículo não encontrado"}), 404
    if request.method == 'POST':
        data = request.get_json()
        try:
            nova_manutencao = manutencao_schema.load(data)
            nova_manutencao.veiculo_id = id
            db.session.add(nova_manutencao)
            db.session.commit()
            return jsonify(manutencao_schema.dump(nova_manutencao)), 201
        except (ValidationError, Exception) as e:
            db.session.rollback()
            return jsonify({"error": str(e)}), 400
    else: # GET
        manutencoes = veiculo.manutencoes.order_by(Manutencao.data.desc()).all()
        return jsonify(manutencoes_schema.dump(manutencoes))
        
@app.route('/api/centros_distribuicao', methods=['GET', 'POST'])
@login_required
@role_required('admin')
def gerenciar_cds():
    if request.method == 'POST':
        data = request.get_json()
        try:
            novo_cd_data = CentroDistribuicaoSchema().load(data)
            if CentroDistribuicao.query.filter_by(nome=novo_cd_data.get('nome')).first():
                return jsonify({'message': f"O nome '{novo_cd_data.get('nome')}' já está em uso."}), 409
            novo_cd = CentroDistribuicao(**novo_cd_data)
            db.session.add(novo_cd)
            db.session.commit()
            return jsonify(CentroDistribuicaoSchema().dump(novo_cd)), 201
        except (ValidationError, Exception) as e:
            db.session.rollback()
            return jsonify({"error": str(e)}), 400
    else: # GET
        cds = CentroDistribuicao.query.all()
        return jsonify(CentroDistribuicaoSchema(many=True).dump(cds))
    
@app.route('/api/configuracoes', methods=['GET', 'POST'])
@login_required
@role_required('admin')
def gerenciar_configuracoes():
    if request.method == 'POST':
        data = request.get_json()
        for item in data:
            config = Configuracao.query.filter_by(chave=item['chave']).first()
            if config: config.valor = item['valor']
        db.session.commit()
        return jsonify({"message": "Configurações salvas!"})
    else: # GET
        configs = Configuracao.query.all()
        return jsonify([{'chave': c.chave, 'valor': c.valor} for c in configs])

# --- ROTAS DE KPIS E FINANCEIRO ---
@app.route('/api/analises/kpis', methods=['GET'])
@login_required
@role_required('admin')
def get_kpis_analises():
    try:
        now = datetime.utcnow()
        status_counts = db.session.query(Rota.status, func.count(Rota.id)).group_by(Rota.status).all()
        produtos_counts = db.session.query(CentroDistribuicao.nome, func.count(Produto.id)).join(Produto, Produto.cd_id == CentroDistribuicao.id).group_by(CentroDistribuicao.nome).all()
        ultimos_pedidos = db.session.query(func.date(Rota.data_criacao), func.count(Rota.id)).filter(Rota.data_criacao >= (now - timedelta(days=30))).group_by(func.date(Rota.data_criacao)).order_by(func.date(Rota.data_criacao)).all()
        baixo_estoque = db.session.query(Produto.nome, Produto.quantidade).filter(Produto.quantidade > 0, Produto.quantidade < 20).order_by(Produto.quantidade.asc()).limit(5).all()
        
        return jsonify({
            "pedidos_por_status": dict(status_counts), 
            "produtos_por_cd": dict(produtos_counts),
            "pedidos_ultimos_30_dias": {str(date): count for date, count in ultimos_pedidos},
            "baixo_estoque": dict(baixo_estoque)
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/kpis/avancados', methods=['GET'])
@login_required
@role_required('admin')
def get_kpis_avancados():
    try:
        total_veiculos = Veiculo.query.count()
        status_frota = db.session.query(Veiculo.status, func.count(Veiculo.id)).group_by(Veiculo.status).all()
        rotas_concluidas = Rota.query.filter(Rota.status == 'Entregue', Rota.carga.has(Carga.prazo_entrega != None)).all()
        total_entregas_com_prazo = len(rotas_concluidas)
        entregas_no_prazo = sum(1 for r in rotas_concluidas if r.data_entrega and r.data_entrega.date() <= r.carga.prazo_entrega.date())
        otif = (entregas_no_prazo / total_entregas_com_prazo * 100) if total_entregas_com_prazo > 0 else 0
        
        return jsonify({
            'ocupacao_frota': dict(status_frota), 
            'total_veiculos': total_veiculos,
            'otif': {'percentual': round(otif, 2), 'no_prazo': entregas_no_prazo, 'total': total_entregas_com_prazo}
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/relatorios/financeiro', methods=['GET'])
@login_required
@role_required('admin')
def get_relatorio_financeiro():
    try:
        custo_manutencao_total = db.session.query(func.sum(Manutencao.custo)).scalar() or 0
        custo_frete_total = 0
        rotas_concluidas = Rota.query.filter(Rota.status == 'Entregue').options(joinedload(Rota.veiculo)).all()
        config_custos = {c.chave: c.valor for c in Configuracao.query.all()}
        
        tipo_veiculo_map = {
            "Pequeno (VUC)": "CUSTO_KM_VEICULO_PEQUENO", "Pequeno": "CUSTO_KM_VEICULO_PEQUENO",
            "Médio (Toco)": "CUSTO_KM_VEICULO_MEDIO", "Médio": "CUSTO_KM_VEICULO_MEDIO",
            "Grande (Truck/Carreta)": "CUSTO_KM_VEICULO_GRANDE", "Grande": "CUSTO_KM_VEICULO_GRANDE"
        }

        for rota in rotas_concluidas:
            if rota.distancia_km and rota.veiculo:
                custo_config_chave = tipo_veiculo_map.get(rota.veiculo.tipo)
                if custo_config_chave:
                    custo_km = config_custos.get(custo_config_chave, 0)
                    custo_frete_total += rota.distancia_km * custo_km
        
        today = datetime.utcnow()
        custos_mensais = {}
        for i in range(12, -1, -1):
            target_date = today - timedelta(days=i*30)
            mes_ano = target_date.strftime("%Y-%m")
            
            custo_manutencao_mes = db.session.query(func.sum(Manutencao.custo)).filter(
                extract('year', Manutencao.data) == target_date.year,
                extract('month', Manutencao.data) == target_date.month
            ).scalar() or 0
            
            if mes_ano not in custos_mensais:
                custos_mensais[mes_ano] = {'manutencao': 0}
            custos_mensais[mes_ano]['manutencao'] += round(custo_manutencao_mes, 2)

        ranking_veiculos = db.session.query(
            Veiculo.placa, func.sum(Manutencao.custo).label('total_custo')
        ).join(Manutencao).group_by(Veiculo.placa).order_by(db.desc('total_custo')).limit(5).all()

        return jsonify({
            'custo_total_manutencao': round(custo_manutencao_total, 2),
            'custo_total_frete_estimado': round(custo_frete_total, 2),
            'custo_operacional_total': round(custo_manutencao_total + custo_frete_total, 2),
            'custos_mensais': custos_mensais,
            'ranking_custo_veiculos': {placa: round(custo, 2) for placa, custo in ranking_veiculos},
            'total_rotas_concluidas': len(rotas_concluidas)
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/relatorios/giro-estoque', methods=['GET'])
@login_required
@role_required('admin')
def relatorio_giro_estoque():
    start_date_str = request.args.get('start_date')
    end_date_str = request.args.get('end_date')
    try:
        query = db.session.query(
            Produto.sku, Produto.nome,
            func.sum(db.case((MovimentacaoEstoque.tipo == 'Saída por Transferência', MovimentacaoEstoque.quantidade_alterada), else_=0)).label('saidas'),
        ).join(MovimentacaoEstoque, MovimentacaoEstoque.produto_id == Produto.id, isouter=True).group_by(Produto.id)
        if start_date_str and end_date_str:
            start_date = datetime.strptime(start_date_str, '%Y-%m-%d')
            end_date = datetime.strptime(end_date_str, '%Y-%m-%d') + timedelta(days=1)
            query = query.filter(MovimentacaoEstoque.data_hora.between(start_date, end_date))
        resultado = query.all()
        return jsonify([{'sku': r.sku, 'nome': r.nome, 'saidas': abs(r.saidas or 0)} for r in resultado])
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# --- SERVINDO ARQUIVOS ---
@app.route('/')
def serve_root():
    return send_from_directory('.', 'login.html')

@app.route('/<path:filename>')
def serve_html_pages(filename):
    if filename.endswith('.html') and filename not in ['login.html', 'motorista.html', 'detalhes_rota.html']:
        if not current_user.is_authenticated or current_user.role != 'admin':
            return send_from_directory('.', 'login.html')
    if filename == 'motorista.html':
        if not current_user.is_authenticated or current_user.role != 'motorista':
            return send_from_directory('.', 'login.html')
    return send_from_directory('.', filename)
    
# --- INICIALIZAÇÃO DA APLICAÇÃO ---
if __name__ == '__main__':
    if not os.path.exists(app.config['UPLOAD_FOLDER']):
        os.makedirs(app.config['UPLOAD_FOLDER'])
    with app.app_context():
        db.create_all()
        if not Configuracao.query.first():
            db.session.add_all([
                Configuracao(chave='CUSTO_KM_VEICULO_PEQUENO', valor=2.5),
                Configuracao(chave='CUSTO_KM_VEICULO_MEDIO', valor=4.0),
                Configuracao(chave='CUSTO_KM_VEICULO_GRANDE', valor=6.0)
            ])
            db.session.commit()
    socketio.run(app, debug=True, use_reloader=False)