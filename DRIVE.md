# Free Retro · Google Drive

## 배포

- `main`에 반영하면 `.github/workflows/pages.yml`이 테스트를 실행하고 사이트를 빌드합니다. GitHub Pages 배포 원본은 GitHub Actions입니다.
- 웹 OAuth 클라이언트의 승인된 JavaScript 원본은 `https://kiek1224-spec.github.io`와 로컬 테스트용 `http://localhost:5000`을 포함합니다. 클라이언트 ID는 공개 값입니다. OAuth 클라이언트 비밀번호나 서비스 계정 키는 사용하지 않습니다.
- Google Drive API와 Google Picker API를 켭니다. 저장소 Actions secret `FREE_RETRO_PICKER_KEY`에는 **Google Picker API 전용 웹 키**를 지정합니다. HTTP 리퍼러는 위 두 원본에만 허용합니다. 배포 파일의 키는 브라우저에 보이므로 Google Cloud의 두 제한을 계속 유지해야 합니다. 키 교체 후 워크플로를 다시 실행합니다.
- 로컬에서는 `python -m http.server 5000 --bind 127.0.0.1`로 실행하고 `http://localhost:5000`을 엽니다. 배포용 키가 없는 원본에서도 로컬 롬과 Drive 세이브를 사용할 수 있습니다. 롬 선택은 배포본에서 확인합니다.

## 저장과 복원

[Google Identity Services](https://developers.google.com/identity/oauth2/web/guides/use-token-model)로 연결합니다. [Picker](https://developers.google.com/workspace/drive/picker/guides/sample)와 저장 기능은 [drive.file](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) 한 가지 범위만 요청합니다. 세이브 식별자는 기종과 롬을 8 MiB씩 나눈 조각의 SHA-256 해시로 만듭니다. 선택한 롬을 Drive로 보내거나 변경하지 않습니다.

앱이 만든 파일의 비공개 `appProperties.freeRetroV1`으로 폴더와 파일을 찾습니다. 최근 생성한 state와 SRM을 종류별로 읽고, SRM을 먼저 적용한 다음 EmulatorJS가 스테이트를 적용합니다. 이전 스냅샷을 자동으로 지우거나 덮어쓰지 않습니다. 최신 파일이 손상된 경우 Drive에서 이전 파일을 내려받아 에뮬레이터로 가져올 수 있습니다. 파일당 최대 128 MiB입니다. 탭 강제 종료 시에는 전송을 보장할 수 없습니다.

## 검증

- Node 22 이상에서 `node --test tests/drive.test.mjs` 실행. Google 계정과 네트워크가 필요 없는 모의 테스트입니다.
- 브라우저에서 자체 NES 테스트 롬으로 실제 코어 실행, F1, Esc, 재실행 후 13,752바이트 상태 전달과 재저장을 확인했습니다. 이 검사에서 Google 인증과 저장소는 모의 처리했습니다.
- 실계정 점검 시에는 Drive에서 테스트 롬을 선택하고 F1을 누른 뒤 저장 완료를 기다립니다. Esc 종료 후 내 드라이브의 Free Retro 폴더에서 파일을 확인하고 같은 계정으로 다시 연결해 같은 롬을 엽니다. SRM은 배터리 저장을 지원하는 게임으로 별도 확인합니다.
