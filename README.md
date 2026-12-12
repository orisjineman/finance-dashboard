# 내 집 마련 대시보드

몇 년 뒤에 얼마짜리 집까지 살 수 있는지 계산하고, 한 달에 한 번 자산을 기록해서 월별 증감을 보는 개인용 대시보드입니다. 로컬에서 켜두고 씁니다.

## 기능

| 탭 | 하는 일 |
| --- | --- |
| **내 집 마련** | • 정한 시점에 살 수 있는 최대 집값, 그때 쓸 대출·월 상환<br>• 숫자가 나온 과정: 지금 집 자금 + 매달 모으는 돈 → 매수 때 내 돈 → 대출 → 집값<br>• 대출별 비교와 막히는 곳(LTV·DSR·상품 한도·집값 상한), 그러면 뭘 바꿔야 하는지<br>• 지금부터 1년 간격으로 사는 시점에 따른 최대 집값 |
| **자산 기록** | • 계좌를 몇 줄로 묶어 적는 지금 잔액, '집 자금' 체크<br>• 한 달에 한 번 '기록하기', 월별 전체 자산·집 자금 추이와 증감 |
| **설정** | • 대출 상품 조건(소득·집값 상한, 한도, LTV, 금리, 만기, DSR/DTI, 스트레스 금리) 수정·추가<br>• 백업·복원, JSON 내보내기·가져오기 |

계산 방식:

- 매수 때 내 돈 = 지금 집 자금(자산 기록에서 '집 자금'에 체크한 줄의 합) + 매달 모으는 돈 × 남은 달. 투자 수익은 넣지 않습니다.
- 그때 연봉 = 지금 연봉 × (1 + 상승률)^년. 대출 자격(소득 기준)과 한도는 이 연봉으로 봅니다.
- 집값 P에 필요한 대출 = P × (1 + 부대비용%) − 내 돈. 이 대출이 LTV, 상환 능력(연봉 × DSR/DTI, 한도 계산 때만 스트레스 금리를 더함), 상품 한도, 집값 상한을 모두 넘지 않는 가장 큰 P가 최대 집값입니다.
- 대출 조건 기본값은 예시입니다. 정책이 자주 바뀌니 설정에서 지금 기준을 확인하고 고쳐 쓰세요.

## 구조

- `client/` — React + TypeScript (Vite), 화면
- `server/` — Express + TypeScript, API + 로컬 파일 저장
- `data/` — 실제 데이터가 저장되는 곳 (`.gitignore` 처리됨, 커밋되지 않음). 환경 변수 `FD_DATA_DIR`를 지정하면 그 폴더를 대신 씁니다([여러 기기에서 같은 데이터 쓰기](#여러-기기에서-같은-데이터-쓰기-google-drive-동기화) 참고). 아래에서 `data/`라고 쓴 곳은 모두 이 데이터 폴더를 뜻합니다.

데이터는 브라우저 localStorage가 아니라 데이터 폴더의 `finance-dashboard.json` 파일에 저장되므로, 브라우저 캐시를 지워도 데이터가 유지됩니다.

서버는 이 PC(`127.0.0.1`)에서 온 요청만 받습니다. 같은 네트워크의 다른 기기나 다른 웹사이트에서는 접근할 수 없습니다.

### 예전 대시보드에서 넘어올 때

예전 '재무 대시보드'(개요·리밸런싱·연말정산 등 9개 탭) 형식의 데이터 파일은 처음 읽을 때 자동으로 새 형식으로 바뀝니다. 계좌별 잔액은 계좌 하나당 한 줄로, 히스토리는 달마다 하나의 기록으로, 연봉·금리·매수 예정일·정책 숫자는 내 집 마련 조건으로 옮깁니다. 원본은 `data/finance-dashboard-legacy.json`에 그대로 남습니다.

## 실행 방법

최초 1회:

```bash
npm run install:all
```

개발 모드로 실행 (서버 + 클라이언트 동시 실행, 저장 즉시 반영):

```bash
npm run dev
```

브라우저에서 `http://localhost:5173` 접속.

평소에 계속 켜두고 쓸 때는 빌드된 버전을 서버 하나로 띄우는 게 더 간단합니다:

```bash
npm start
```

브라우저에서 `http://localhost:4300` 접속.

### 환경 변수 (모두 선택)

| 이름 | 기본값 | 용도 |
| --- | --- | --- |
| `FD_DATA_DIR` | 프로젝트의 `data/` | 데이터 폴더 위치. 클라우드 동기화 폴더로 지정해 여러 기기에서 공유 |
| `API_PORT` | `4300` | 서버 포트 (바꾸면 `client/vite.config.ts`의 프록시 주소도 함께 수정) |

환경 변수는 **서버를 켜기 전에** 설정돼 있어야 적용됩니다. 설정 전에 켜 둔 서버는 재시작하세요.

### Windows 로그인 시 자동 실행

시작프로그램에 바로가기를 등록하면 로그인할 때마다 창 없이 빌드 후 `http://localhost:4300`에 서버가 뜹니다. 로그는 프로젝트 루트의 `.finance-dashboard*.log`에 남습니다.

```powershell
powershell -ExecutionPolicy Bypass -File bin\autostart-windows.ps1            # 등록
powershell -ExecutionPolicy Bypass -File bin\autostart-windows.ps1 -Uninstall # 해제
```

지금 바로 띄우려면 `bin\start-windows.ps1`을 같은 방식으로 실행하면 됩니다.

### 여러 기기에서 같은 데이터 쓰기 (Google Drive 동기화)

데이터 폴더는 환경 변수 `FD_DATA_DIR`로 바꿀 수 있습니다. 이 값을 클라우드 동기화 폴더로 지정하면 맥북·Windows가 같은 데이터를 씁니다. 서버는 요청마다 파일을 새로 읽으므로 다시 켤 필요는 없습니다.

1. 두 기기 모두 [Google Drive for desktop](https://www.google.com/drive/download/)을 설치하고 같은 계정으로 로그인합니다.
2. **처음 한 번, 데이터가 있는 기기에서**: 서버를 끄고(`bin/finance-dashboard stop`) `data/` 폴더를 `내 드라이브/finance-dashboard-data/`로 복사합니다(명령은 아래 macOS 예시). 잘 열리는 걸 확인한 뒤 원본은 `data.bak`처럼 이름을 바꿔 둡니다.
3. 그 폴더를 두 기기 모두에서 우클릭 → **오프라인 사용 가능**으로 설정합니다. 기본 스트리밍 모드에서는 파일이 아직 안 내려온 상태일 수 있습니다.
4. 기기마다 `FD_DATA_DIR`를 지정합니다.

   macOS (zsh에서는 아직 없는 경로에 `*`를 쓰면 실패하므로, 드라이브 경로를 먼저 변수에 담습니다):

   ```bash
   GD=$(echo ~/Library/CloudStorage/GoogleDrive-*/"내 드라이브")
   cp -R data "$GD/finance-dashboard-data"   # 2번의 복사 (처음 한 번)
   echo "export FD_DATA_DIR=\"$GD/finance-dashboard-data\"" >> ~/.zshrc
   source ~/.zshrc && ls "$FD_DATA_DIR/finance-dashboard.json"
   ```

   Windows (한 번 실행 후 새 터미널, 자동 실행에도 적용됨):

   ```powershell
   [Environment]::SetEnvironmentVariable("FD_DATA_DIR", "G:\내 드라이브\finance-dashboard-data", "User")
   ```

   드라이브 언어 설정에 따라 `내 드라이브`가 `My Drive`일 수 있으니 실제 경로를 확인하세요.

주의할 점:

- **두 기기에서 동시에 쓰지 마세요.** 충돌 방지(409)는 같은 서버에 열린 탭끼리만 동작합니다. 기기를 바꾸면 먼저 페이지를 새로고침하세요.
- `bin/finance-dashboard start`와 `bin/start-windows.ps1`은 `FD_DATA_DIR`에 데이터 파일이 없으면 시작하지 않습니다(빈 기본값 파일이 생겨 동기화 충돌이 나는 것을 막기 위함). `npm run dev`에는 이 확인이 없으니 동기화가 끝난 뒤 실행하세요.
- 백업(`backups/`)과 예전 대시보드 원본(`finance-dashboard-legacy.json`)도 같은 폴더에 있어서 함께 동기화됩니다.

## 테스트

```bash
npm test
```

서버·클라이언트의 단위 테스트를 모두 실행합니다. 테스트는 임시 폴더를 쓰므로 실제 `data/`는 건드리지 않습니다.

## 데이터 백업

`data/finance-dashboard.json` 파일 하나에 모든 데이터가 들어있습니다. 저장할 때마다(10분에 한 번) `data/backups/`에 자동 백업이 쌓이고(최근 30개), 앱의 **설정** 탭에서 복원·내보내기·가져오기를 할 수 있습니다.
