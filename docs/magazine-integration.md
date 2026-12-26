# 홈페이지와 플레이파크 매거진 조립

홈페이지 저장소는 매거진 메뉴와 첫 화면 연결, Firebase Hosting의 API 연결을 관리한다. 매거진 화면과 정적 파일은 별도 저장소 [playpark-admin/playpark-magazine](https://github.com/playpark-admin/playpark-magazine)의 `public/`에서 가져온다. 두 저장소의 배포 대상 커밋을 함께 기록한다.

## 경로와 역할

| 홈페이지 경로 | 원본과 동작 |
| --- | --- |
| `/` | 매거진 홈으로 이동한다. 예전 #app, #business, #store 등 소개 링크는 같은 앵커를 보존하여 /app.html로 이동한다. |
| /app.html | 기존 서비스 소개 본문을 유지한다. PC와 모바일의 플레이파크 앱 메뉴로 연결된다. |
| `/magazine/` | 매거진 저장소의 `public/index.html`이다. PC와 모바일 첫 메뉴에서 연다. |
| `/magazine/admin.html` | 매거진 저장소의 `public/admin.html`이다. 매거진 홈에서 연다. 메뉴 노출과 실제 관리 권한은 별개다. |
| `/magazine-api` | Firebase Hosting이 서울 리전 `asia-northeast3`의 `playParkMagazine` 함수로 전달한다. 해당 함수는 별도로 관리한다. |

## 배포용 작업 폴더 구성

1. 홈페이지와 매거진의 검토된 커밋을 각각 별도 작업 폴더에 준비한다. 아래 예시는 두 저장소가 같은 상위 폴더에 있고 PowerShell의 현재 경로가 홈페이지 루트일 때 사용한다.
2. 홈페이지의 `firebase.json`에서 `hosting.public`은 `.`이다. 매거진의 `public/` 안쪽 내용만 홈페이지의 `magazine/`으로 복사한다. `public` 중간 폴더가 생기지 않도록 한다. 함수 소스, 관리용 임시 파일, 서비스 계정 파일 및 비공개 배포 설정은 복사하지 않는다.
3. 다음 명령은 새 작업 폴더에서 실행한다. 기존 `magazine/`이 있으면 덮어쓰지 않고 중지한다. 복사 결과는 홈페이지 저장소에 별도 커밋하지 않는다.

```powershell
$ErrorActionPreference = 'Stop'
$website = (Resolve-Path -LiteralPath '.').Path
$source = (Resolve-Path -LiteralPath '../playpark-magazine/public').Path
$target = Join-Path $website 'magazine'
if (Test-Path -LiteralPath $target) { throw '새 작업 폴더에서 실행하세요.' }
foreach ($file in 'index.html','admin.html','home.js','style.css') {
    if (-not (Test-Path -LiteralPath (Join-Path $source $file) -PathType Leaf)) {
        throw "매거진 원본 누락 $file"
    }
}
Copy-Item -LiteralPath $source -Destination $target -Recurse
foreach ($file in Get-ChildItem -LiteralPath $source -File -Recurse -Force) {
    $relative = $file.FullName.Substring($source.Length + 1)
    $copy = Join-Path $target $relative
    if ((Get-FileHash -LiteralPath $file.FullName).Hash -ne (Get-FileHash -LiteralPath $copy).Hash) {
        throw "복사 확인 실패 $relative"
    }
}
npm ci --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE) { throw '홈페이지 의존성 설치 실패' }
npm run build
if ($LASTEXITCODE) { throw '홈페이지 빌드 실패' }
npm test
if ($LASTEXITCODE) { throw '홈페이지 테스트 실패' }
```

## 운영본 차이와 배포 전 확인

- 홈페이지 기본 브랜치 `76e12d1`에는 첫 화면과 6개 하위 페이지가 있다. 이 7개 파일은 해당 커밋의 본문·약관·기존 이동 경로를 유지한 상태에서 매거진 연결을 추가했다. 운영본에는 별도 대회 페이지와 상단 하위 메뉴, 일부 다른 푸터 링크가 있다. 전체 사이트를 바꾸기 전에 실제 서비스에만 있는 자료와 경로를 배포 대상에 포함했는지 대조한다.
- 기존 저장소에 없던 `pages/league.html`, `pages/leagues.html`은 운영 공개본을 기준으로 가져왔다. 두 페이지에 필요한 화면 자료와 스크립트를 함께 포함했다. Hosting에서 `src/css/**`를 제외하는 기존 설정을 유지하기 위해 메뉴와 두 대회 화면의 스타일 파일은 `assets/css/`에서 불러온다.
- 홈페이지 첫 화면이 매거진으로 이동하는지 확인한다. 앱 소개 및 8개 하위 페이지에서 매거진과 플레이파크 앱 메뉴, 소개·기능·다운로드 하위 메뉴를 점검한다. 매거진 관리자 링크는 매거진 홈에만 두며 기존 관리자센터의 다른 메뉴는 유지한다. 예전 앵커, 대회와 매장 페이지, 계정 삭제 안내와 개인정보처리방침을 함께 점검한다.
- 배포할 프로젝트에 `playParkMagazine` 함수가 준비되어 있는지 확인한다. 정적 화면이 열리는 결과와 `/magazine-api` 요청이 실제 함수로 전달되는 결과를 따로 확인한다. 읽기 검증 중에 실제 발행·삭제 작업을 수행하지 않는다.
- Firebase Hosting의 배포에는 웹사이트와 매거진 정적 파일이 함께 있어야 한다. 복구 시 기록해 둔 두 저장소의 커밋을 짝으로 조립한다.
