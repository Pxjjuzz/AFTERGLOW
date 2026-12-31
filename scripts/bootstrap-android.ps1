# One-time Android build toolchain bootstrap.
#
# Installs a JDK, the Android command-line SDK tools and Gradle, accepts the
# SDK licences, then generates the Gradle wrapper so later builds only need
# `android\gradlew.bat`. Safe to re-run: every step is skipped if done.
#
#   powershell -ExecutionPolicy Bypass -File scripts\bootstrap-android.ps1

$ErrorActionPreference = 'Stop'
# Invoke-WebRequest redraws a progress bar per chunk and crawls on large
# downloads; with it off the same file arrives in seconds instead of stalling.
$ProgressPreference = 'SilentlyContinue'

$root        = Split-Path -Parent $PSScriptRoot
$sdkRoot     = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$toolsRoot   = Join-Path $env:LOCALAPPDATA 'AfterGlowTools'
$gradleVer   = '8.11.1'
$cmdlineVer  = '17093898'
$jdkFeature  = 17

function Write-Step($message) { Write-Host "==> $message" -ForegroundColor Cyan }

# --- JDK ------------------------------------------------------------------

function Test-Jdk {
    if ($env:JAVA_HOME -and (Test-Path (Join-Path $env:JAVA_HOME 'bin\java.exe'))) { return $true }
    $candidates = Get-ChildItem 'C:\Program Files\Eclipse Adoptium' -Directory -ErrorAction SilentlyContinue
    foreach ($candidate in $candidates) {
        if (Test-Path (Join-Path $candidate.FullName 'bin\java.exe')) {
            $env:JAVA_HOME = $candidate.FullName
            return $true
        }
    }
    return $false
}

if (-not (Test-Jdk)) {
    Write-Step "Installing Temurin JDK $jdkFeature"
    winget install --id "EclipseAdoptium.Temurin.$jdkFeature.JDK" --silent `
        --accept-package-agreements --accept-source-agreements
    if (-not (Test-Jdk)) { throw 'JDK install did not produce a usable JAVA_HOME.' }
}
Write-Step "Using JDK at $env:JAVA_HOME"

# --- Android command-line tools -------------------------------------------

New-Item -ItemType Directory -Force -Path $sdkRoot, $toolsRoot | Out-Null

$sdkManager = Join-Path $sdkRoot 'cmdline-tools\latest\bin\sdkmanager.bat'
if (-not (Test-Path $sdkManager)) {
    Write-Step 'Downloading Android command-line tools'
    $zip = Join-Path $toolsRoot 'cmdline-tools.zip'
    Invoke-WebRequest `
        -Uri "https://dl.google.com/android/repository/commandlinetools-win-${cmdlineVer}_latest.zip" `
        -OutFile $zip
    $extract = Join-Path $toolsRoot 'cmdline-extract'
    if (Test-Path $extract) { Remove-Item -Recurse -Force $extract }
    Expand-Archive -Path $zip -DestinationPath $extract
    # sdkmanager insists on living at cmdline-tools/<version>/.
    $target = Join-Path $sdkRoot 'cmdline-tools\latest'
    if (Test-Path $target) { Remove-Item -Recurse -Force $target }
    New-Item -ItemType Directory -Force -Path (Split-Path $target -Parent) | Out-Null
    Move-Item (Join-Path $extract 'cmdline-tools') $target
    Remove-Item -Recurse -Force $extract, $zip
}

$env:ANDROID_HOME = $sdkRoot
$env:ANDROID_SDK_ROOT = $sdkRoot
$sdkPlatform = 'platforms;android-35'

Write-Step 'Accepting SDK licences'
# "y" repeated satisfies every prompt; already-accepted ones are no-ops.
$yes = (1..40 | ForEach-Object { 'y' }) -join "`n"
$yes | & $sdkManager --licenses | Out-Null

Write-Step 'Installing platform-tools, platform 35 and build-tools 35.0.0'
& $sdkManager --install `
    'platform-tools' $sdkPlatform 'build-tools;35.0.0' 'platforms;android-34'
if ($LASTEXITCODE -ne 0) { throw 'sdkmanager failed to install the required packages.' }

# --- Gradle ---------------------------------------------------------------

$gradleBin = Join-Path $toolsRoot "gradle-$gradleVer\bin\gradle.bat"
if (-not (Test-Path $gradleBin)) {
    Write-Step "Downloading Gradle $gradleVer"
    $zip = Join-Path $toolsRoot "gradle-$gradleVer-bin.zip"
    Invoke-WebRequest `
        -Uri "https://services.gradle.org/distributions/gradle-$gradleVer-bin.zip" `
        -OutFile $zip
    Expand-Archive -Path $zip -DestinationPath $toolsRoot -Force
    Remove-Item $zip
}

Write-Step 'Generating the Gradle wrapper'
& $gradleBin -p (Join-Path $root 'android') wrapper --gradle-version $gradleVer
if ($LASTEXITCODE -ne 0) { throw 'Could not generate the Gradle wrapper.' }

# --- Persist the environment ---------------------------------------------

Write-Step 'Persisting ANDROID_HOME and JAVA_HOME for future shells'
[Environment]::SetEnvironmentVariable('ANDROID_HOME', $sdkRoot, 'User')
[Environment]::SetEnvironmentVariable('ANDROID_SDK_ROOT', $sdkRoot, 'User')
[Environment]::SetEnvironmentVariable('JAVA_HOME', $env:JAVA_HOME, 'User')

$localProps = Join-Path $root 'android\local.properties'
"sdk.dir=$($sdkRoot -replace '\\', '\\')" | Set-Content -Path $localProps -Encoding ASCII

Write-Step 'Done. Build the APK with:'
Write-Host '  cd android; .\gradlew.bat assembleDebug' -ForegroundColor Green
