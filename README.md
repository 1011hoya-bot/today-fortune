# 오늘, 나의 흐름

사용자가 Gemini API Key와 생년월일, 관심 분야, 현재 기분, 고민을 입력하면 AI가 구조화된 JSON 형식으로 오늘의 운세를 생성하는 웹 프로젝트입니다.

## 실행 방법

1. 이 폴더를 VS Code에서 엽니다.
2. `index.html`을 Live Server로 실행합니다.
3. Google AI Studio에서 발급받은 Gemini API Key를 첫 화면에 입력합니다.
4. 정보를 입력하고 **오늘의 운세 보기** 버튼을 누릅니다.

## 파일 구성

- `index.html`: 화면 구조
- `style.css`: 전체 디자인
- `sketch.js`: p5.js 로딩 애니메이션, Gemini API 호출, 결과 출력

## 주요 기능

- 실행 중 API Key 입력
- Gemini API 호출
- 시스템 프롬프트 적용
- JSON 구조화 출력
- API 오류 처리
- p5.js 로딩 애니메이션
- 모바일 대응 UI

## 주의사항

- API Key는 코드에 저장되지 않으며 브라우저 메모리에만 임시로 보관됩니다.
- 실제 API Key를 GitHub 저장소에 올리지 마세요.
- 이 운세는 재미와 자기 성찰을 위한 AI 생성 콘텐츠입니다.
