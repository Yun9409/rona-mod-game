# rona-mod-game (`게임` 독립 OTA 모듈)

RONA AI의 `game-player` 슬롯 오버라이드 독립 모듈입니다. 네이티브 압축 해제·GameNative Intent·IME 브릿지는 본체 고정 엔진을 유지하며, UI·라이브러리·실시간 AI 대사/화면 번역·치트 컨트롤은 오직 `window.rona.games` 브릿지로 동작합니다.

- **Slot / Mode:** `"mode": "slot-override"`, `"slot": "game-player"`
- **Build `.zip`:** `npm install && npm run build:zip` → `release/rona-mod-game-v1.0.0.zip`
