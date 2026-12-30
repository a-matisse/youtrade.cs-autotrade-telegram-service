# Run from YTATS-005. Only -Live passes --live to Node. Never pass credentials as command arguments.
param([string]$Draft, [switch]$Live, [switch]$Prepare)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
if ($PWD.Path -ne $root -or (Split-Path $root -Leaf) -ne 'YTATS-005') { throw 'Run in YTATS-005' }
$entry = Join-Path $PSScriptRoot 'server.mjs'
$private = Join-Path $root '.tmp\publisher-private'
if ($Live -or $Prepare) {
    $tempRoot = Get-Item -Force -LiteralPath (Join-Path $root '.tmp')
    if ($tempRoot.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Invalid .tmp' }
    if (!(Test-Path -LiteralPath $private)) {
        New-Item -Path $private -ItemType Directory | Out-Null
    }
    $directory = Get-Item -Force -LiteralPath $private
    if (!$directory.PSIsContainer -or ($directory.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Invalid private directory'
    }
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
    $acl = Get-Acl -LiteralPath $private
    if (!$acl.AreAccessRulesProtected) {
        if (Get-ChildItem -Force -LiteralPath $private) {
            throw 'Use an owner-only ACL on the existing publisher-private directory and files'
        }
        $acl.SetAccessRuleProtection($true,$false)
        $rule = [Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit, ObjectInherit','None','Allow')
        $acl.SetAccessRule($rule)
        Set-Acl -LiteralPath $private -AclObject $acl
    }
    $items = @($directory) + @(Get-ChildItem -Force -LiteralPath $private)
    foreach ($item in $items) {
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unexpected link' }
        $permissions = Get-Acl -LiteralPath $item.FullName
        foreach ($access in $permissions.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])) {
            if ($access.AccessControlType -eq 'Allow' -and $access.IdentityReference.Value -ne $sid.Value) {
                throw 'Only the operator should have access to publisher-private'
            }
        }
    }
}
if ($Prepare) {return}
$arguments = @($entry)
if ($Draft) {$arguments += @('--draft',(Resolve-Path -LiteralPath $Draft).Path)}
if (!$Live) {
    & node.exe @arguments
    return
}

function Read-PublisherSetting([string]$Prompt) {
    $value = Read-Host -Prompt $Prompt -AsSecureString
    try {return [System.Net.NetworkCredential]::new('',$value).Password}
    finally {$value.Dispose()}
}
$previousToken = $env:TG_TOKEN_MAIN
$previousOwner = $env:PUBLISHER_OWNER_CHAT_ID
$previousBot = $env:PUBLISHER_BOT_USERNAME
try {
    if (!$env:TG_TOKEN_MAIN) { $env:TG_TOKEN_MAIN = Read-PublisherSetting 'Main bot token' }
    $env:PUBLISHER_BOT_USERNAME = Read-Host 'Check official bot username'
    $env:PUBLISHER_OWNER_CHAT_ID = Read-PublisherSetting 'Verified personal owner chat_id'
    & node.exe @arguments --live
} finally {
    $env:TG_TOKEN_MAIN = $previousToken
    $env:PUBLISHER_OWNER_CHAT_ID = $previousOwner
    $env:PUBLISHER_BOT_USERNAME = $previousBot
}
