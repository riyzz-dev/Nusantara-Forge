$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
function UsbInventory {
  $byId=@{}
  Get-CimInstance Win32_PnPSignedDriver | Where-Object { $_.DeviceID -like 'USB\*' } | ForEach-Object { $byId[$_.DeviceID]=$_ }
  Get-CimInstance Win32_PnPEntity | Where-Object {
    $_.Present -and $_.DeviceID -like 'USB\VID_*' -and
    ($_.ConfigManagerErrorCode -ne 0 -or $_.DeviceID -match 'VID_(18D1|04E8|0E8D|2717|05C6|22B8|1782|2D95|2A70|2D4D|12D1|0BB4|2A45|22D9|0FCE|1004|2A47)' -or
    $_.Name -match 'Android|Fastboot|ADB|MTP|Bootloader|Infinix|Redmi|POCO|Xiaomi|MediaTek|Qualcomm|Unisoc|Spreadtrum|TECNO|itel|Vivo|Oppo|Realme|Samsung')
  } | ForEach-Object {
    $d=$byId[$_.DeviceID]
    [pscustomobject]@{id=$_.DeviceID;name=$_.Name;vendor=$d.DriverProviderName;inf=$d.InfName;version=$d.DriverVersion;date=if($d.DriverDate){$d.DriverDate.ToString('yyyy-MM-dd')};code=[int]$_.ConfigManagerErrorCode;signed=[bool]$d.IsSigned;ids=@($_.HardwareID)}
  }
}
$rows=@(UsbInventory)
if ($env:FORGE_ACTION -eq 'scan') { ConvertTo-Json -InputObject $rows -Depth 5 -Compress; exit }
$dev=@($rows | Where-Object id -eq $env:FORGE_DEVICE)
if ($dev.Count -ne 1) {throw 'USB device not found. Scan again.'}
$dev=$dev[0]
$path=$env:FORGE_PATH
if($env:FORGE_ACTION -eq 'updates'){
  $session=New-Object -ComObject Microsoft.Update.Session
  $search=$session.CreateUpdateSearcher().Search("IsInstalled=0 and Type='Driver' and IsHidden=0")
  $matchesForDevice=@(foreach($u in $search.Updates) {
    if($dev.ids -contains $u.DriverHardwareID){
      [pscustomobject]@{id=$u.Identity.UpdateID;title=$u.Title;size=$u.MaxDownloadSize;vendor=$u.DriverProvider;date=$u.DriverVerDate.ToString('yyyy-MM-dd');accepted=$u.EulaAccepted}
    }
  })
  ConvertTo-Json -InputObject $matchesForDevice -Depth 4 -Compress
  exit
}
if($env:FORGE_ACTION -eq 'windows'){
 $guid=([guid]::Parse($path)).ToString('D')
 $hw=@($dev.ids | Where-Object {$_ -match '^USB\\[a-zA-Z0-9_&.-]+$'}) -join ','
 if(!$hw){throw 'Missing USB hardware ID'}
 $job={
   $ErrorActionPreference='Stop'
   try {
     $s=New-Object -ComObject Microsoft.Update.Session
     $r=$s.CreateUpdateSearcher().Search('IsInstalled=0 and Type=''Driver'' and IsHidden=0')
     $c=New-Object -ComObject Microsoft.Update.UpdateColl
     foreach($u in $r.Updates) {
       if($u.Identity.UpdateID -eq 'GUID_VALUE' -and ('HARDWARE_IDS' -split ',') -contains $u.DriverHardwareID -and $u.EulaAccepted -and !$u.InstallationBehavior.CanRequestUserInput){$null=$c.Add($u)}
     }
     if($c.Count -ne 1){exit 13}
     $d=$s.CreateUpdateDownloader()
     $d.Updates=$c
     if($d.Download().ResultCode -ne 2){exit 14}
     $i=$s.CreateUpdateInstaller()
     $i.Updates=$c
     $result=$i.Install()
     if($result.ResultCode -ne 2){exit 15}
     if($result.RebootRequired){exit 3010}
     exit 0
   } catch {exit 16}
 }
 $body=$job.ToString().Replace('GUID_VALUE',$guid).Replace('HARDWARE_IDS',$hw)
 $p=Start-Process -FilePath "$PSHOME\powershell.exe" -ArgumentList ('-NoProfile -NonInteractive -Command "'+$body+'"') -Wait -PassThru -Verb RunAs
} else {
 if($path.Contains('"') -or $path -match '[\r\n]' -or $path -notmatch '^[A-Za-z]:\\'){throw 'Use a local drive'}
 if($env:FORGE_ACTION -eq 'backup'){
   if($dev.inf -notmatch '^oem[0-9]+\.inf$'){throw 'Only third-party OEM drivers can be exported'}
   $argsList='/export-driver '+$dev.inf+' "'+$path.TrimEnd('\')+'"'
 } elseif($env:FORGE_ACTION -eq 'install'){
   if($path -notmatch '\.inf$' -or !(Test-Path -LiteralPath $path -PathType Leaf)){throw 'Select a signed INF package'}
   $inf=Get-Content -LiteralPath $path -Raw
   $ids=@($dev.ids | Where-Object {$_ -and $inf -match ('(?im),\s*'+[regex]::Escape($_)+'(?=\s|,|;|$)')})
   if(!$ids.Count){throw 'INF does not match the USB hardware ID'}
   $argsList='/add-driver "'+$path+'" /install'
 } else {throw 'Unknown operation'}
 $p=Start-Process -FilePath "$env:SystemRoot\System32\pnputil.exe" -ArgumentList $argsList -Wait -PassThru -Verb RunAs
}
if($p.ExitCode -notin 0,3010){throw ('Windows driver operation failed: '+$p.ExitCode)}
if($env:FORGE_ACTION -eq 'backup'){ '{"state":"backup"}';exit }
if($p.ExitCode -eq 3010){ '{"state":"reboot"}';exit }
Start-Sleep -Seconds 2
$after=@(UsbInventory | Where-Object id -eq $env:FORGE_DEVICE)
$ok=$after.Count -eq 1 -and $after[0].code -eq 0 -and $after[0].signed -and $after[0].version
if($ok -and $env:FORGE_ACTION -eq 'windows'){
  $ok=$after[0].version -ne $dev.version -or $after[0].inf -ne $dev.inf -or $dev.code -ne 0
}
if($ok -and $env:FORGE_ACTION -eq 'install'){
  if($after[0].inf -notmatch '^oem[0-9]+\.inf$'){$ok=$false}
  else {$ok=(Get-FileHash -LiteralPath $path).Hash -eq (Get-FileHash -LiteralPath (Join-Path "$env:SystemRoot\INF" $after[0].inf)).Hash}
}
if($ok){'{"state":"active"}'}else{'{"state":"verify"}'}
