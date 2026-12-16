#!/usr/bin/env bash
# ==============================================================================
# Script de Instalación y Despliegue en Producción Linux (Servidor DMZ Totem CMDS)
# Proyecto: Sistema de Gestión de Carga Horaria Docente — CMDS Antofagasta
# Servidor Destino: Servidor Linux Totem DMZ (200.29.191.72 | IP DMZ 192.168.1.x)
# Ruta en Disco: /var/www/carga-horaria-cmds
# Base de Datos Principal: PostgreSQL Centralizado CMDS (192.168.30.47:5432 / bd_carga_horaria)
# Puerto de Aplicación: 3009 | Proceso PM2: carga-horaria-cmds
# Dominio: cargahoraria.cmds.cl
# ==============================================================================

set -euo pipefail

APP_DIR="/var/www/carga-horaria-cmds"
REPO_URL="https://github.com/Rulman75/carga-horaria-cmds.git"
BRANCH="master"
PM2_NAME="carga-horaria-cmds"
PORT="3009"
DOMAIN_NAME="cargahoraria.cmds.cl"

PG_CENTRAL_HOST="192.168.1.48"
PG_CENTRAL_PORT="5432"
PG_CENTRAL_USER="carga_horaria_user"
PG_CENTRAL_PASS="${PG_PASS:-}"
PG_CENTRAL_DB="bd_carga_horaria"

echo "=================================================================="
echo "  Desplegando Carga Horaria Docente CMDS ($(hostname))"
echo "=================================================================="

# 1. Clonar o actualizar el repositorio desde GitHub
if [ ! -d "$APP_DIR/.git" ]; then
  echo "[1/6] Clonando repositorio desde GitHub en $APP_DIR..."
  sudo mkdir -p "$APP_DIR"
  sudo chown -R "$USER":"$USER" "$APP_DIR"
  git clone -b "$BRANCH" "$REPO_URL" "$APP_DIR"
else
  echo "[1/6] Actualizando repositorio existente en $APP_DIR..."
  cd "$APP_DIR"
  git fetch origin --tags
  git reset --hard "origin/$BRANCH"
fi

cd "$APP_DIR"

# 2. Verificar conectividad TCP hacia PostgreSQL Centralizado (192.168.30.47:5432)
echo "[2/6] Verificando conectividad TCP hacia PostgreSQL ($PG_CENTRAL_HOST:$PG_CENTRAL_PORT)..."
if timeout 5 bash -c "</dev/tcp/${PG_CENTRAL_HOST}/${PG_CENTRAL_PORT}" 2>/dev/null; then
  echo "  -> OK: Conectividad TCP confirmada hacia ${PG_CENTRAL_HOST}:${PG_CENTRAL_PORT}."
else
  echo "  -> ERROR: No hay conectividad TCP hacia ${PG_CENTRAL_HOST}:${PG_CENTRAL_PORT} desde esta DMZ."
  echo "     Verifique la regla de Firewall DMZ -> LAN (Permitir TCP 5432 hacia 192.168.30.47)."
  exit 1
fi

# 3. Generar archivo .env de producción si no existe
if [ ! -f "$APP_DIR/.env" ]; then
  echo "[3/6] Generando archivo .env de producción..."
  if [ -z "$PG_CENTRAL_PASS" ]; then
    read -rsp "  Ingrese contraseña de PostgreSQL (${PG_CENTRAL_USER}@${PG_CENTRAL_HOST}): " PG_CENTRAL_PASS
    echo ""
  fi
  # URL-encode seguro de la contraseña usando node (evita errores con @, #, %, /, etc.)
  ENCODED_PASS=$(node -e "console.log(encodeURIComponent(process.argv[1]))" "$PG_CENTRAL_PASS")
  RANDOM_JWT_SECRET=$(openssl rand -hex 32 2>/dev/null || node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")

  cat <<EOF > "$APP_DIR/.env"
DATABASE_URL="postgresql://${PG_CENTRAL_USER}:${ENCODED_PASS}@${PG_CENTRAL_HOST}:${PG_CENTRAL_PORT}/${PG_CENTRAL_DB}?schema=public&sslmode=require&sslaccept=accept_invalid_certs&connection_limit=15&pool_timeout=20"
JWT_SECRET="${RANDOM_JWT_SECRET}"
NODE_ENV="production"
EOF
  chmod 600 "$APP_DIR/.env"
  echo "  -> Archivo .env creado con permisos 600."
else
  echo "[3/6] Archivo .env ya existe, conservando configuración actual."
  chmod 600 "$APP_DIR/.env" || true
fi

# 4. Instalar dependencias, generar Prisma Client, sincronizar esquema y compilar Next.js
echo "[4/6] Instalando dependencias y compilando Next.js..."
npm ci --no-audit --no-fund
npx prisma generate
npx prisma db push --skip-generate
NODE_OPTIONS="--max-old-space-size=2048" npm run build

# 5. Iniciar o reiniciar proceso en PM2 (ejecutando Next directo para que PM2 muestre la versión de package.json)
echo "[5/6] Configurando proceso '$PM2_NAME' en PM2 (Puerto $PORT)..."
pm2 delete "$PM2_NAME" > /dev/null 2>&1 || true
pm2 start ./node_modules/next/dist/bin/next --name "$PM2_NAME" --cwd "$APP_DIR" -- start -p "$PORT" -H 127.0.0.1
pm2 save

# 6. Configurar VirtualHost Nginx (solo si aún no existe, para no pisar configuración SSL de Certbot)
NGINX_CONF="/etc/nginx/conf.d/carga-horaria-cmds.conf"
if [ -d "/etc/nginx/conf.d" ]; then
  if [ ! -f "$NGINX_CONF" ]; then
    echo "[6/6] Creando VirtualHost Nginx en ${NGINX_CONF} (${DOMAIN_NAME})..."
    sudo tee "${NGINX_CONF}" > /dev/null <<EOF
server {
    listen 80;
    server_name ${DOMAIN_NAME};

    client_max_body_size 10M;

    location / {
        proxy_pass http://127.0.0.1:${PORT};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Host \$host;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}
EOF
    sudo nginx -t && sudo systemctl reload nginx
  else
    echo "[6/6] VirtualHost ${NGINX_CONF} ya existe (se conserva configuración SSL/Certbot)."
  fi
fi

echo "=================================================================="
echo "  ¡DESPLIEGUE COMPLETADO CON ÉXITO!"
echo "  - Proceso PM2 activo : ${PM2_NAME} (Puerto ${PORT})"
echo "  - Dominio configurado: https://${DOMAIN_NAME}"
echo "  - Base de Datos PG   : ${PG_CENTRAL_HOST}:${PG_CENTRAL_PORT}/${PG_CENTRAL_DB}"
echo ""
echo "  Siguiente paso (solo la primera vez, una vez apuntado el DNS):"
echo "    sudo certbot --nginx -d ${DOMAIN_NAME}"
echo "=================================================================="
