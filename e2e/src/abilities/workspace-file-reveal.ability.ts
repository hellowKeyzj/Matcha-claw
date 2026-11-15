import { dirname } from 'node:path';
import { runWindowsSta } from './windows-sta.ability.js';

const explorer = String.raw`
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$request = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine())) | ConvertFrom-Json
$shell = New-Object -ComObject Shell.Application
if (!$request.folder) {
  @{ handles = @($shell.Windows() | ForEach-Object { [string]$_.HWND }) } | ConvertTo-Json -Compress
  return
}
$folder = [string]$request.folder
function Find-OwnedView {
  foreach ($view in $shell.Windows()) {
    if (!$view -or $request.handles -contains [string]$view.HWND) { continue }
    try {
      if ([IO.Path]::GetFileName([string]$view.FullName) -ieq 'explorer.exe' -and $view.Document.Folder.Self.Path -ieq $folder) { $view }
    } catch [Runtime.InteropServices.COMException] { continue }
  }
}
$result = [ordered]@{ candidates = 0; handle = $null; folder = $null; selectedPath = $null; selectionCount = $null; observedAt = $null; visible = $false; closed = $false; closeError = $false; foundOwnedEntry = $null }
$watch = [Diagnostics.Stopwatch]::StartNew()
try {
  do {
    $views = @(Find-OwnedView)
    $result.candidates = $views.Count
    if ($views.Count -gt 1) { break }
    if ($views.Count -eq 1) {
      $view = $views[0]
      $result.handle = [string]$view.HWND
      $result.folder = [string]$view.Document.Folder.Self.Path
      $result.visible = [bool]$view.Visible
      $items = $view.Document.SelectedItems()
      $result.selectionCount = $items.Count
      if ($request.entry) {
        $entry = $view.Document.Folder.ParseName($request.entry)
        $result.foundOwnedEntry = $null -ne $entry -and [bool]$entry.IsFolder -and $entry.Path -ieq [IO.Path]::Combine($folder, $request.entry)
      }
      $found = if ($request.file) {
        $items.Count -eq 1 -and $items.Item(0).Path -ieq $request.file
      } else { $result.foundOwnedEntry }
      if ($result.visible -and $found) {
        if ($request.file) { $result.selectedPath = [string]$items.Item(0).Path }
        $result.observedAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        break
      }
    }
    Start-Sleep -Milliseconds 100
  } while ($watch.ElapsedMilliseconds -lt 12000)
} finally {
  if ($result.handle) {
    try {
      $views = @(Find-OwnedView)
      $sameHandle = @($shell.Windows() | Where-Object { [string]$_.HWND -eq $result.handle })
      if ($views.Count -eq 1 -and $sameHandle.Count -eq 1 -and [string]$views[0].HWND -eq $result.handle) {
        $views[0].Quit()
        $watch.Restart()
        do {
          $result.closed = @($shell.Windows() | Where-Object { [string]$_.HWND -eq $result.handle }).Count -eq 0
          if ($result.closed) { break }
          Start-Sleep -Milliseconds 100
        } while ($watch.ElapsedMilliseconds -lt 5000)
      }
    } catch { $result.closeError = $true }
  }
}
$result | ConvertTo-Json -Compress
`;

export const rememberExplorerWindows = () => runWindowsSta<{ handles: string[] }>(explorer, {});
type ExplorerObservation = {
  candidates: number; handle: string | null; folder: string | null; selectedPath: string | null; selectionCount: number | null; observedAt: number | null;
  visible: boolean; closed: boolean; closeError: boolean; foundOwnedEntry: boolean | null;
};
export const observeExplorerFileSelection = (file: string, handles: string[]) =>
  runWindowsSta<ExplorerObservation>(explorer, { file, folder: dirname(file), handles });
export const observeExplorerFolder = (folder: string, entry: string, handles: string[]) =>
  runWindowsSta<ExplorerObservation>(explorer, { folder, entry, handles });
