$projectRoot = Split-Path -Parent $PSScriptRoot

$env:D3_REPO = Join-Path $projectRoot 'backend\third_party\D3'
$env:HF_HOME = Join-Path $projectRoot 'backend\models\d3-hf'
$env:HF_HUB_OFFLINE = '1'
$env:D3_DEVICE = 'auto'
$env:PRATYAKSH_D3_TIMEOUT_SECONDS = '1800'
$env:PRATYAKSH_D3_PYTHON = Join-Path $projectRoot 'd3-venv\Scripts\python.exe'
$env:PRATYAKSH_D3_RUNNER = Join-Path $projectRoot 'backend\evaluation\d3_single_video_runner.py'

& (Join-Path $projectRoot 'backend\.venv\Scripts\python.exe') `
  -m uvicorn main:app --app-dir (Join-Path $projectRoot 'backend') `
  --host 127.0.0.1 --port 8000
