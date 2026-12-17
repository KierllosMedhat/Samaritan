param(
    [Parameter(Mandatory = $true)]
    [string]$Url,
    [int]$VersionCode = 2,
    [string]$VersionName = "1.0.1"
)

$ErrorActionPreference = "Stop"
$cleanUrl = $Url.Trim().TrimEnd('/')
if ($cleanUrl -notmatch '^https?://') {
    throw "URL must start with https:// or http:// (example: https://yoursite.runasp.net)"
}

$root = "D:\Projects\Samaritan"
$web = "$root\SamaritanWeb"
$capCfgPath = "$web\capacitor.config.json"
$gradlePath = "$web\android\app\build.gradle"

Write-Host "1. Configuring Capacitor Live URL -> $cleanUrl"
$cfg = Get-Content $capCfgPath -Raw | ConvertFrom-Json
$cfg.server = [PSCustomObject]@{
    url           = $cleanUrl
    androidScheme = if ($cleanUrl.StartsWith("https://")) { "https" } else { "http" }
    cleartext     = (-not $cleanUrl.StartsWith("https://"))
}
$cfg | ConvertTo-Json -Depth 10 | Set-Content -Path $capCfgPath -Encoding UTF8

Write-Host "2. Updating Android versionCode=$VersionCode, versionName=$VersionName"
$gradle = Get-Content $gradlePath -Raw
$gradle = $gradle -replace 'versionCode \d+', "versionCode $VersionCode"
$gradle = $gradle -replace 'versionName "[^"]+"', "versionName `"$VersionName`""
Set-Content -Path $gradlePath -Value $gradle -NoNewline

Write-Host "3. Building Angular app & syncing Capacitor Android..."
Set-Location $web
npm run build
if ($LASTEXITCODE -ne 0) { exit 1 }
npx cap sync android
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "4. Building signed live-updating Android Release APK..."
$env:JAVA_HOME = "C:\Program Files\Microsoft\jdk-17.0.20.101-hotspot"
$env:ANDROID_HOME = "C:\Users\Kierl\AppData\Local\Android\Sdk"
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
Set-Location "$web\android"
.\gradlew.bat assembleRelease --no-daemon
if ($LASTEXITCODE -ne 0) { exit 1 }

New-Item -ItemType Directory -Force -Path "$root\release\android", "$root\release\api\wwwroot\downloads" | Out-Null
$apkSrc = "$web\android\app\build\outputs\apk\release\app-release.apk"
$apkOut = "$root\release\android\samaritan-live-v$VersionName.apk"
Copy-Item -Force $apkSrc $apkOut
Copy-Item -Force $apkSrc "$root\release\api\wwwroot\downloads\samaritan.apk"

Write-Host "Done! Signed live-updating APK created at:"
Write-Host "  $apkOut"
Write-Host "Upload it once to wwwroot/downloads/samaritan.apk on MonsterASP.NET - future web pushes update the Android app automatically!"
