// .gitignore templates and combining logic. Pure data and functions, no DOM.
// Patterns written for this tool, informed by the public-domain (CC0) github/gitignore collection.

export const GROUPS = [['lang', 'Languages and frameworks'], ['editor', 'Editors and IDEs'], ['os', 'Operating systems'], ['tool', 'Tools']];

const T = (id, name, group, kw, body) => ({ id, name, group, kw, lines: body.trim().split('\n').map((l) => l.trim()) });

export const TEMPLATES = [
  T('node', 'Node', 'lang', 'javascript npm yarn pnpm', `
node_modules/
npm-debug.log*
yarn-debug.log*
yarn-error.log*
pnpm-debug.log*
.npm/
.yarn/cache/
.yarn/install-state.gz
.pnp.*
*.tsbuildinfo
dist/
.cache/
.eslintcache`),
  T('python', 'Python', 'lang', 'pip venv pytest', `
__pycache__/
*.py[cod]
*.egg-info/
*.egg
build/
dist/
.venv/
venv/
env/
.pytest_cache/
.mypy_cache/
.ruff_cache/
.tox/
.coverage
htmlcov/
pip-log.txt`),
  T('java', 'Java', 'lang', 'jvm class jar', `
*.class
*.jar
*.war
*.ear
hs_err_pid*
replay_pid*
target/
out/`),
  T('android', 'Kotlin / Android', 'lang', 'kotlin android gradle apk', `
*.apk
*.aab
*.ap_
*.dex
.gradle/
build/
local.properties
captures/
.externalNativeBuild/
.cxx/
*.jks
*.keystore
google-services.json
.kotlin/`),
  T('go', 'Go', 'lang', 'golang', `
*.exe
*.exe~
*.dll
*.so
*.dylib
*.test
*.out
go.work
go.work.sum
vendor/
bin/`),
  T('rust', 'Rust', 'lang', 'cargo', `
target/
**/*.rs.bk
*.pdb`),
  T('cpp', 'C / C++', 'lang', 'c cpp cmake make', `
*.o
*.obj
*.a
*.lib
*.so
*.dylib
*.dll
*.exe
*.out
*.d
*.gch
*.pch
build/
cmake-build-*/
CMakeFiles/
CMakeCache.txt
compile_commands.json`),
  T('dotnet', 'C# / .NET', 'lang', 'csharp visual studio nuget', `
bin/
obj/
*.user
*.suo
*.userprefs
.vs/
*.nupkg
packages/
TestResults/
*.rsuser
artifacts/`),
  T('rails', 'Ruby / Rails', 'lang', 'ruby bundler gem', `
*.gem
.bundle/
vendor/bundle/
log/*.log
tmp/
storage/
public/assets/
public/packs/
coverage/
.byebug_history
config/master.key
config/credentials/*.key`),
  T('laravel', 'PHP / Laravel', 'lang', 'php composer', `
vendor/
node_modules/
public/hot
public/storage
public/build
storage/*.key
.phpunit.result.cache
.phpunit.cache/
Homestead.json
Homestead.yaml
auth.json`),
  T('swift', 'Swift / Xcode', 'lang', 'ios macos cocoapods spm', `
xcuserdata/
*.xcscmblueprint
*.xccheckout
DerivedData/
build/
*.moved-aside
*.hmap
*.ipa
*.dSYM.zip
*.dSYM
.build/
.swiftpm/
Pods/
Carthage/Build/
fastlane/report.xml
fastlane/screenshots/`),
  T('flutter', 'Flutter / Dart', 'lang', 'dart pub', `
.dart_tool/
.flutter-plugins
.flutter-plugins-dependencies
.pub-cache/
.pub/
build/
*.g.dart.bak
.packages
ios/Pods/
ios/.symlinks/
android/.gradle/
android/local.properties`),
  T('unity', 'Unity', 'lang', 'game c#', `
/[Ll]ibrary/
/[Tt]emp/
/[Oo]bj/
/[Bb]uild/
/[Bb]uilds/
/[Ll]ogs/
/[Uu]ser[Ss]ettings/
/[Mm]emoryCaptures/
*.csproj
*.sln
*.pidb
*.unityproj
*.apk
*.aab
*.unitypackage
crashlytics-build.properties`),
  T('nextjs', 'Next.js', 'lang', 'react vercel', `
.next/
out/
next-env.d.ts
.vercel/
*.tsbuildinfo`),
  T('vite', 'Vite', 'lang', 'frontend build', `
dist/
dist-ssr/
*.local
.vite/`),
  T('django', 'Django', 'lang', 'python web', `
*.log
local_settings.py
db.sqlite3
db.sqlite3-journal
media/
staticfiles/`),
  T('terraform', 'Terraform', 'lang', 'hcl infrastructure', `
.terraform/
*.tfstate
*.tfstate.*
crash.log
crash.*.log
*.tfvars
*.tfvars.json
override.tf
override.tf.json
*_override.tf
*_override.tf.json
.terraformrc
terraform.rc`),
  T('jupyter', 'Jupyter', 'lang', 'notebook ipynb', `
.ipynb_checkpoints/
*/.ipynb_checkpoints/*
profile_default/
ipython_config.py`),
  T('r', 'R', 'lang', 'rstudio', `
.Rhistory
.Rapp.history
.RData
.Ruserdata
.Rproj.user/
*.Rcheck/
*_cache/
rsconnect/`),
  T('elixir', 'Elixir', 'lang', 'phoenix mix erlang', `
/_build/
/cover/
/deps/
/doc/
/.fetch
erl_crash.dump
*.ez
*.beam
/tmp/`),
  T('scala', 'Scala', 'lang', 'sbt metals bloop', `
target/
project/target/
project/project/
.bsp/
.bloop/
.metals/
metals.sbt
.scala-build/`),
  T('gradle', 'Gradle', 'lang', 'build java kotlin', `
.gradle/
build/
!gradle/wrapper/gradle-wrapper.jar
!**/src/main/**/build/
!**/src/test/**/build/`),
  T('maven', 'Maven', 'lang', 'java pom', `
target/
pom.xml.tag
pom.xml.releaseBackup
pom.xml.versionsBackup
pom.xml.next
release.properties
dependency-reduced-pom.xml
buildNumber.properties
.mvn/timing.properties
.mvn/wrapper/maven-wrapper.jar`),
  T('vscode', 'VS Code', 'editor', 'visual studio code', `
.vscode/*
!.vscode/settings.json
!.vscode/tasks.json
!.vscode/launch.json
!.vscode/extensions.json
*.code-workspace
.history/`),
  T('jetbrains', 'JetBrains', 'editor', 'intellij idea pycharm webstorm android studio', `
.idea/
*.iml
*.ipr
*.iws
out/
.fleet/`),
  T('vim', 'Vim', 'editor', 'neovim swap', `
[._]*.s[a-v][a-z]
[._]*.sw[a-p]
[._]s[a-rt-v][a-z]
[._]ss[a-gi-z]
[._]sw[a-p]
Session.vim
.netrwhist
*~
tags`),
  T('emacs', 'Emacs', 'editor', 'backup', `
*~
\\#*\\#
.\\#*
/.emacs.desktop
/.emacs.desktop.lock
*.elc
auto-save-list
tramp
.projectile
.dir-locals-2.el`),
  T('sublime', 'Sublime Text', 'editor', 'sublime', `
*.tmlanguage.cache
*.tmPreferences.cache
*.stTheme.cache
*.sublime-workspace
sftp-config.json`),
  T('macos', 'macOS', 'os', 'mac apple ds_store', `
.DS_Store
.AppleDouble
.LSOverride
._*
.Spotlight-V100
.Trashes
.fseventsd
.TemporaryItems
.DocumentRevisions-V100
.VolumeIcon.icns`),
  T('windows', 'Windows', 'os', 'thumbs.db desktop.ini', `
Thumbs.db
Thumbs.db:encryptable
ehthumbs.db
ehthumbs_vista.db
desktop.ini
$RECYCLE.BIN/
*.lnk
*.stackdump`),
  T('linux', 'Linux', 'os', 'trash fuse', `
*~
.fuse_hidden*
.directory
.Trash-*
.nfs*`),
  T('env', 'Env files and secrets', 'tool', 'dotenv secrets keys credentials', `
.env
.env.*
!.env.example
!.env.sample
*.pem
*.key
*.p12
*.pfx
secrets.json
credentials.json`),
  T('logs', 'Logs', 'tool', 'log files', `
logs/
*.log
*.log.*`),
  T('coverage', 'Coverage', 'tool', 'test reports istanbul nyc', `
coverage/
.nyc_output/
*.lcov
lcov.info
junit.xml
test-results/`),
  T('docker', 'Docker', 'tool', 'container compose', `
docker-compose.override.yml
.docker/
*.tar`),
];

export const byId = (id) => TEMPLATES.find((t) => t.id === id);

/** Case-insensitive search on name, id and keywords. */
export function searchTemplates(q) {
  const s = q.trim().toLowerCase();
  if (!s) return TEMPLATES;
  return TEMPLATES.filter((t) => `${t.name} ${t.id} ${t.kw}`.toLowerCase().includes(s));
}

/**
 * Combine templates (in the given order) plus custom lines into one .gitignore.
 * A pattern already emitted by an earlier section is left out. Returns { text, removed }.
 */
export function buildGitignore(ids, custom = '') {
  const seen = new Set();
  const out = [];
  let removed = 0;
  const add = (title, lines) => {
    const keep = [];
    for (const raw of lines) {
      const l = raw.replace(/\s+$/, '');
      if (!l || l.startsWith('#')) continue;
      if (seen.has(l)) { removed++; continue; }
      seen.add(l);
      keep.push(l);
    }
    if (keep.length) out.push(`# ${title}`, ...keep, '');
  };
  for (const id of ids) { const t = byId(id); if (t) add(t.name, t.lines); }
  add('Custom', String(custom).split(/\r?\n/));
  return { text: out.join('\n').replace(/\n+$/, '\n'), removed };
}
