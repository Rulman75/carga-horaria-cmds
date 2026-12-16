-- ==============================================================================
-- Aprovisionamiento de Base de Datos en PostgreSQL Centralizado CMDS
-- Servidor: 192.168.30.47 (Puerto 5432)
-- Ejecutar conectado como superusuario (ej. postgres)
-- ==============================================================================
-- IMPORTANTE: Reemplaza 'REEMPLAZAR_CON_CLAVE_SEGURA' por una contraseña fuerte
-- antes de ejecutar este script.

CREATE ROLE carga_horaria_user WITH LOGIN PASSWORD 'REEMPLAZAR_CON_CLAVE_SEGURA';

CREATE DATABASE bd_carga_horaria
  WITH OWNER = carga_horaria_user
       ENCODING = 'UTF8'
       TEMPLATE = template0;

GRANT ALL PRIVILEGES ON DATABASE bd_carga_horaria TO carga_horaria_user;

-- Conectarse a la nueva base de datos para asegurar permisos en el esquema public (PG 15+)
\c bd_carga_horaria
GRANT ALL ON SCHEMA public TO carga_horaria_user;
ALTER SCHEMA public OWNER TO carga_horaria_user;
