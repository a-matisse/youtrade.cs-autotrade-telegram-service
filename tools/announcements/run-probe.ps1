# From W. Offline compilation only. ClasspathFile is a local Maven dependency:build-classpath result.
param(
  [Parameter(Mandatory)] [string] $ClasspathFile,
  [Parameter(Mandatory)] [string] $FixtureDir,
  [string] $Jdk = "$HOME/.jdks/corretto-25.0.4.1",
  [string] $Repo = "$HOME/.m2/repository"
)
$ErrorActionPreference = 'Stop'
$work = Join-Path $PWD '.tmp/b1/java'
New-Item -ItemType Directory -Force $work | Out-Null
$env:TEMP = $work
$env:TMP = $work
$deps = (Get-Content -LiteralPath $ClasspathFile -Raw).Trim() -split ';' |
  Where-Object { $_ -notmatch '(ytrest-|log4j-to-slf4j-|log4j-slf4j2-impl-|logback-|mockito-|byte-buddy-|objenesis-)' }
$deps += @(
  "$Repo/com/ibm/icu/icu4j/78.3/icu4j-78.3.jar",
  "$Repo/xyz/youtradecs/ytrest/2.1.2/ytrest-2.1.2.jar",
  "$Repo/org/mockito/mockito-core/5.23.0/mockito-core-5.23.0.jar",
  "$Repo/net/bytebuddy/byte-buddy/1.18.10/byte-buddy-1.18.10.jar",
  "$Repo/net/bytebuddy/byte-buddy-agent/1.18.10/byte-buddy-agent-1.18.10.jar",
  "$Repo/org/objenesis/objenesis/3.3/objenesis-3.3.jar"
)
foreach ($path in $deps) {
  if (!(Test-Path -LiteralPath $path -PathType Leaf) -or !$path.EndsWith('.jar')) {throw "Missing jar $path"}
}
$cp = ($deps -join ';').Replace('\','/')
$lombok = ($deps | Where-Object { $_.EndsWith('lombok-1.18.46.jar') }).Replace('\','/')
$mock = $deps | Where-Object { $_.EndsWith('mockito-core-5.23.0.jar') }
$opts = @('-XX:-UsePerfData',"-Djava.io.tmpdir=$work")
$classes = $work.Replace('\','/')
$compile = "-encoding UTF-8 -cp `"$cp`" -processorpath `"$lombok`" -sourcepath telegram-bot/src/main/java -d `"$classes`" tools/announcements/DeliveryProbe.java"
# Pass sources explicitly so Lombok processes even the transitive DTOs.
$sources = Get-ChildItem telegram-bot/src/main/java -Recurse -Filter '*.java' | ForEach-Object {
  '"' + $_.FullName.Replace('\','/') + '"'
}
[IO.File]::WriteAllText("$work/compile.args",$compile + " " + ($sources -join ' '))
[IO.File]::WriteAllText("$work/run.args","-cp `"$classes;$cp`"")
& "$Jdk/bin/javac.exe" "-J-XX:-UsePerfData" "-J-Djava.io.tmpdir=$work" "@$work/compile.args"
if ($LASTEXITCODE) {throw 'Compilation failed'}
& "$Jdk/bin/java.exe" @opts "-javaagent:$mock" "@$work/run.args" DeliveryProbe $FixtureDir
if ($LASTEXITCODE) {throw 'Delivery probe failed'}
