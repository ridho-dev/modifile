param(
  [Parameter(Mandatory = $true)][string]$InputXlsx,
  [Parameter(Mandatory = $true)][string]$OutputPdf,
  [string]$SheetIndices = ""
)

$ErrorActionPreference = "Stop"
$excel = $null
$wb = $null

function Optimize-SheetPageSetup($ws) {
  try {
    # Only adjust page setup in memory when columns overflow across horizontal page breaks
    if ($ws.VPageBreaks.Count -gt 0) {
      $usedWidth = 0
      $usedHeight = 0
      try {
        $usedWidth = [double]$ws.UsedRange.Width
        $usedHeight = [double]$ws.UsedRange.Height
      } catch {}

      # Wide tables in portrait orientation read far better in landscape
      if ($usedWidth -gt $usedHeight -and $ws.PageSetup.Orientation -eq 1) {
        $ws.PageSetup.Orientation = 2 # xlLandscape
      }

      # Fit all columns onto 1 page wide while letting tall tables paginate naturally
      $ws.PageSetup.Zoom = $false
      $ws.PageSetup.FitToPagesWide = 1
      $ws.PageSetup.FitToPagesTall = $false
    }
  } catch {
    # Keep original worksheet page setup if printer/driver rejects PageSetup mutation
  }
}

try {
  $excel = New-Object -ComObject Excel.Application
  $excel.Visible = $false
  $excel.DisplayAlerts = $false
  $excel.ScreenUpdating = $false

  $inputFull = [System.IO.Path]::GetFullPath($InputXlsx)
  $outputFull = [System.IO.Path]::GetFullPath($OutputPdf)

  # Open(Filename, UpdateLinks=0, ReadOnly=$true)
  $wb = $excel.Workbooks.Open($inputFull, 0, $true)
  $totalSheets = $wb.Worksheets.Count

  $targetIndices = @()
  if (-not [string]::IsNullOrWhiteSpace($SheetIndices)) {
    foreach ($token in ($SheetIndices -split ",")) {
      $parsed = 0
      if ([int]::TryParse($token.Trim(), [ref]$parsed)) {
        if ($parsed -ge 1 -and $parsed -le $totalSheets -and ($targetIndices -notcontains $parsed)) {
          $targetIndices += $parsed
        }
      }
    }
  }

  if ($targetIndices.Count -eq 1) {
    $ws = $wb.Worksheets.Item($targetIndices[0])
    Optimize-SheetPageSetup $ws
    # 0 = xlTypePDF
    $ws.ExportAsFixedFormat(0, $outputFull)
  } elseif ($targetIndices.Count -gt 1 -and $targetIndices.Count -lt $totalSheets) {
    # Ensure requested sheets are visible, temporarily hide non-target sheets in memory
    foreach ($idx in $targetIndices) {
      $ws = $wb.Worksheets.Item($idx)
      try { $ws.Visible = -1 } catch {}
      Optimize-SheetPageSetup $ws
    }
    for ($i = 1; $i -le $totalSheets; $i++) {
      if ($targetIndices -notcontains $i) {
        try { $wb.Worksheets.Item($i).Visible = 0 } catch {}
      }
    }
    $wb.ExportAsFixedFormat(0, $outputFull)
  } else {
    for ($i = 1; $i -le $totalSheets; $i++) {
      Optimize-SheetPageSetup ($wb.Worksheets.Item($i))
    }
    $wb.ExportAsFixedFormat(0, $outputFull)
  }

  Write-Output "PDF_OK"
} finally {
  if ($wb -ne $null) {
    try { $wb.Close($false) } catch {}
    try { [System.Runtime.Interopservices.Marshal]::ReleaseComObject($wb) | Out-Null } catch {}
  }
  if ($excel -ne $null) {
    try { $excel.Quit() } catch {}
    try { [System.Runtime.Interopservices.Marshal]::ReleaseComObject($excel) | Out-Null } catch {}
  }
  [System.GC]::Collect()
  [System.GC]::WaitForPendingFinalizers()
}
