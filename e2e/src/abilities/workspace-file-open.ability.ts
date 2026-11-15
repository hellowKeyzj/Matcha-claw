import { runWindowsSta } from './windows-sta.ability.js';

const notepad = String.raw`
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$request = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine())) | ConvertFrom-Json
$session = [Diagnostics.Process]::GetCurrentProcess().SessionId
function Editors { Get-Process -Name notepad -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $session } }
$executables = @((Join-Path $env:SystemRoot 'System32\notepad.exe'), (Join-Path $env:SystemRoot 'notepad.exe'))
$choice = Get-ItemProperty -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.txt\UserChoice' -ErrorAction SilentlyContinue
$progId = if ($choice.ProgId) { $choice.ProgId } else { (Get-Item -LiteralPath 'Registry::HKEY_CLASSES_ROOT\.txt').GetValue('') }
$shell = 'Registry::HKEY_CLASSES_ROOT\txtfile\shell'
$verb = (Get-Item -LiteralPath $shell).GetValue('')
$key = Get-Item -LiteralPath ($shell + '\open\command')
$command = $key.GetValue('')
$direct = @($executables | Where-Object { $command -iin @("$_ %1", ('{0} "%1"' -f $_), ('"{0}" %1' -f $_), ('"{0}" "%1"' -f $_)) }).Count -eq 1
$supported = $progId -ieq 'txtfile' -and (!$verb -or $verb -ieq 'open') -and $direct -and
  !($key.GetValueNames() -contains 'DelegateExecute') -and !(Test-Path -LiteralPath ($shell + '\open\ddeexec'))
$pids = @(Editors | ForEach-Object { $_.Id })
$result = [ordered]@{ supported = $supported; armedAt = $null; beganAt = $null; priorEditorCount = $pids.Count; polls = 0; inspected = @(); candidates = 0; pid = $null; handle = $null; startedAt = $null; file = $null; title = $null; editorText = $null; observedAt = $null; closed = $false; closeError = $false; observeError = $null }
if (!$supported) { $result | ConvertTo-Json -Compress; return }
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$result.armedAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
[Console]::WriteLine('native-observer-ready')
[Console]::Out.Flush()
$result.beganAt = [long][Console]::ReadLine()
if ($result.beganAt -lt $result.armedAt) { throw 'Missing owned click start' }
function File-Ownership($process) {
  if (!$process -or $pids -contains $process.Id) { return 'baseline' }
  if ([DateTimeOffset]::new($process.StartTime).ToUnixTimeMilliseconds() -lt $result.beganAt) { return 'before-click' }
  if ($executables -inotcontains $process.Path) { return 'different-executable' }
  $row = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + [int]$process.Id)
  if (!$row -or $row.ExecutablePath -ine $process.Path) { return 'missing-process-record' }
  if ($row.CommandLine -notmatch '^\s*(?:"[^"\r\n]+"|\S+)\s+(?:"([^"\r\n]+)"|(.+?))\s*$') { return 'unrecognized-arguments' }
  $target = if ($Matches[1]) { $Matches[1] } else { $Matches[2] }
  if ($target -ieq $request.file) { return 'exact-file' }
  return 'different-file'
}
$inspected = @{}
$watch = [Diagnostics.Stopwatch]::StartNew()
try {
  do {
    $result.polls++
    $matches = @(Editors | Where-Object {
      if ($pids -contains $_.Id) { return $false }
      $status = File-Ownership $_
      $inspected[[string]$_.Id] = $status
      $status -eq 'exact-file'
    })
    $result.candidates = $matches.Count
    if ($matches.Count -gt 1) { break }
    if ($matches.Count -eq 1) {
      $process = $matches[0]
      $handle = $process.MainWindowHandle
      $result.pid = $process.Id
      $result.startedAt = [DateTimeOffset]::new($process.StartTime).ToUnixTimeMilliseconds()
      $result.file = $request.file
      if ($handle -ne [IntPtr]::Zero) {
        $result.handle = $handle.ToInt64().ToString()
        $result.title = $process.MainWindowTitle
        $window = [Windows.Automation.AutomationElement]::FromHandle($handle)
        $condition = [Windows.Automation.OrCondition]::new(
          [Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ControlTypeProperty, [Windows.Automation.ControlType]::Edit),
          [Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ControlTypeProperty, [Windows.Automation.ControlType]::Document))
        $editors = $window.FindAll([Windows.Automation.TreeScope]::Descendants, $condition)
        if ($window.Current.ProcessId -eq $process.Id -and !$window.Current.IsOffscreen -and $editors.Count -eq 1) {
          $editor = $editors.Item(0)
          $pattern = $null
          if ($editor.TryGetCurrentPattern([Windows.Automation.ValuePattern]::Pattern, [ref]$pattern)) { $result.editorText = $pattern.Current.Value }
          elseif ($editor.TryGetCurrentPattern([Windows.Automation.TextPattern]::Pattern, [ref]$pattern)) { $result.editorText = $pattern.DocumentRange.GetText(4096) }
          if ($null -ne $result.editorText) { $result.observedAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(); break }
        }
      }
    }
    Start-Sleep -Milliseconds 100
  } while ($watch.ElapsedMilliseconds -lt 12000)
} catch { $result.observeError = $_.Exception.GetType().Name }
finally {
  if ($result.pid) {
    try {
      $owned = @(Editors | Where-Object { (File-Ownership $_) -eq 'exact-file' })
      if ($owned.Count -eq 1 -and $owned[0].Id -eq $result.pid -and
        [DateTimeOffset]::new($owned[0].StartTime).ToUnixTimeMilliseconds() -eq $result.startedAt -and
        $owned[0].MainWindowHandle.ToInt64().ToString() -eq $result.handle -and $owned[0].CloseMainWindow()) {
        $result.closed = $owned[0].WaitForExit(5000)
      }
    } catch { $result.closeError = $true }
  }
}
$result.inspected = @($inspected.Values)
$result | ConvertTo-Json -Compress
`;

type EditorObservation = {
  supported: boolean; armedAt: number | null; beganAt: number | null; priorEditorCount: number; polls: number; inspected: string[];
  candidates: number; pid: number | null; handle: string | null; startedAt: number | null; file: string | null;
  title: string | null; editorText: string | null; observedAt: number | null; closed: boolean; closeError: boolean; observeError: string | null;
};

export const observeOpenedTextEditor = (file: string, ready: (at: number) => void) =>
  runWindowsSta<EditorObservation>(notepad, { file }, ready);
