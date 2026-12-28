# Windows x64 试玩包验收

使用独立 Windows 测试账号或一次性虚拟机，关闭共享玩家目录。在独立 worktree 执行 npm ci、npm run validate:data、npm test 和 npm run dist:win:playtest。该命令仅生成 release-playtest 目录，禁止自动发布。不要用正式打包命令 dist:win 做隔离试玩。

## 路径与边界

- 试玩版仅用 %APPDATA%\DongqiaoPlaytest，存档在其中的 saves。多次打开同一账号下的试玩包会共用试玩进度。既不检查旧版配置，也不使用 EXE 旁的 saves。创建失败即停止，不转向正式目录。
- --smoke-test 每次在系统临时目录创建独立的 dongqiao-smoke-* 目录，优先级高于试玩模式。退出后仅清理本次日志确认的临时目录。
- 日常正式包仍优先使用便携目录或程序旁的 saves，失败时使用 userData 下的 saves。用户已有旧版配置目录时正式包沿用该配置。不要在真实玩家环境试验回退或清空存档。

## 在 Windows PowerShell 核验

在测试账号中进入工作树，先检查解包版。以下命令将标准输出和错误写到新的临时文件。

~~~powershell
$dir = (Resolve-Path .\release-playtest).Path
$exe = Join-Path $dir 'win-unpacked\DongqiaoPlaytest.exe'
$out = New-TemporaryFile
$err = New-TemporaryFile
$p = Start-Process -FilePath $exe -ArgumentList '--smoke-test' -PassThru -RedirectStandardOutput $out.FullName -RedirectStandardError $err.FullName
if (-not $p.WaitForExit(30000)) { throw 'Smoke timeout' }
Get-Content $out.FullName, $err.FullName
if ($p.ExitCode -ne 0) { throw 'Smoke failed' }
Get-ChildItem $dir -Filter '*.exe' | Get-FileHash -Algorithm SHA256
~~~

确认默认街道入口加载菜单、画布及桌面 API。检查 SMOKE_OK 中的 savesDir 指向临时目录。若图形程序无控制台日志，不能仅凭退出码认定路径通过，可用 Process Monitor 过滤进程名 DongqiaoPlaytest.exe，核对文件访问。

再从 release-playtest 顶层双击便携 EXE。只放置新建的模拟档，验证新游戏、租房、M 保存、退出、重开继续。检查 %APPDATA%\DongqiaoPlaytest\saves\auto.json 更新，便携目录旁预置的测试 saves 和测试账号的旧配置没有变化。用普通用户从只读目录再次运行，验证仍能继续。确认中文、字体、音效、街道和室内加载。冒烟命令不覆盖这些交互，不替代人工验收。
