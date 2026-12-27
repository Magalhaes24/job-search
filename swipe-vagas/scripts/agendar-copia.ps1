# Põe a cópia de segurança automática no Agendador de Tarefas do Windows, uma vez por dia.
#   powershell -ExecutionPolicy Bypass -File scripts/agendar-copia.ps1                    mostra o que ia criar
#   powershell -ExecutionPolicy Bypass -File scripts/agendar-copia.ps1 -Criar             cria (ou atualiza) a tarefa
#   powershell -ExecutionPolicy Bypass -File scripts/agendar-copia.ps1 -Criar -Hora 13:00
#   powershell -ExecutionPolicy Bypass -File scripts/agendar-copia.ps1 -Remover           tira a tarefa; as cópias ficam
# Corre só com a sessão do Windows aberta, com a conta de quem a cria e sem direitos de administrador.
param([string]$Hora = '21:00', [switch]$Criar, [switch]$Remover)
$ErrorActionPreference = 'Stop'
$nome = 'Vagas - copia de seguranca'

if ($Remover) {
  Unregister-ScheduledTask -TaskName $nome -Confirm:$false
  Write-Output "Tarefa removida: $nome"
  return
}

$raiz = Split-Path $PSScriptRoot -Parent
$node = (Get-Command node.exe).Source
# O conhost sem janela evita que uma consola preta apareça todos os dias. Em troca, o Agendador não sabe se a cópia falhou:
# o resultado está em copias/automaticas/registo.txt, e uma falha dá um aviso do Windows.
$conhost = Join-Path $env:SystemRoot 'System32\conhost.exe'
$argumentos = "--headless `"$node`" `"$raiz\scripts\copia-seguranca.mjs`" --automatica"

if (-not $Criar) {
  Write-Output "Ia criar a tarefa «$nome»:"
  Write-Output "  todos os dias às $Hora; se o computador estiver desligado ou a dormir, corre quando voltar"
  Write-Output "  $conhost $argumentos"
  Write-Output "Nada foi criado. Para criar, repete com -Criar."
  return
}

$acao = New-ScheduledTaskAction -Execute $conhost -Argument $argumentos -WorkingDirectory $raiz
$quando = New-ScheduledTaskTrigger -Daily -At $Hora
# Sem fuso horário: com ele, a tarefa passava a correr uma hora mais tarde no verão.
$quando.StartBoundary = ([datetime]$Hora).ToString('yyyy-MM-ddTHH:mm:ss')
$opcoes = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 15)
$descricao = 'Guarda uma cópia do Firestore do site de vagas em copias/automaticas. Criada por scripts/agendar-copia.ps1.'
$null = Register-ScheduledTask -TaskName $nome -Action $acao -Trigger $quando -Settings $opcoes -Description $descricao -Force
Write-Output "Tarefa criada: $nome. Próxima vez: $((Get-ScheduledTaskInfo -TaskName $nome).NextRunTime)"
