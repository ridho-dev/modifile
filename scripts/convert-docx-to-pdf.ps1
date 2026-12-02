param(
  [Parameter(Mandatory = $true)][string]$InputDocx,
  [Parameter(Mandatory = $true)][string]$OutputPdf
)

$ErrorActionPreference = "Stop"
$word = $null
$doc = $null

try {
  $word = New-Object -ComObject Word.Application
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $word.ScreenUpdating = $false

  $inputFull = [System.IO.Path]::GetFullPath($InputDocx)
  $outputFull = [System.IO.Path]::GetFullPath($OutputPdf)

  # Open(FileName, ConfirmConversions, ReadOnly, AddToRecentFiles)
  $doc = $word.Documents.Open($inputFull, $false, $true, $false)
  # 17 = wdExportFormatPDF
  $doc.ExportAsFixedFormat($outputFull, 17)
  Write-Output "PDF_OK"
} finally {
  if ($doc -ne $null) {
    try { $doc.Close($false) } catch {}
    try { [System.Runtime.Interopservices.Marshal]::ReleaseComObject($doc) | Out-Null } catch {}
  }
  if ($word -ne $null) {
    try { $word.Quit($false) } catch {}
    try { [System.Runtime.Interopservices.Marshal]::ReleaseComObject($word) | Out-Null } catch {}
  }
  [System.GC]::Collect()
  [System.GC]::WaitForPendingFinalizers()
}
