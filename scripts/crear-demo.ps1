# Ejecutar en un ordenador de confianza. No guarda la clave en disco.
$ErrorActionPreference = 'Stop'
$confirmacion = Read-Host 'Se crearán cuentas con contraseña pública. En un proyecto de pruebas, escribe SI para continuar'
if ($confirmacion -ne 'SI') { exit }
$env:H360_CREAR_DEMO = 'SI'
$env:SUPABASE_URL = Read-Host 'URL del proyecto Supabase (https://xxx.supabase.co)'
$clave = Read-Host 'Clave secreta service_role de Supabase' -AsSecureString
try {
  $env:SUPABASE_SERVICE_ROLE_KEY = [System.Net.NetworkCredential]::new('', $clave).Password
  & node (Join-Path $PSScriptRoot 'crear-demo.mjs')
  if ($LASTEXITCODE -ne 0) { throw 'No se completó la creación de cuentas.' }
} finally {
  Remove-Item Env:SUPABASE_SERVICE_ROLE_KEY -ErrorAction SilentlyContinue
  Remove-Item Env:H360_CREAR_DEMO -ErrorAction SilentlyContinue
  Remove-Item Env:SUPABASE_URL -ErrorAction SilentlyContinue
  $clave.Dispose()
}
