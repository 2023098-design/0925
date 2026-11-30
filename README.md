# 공부각 — 성신여대 공부 공간 리뷰 🧊✋

> 「캠퍼스 공간 리뷰」 · 성신여대 주변에서 공부하거나 작업할 만한 공간을 기록하고 후기를 나누는 서비스
> **웹 목록 ↔ 3D 지도**를 오가며 키보드 · 마우스 · **카메라 손 제스처** · **TouchDesigner** 로 조작합니다.

**▶ 배포 주소: https://2023098-design.github.io/0925/**

| 웹 목록 | 3D 지도 (Blender) · 리얼 스트리트 | 지도 디자인 필터 8종 |
|---|---|---|
| 검색 · 태그 · 분류 · 정렬 · 상세 · 리뷰 작성 · 지금 영업 중 보드 | 성신여대입구역 ~ 수정캠퍼스 반경 560m, 실제 건물 윤곽 · 층수 · 가게 간판 | 손바닥을 좌우로 휙 → 필터 변경 |

---

## 추천 공간 12곳

| # | 공간 | 분류 | 주소 |
|---|---|---|---|
| 1 | 위드스터디라운지 | 스터디카페 | 보문로34가길 20 1층 |
| 2 | 스터디위드미 라운지 | 스터디카페 | 보문로34가길 2 3층 |
| 3 | 카페구월 | 카페 | 보문로30길 43 |
| 4 | 팀홀튼 성신여대입구역점 | 카페 | 동소문로 97 1층 |
| 5 | 스타벅스 성신여대점 | 카페 | 동소문로24길 12 |
| 6 | 무스커피 | 카페 | 동소문로20나길 48 1층 |
| 7 | 스타벅스 성신여대정문점 | 카페 | 보문로34길 62 |
| 8 | 컴포즈커피 안암성북천점 | 카페 | 고려대로7길 74 1층 |
| 9 | 설빙 서울성신여대점 | 디저트카페 | 동소문로22길 36 2·3층 |
| 10 | 페이스 스터디카페 워크스페이스 성신여대점 | 스터디카페 | 동소문로26다길 23 2층 |
| 11 | 카공족 성신여대점 | 스터디카페 | 아리랑로4길 5 2층 |
| 12 | 마이스페이스 | 카페 | 보문로34길 72 1층 |

각 공간 상세 화면에 네이버지도 링크가 있습니다. 지도 좌표(`data/geo.json`)는 OpenStreetMap 도로·주소로 추정한 근사값이고, 운영시간은 예시값이에요. 3D 지도에서 공간을 고르면 **성신여대 정문 → 공간** 걷는 길이 바닥에 표시돼요 (`data/routes.json`, OpenStreetMap 골목·보도로 `python3 tools/build_routes.py` 가 계산 — 외부 API 없음). 🧭 버튼(U)은 북쪽이 위인 정면 위 시점이에요. 기본 리뷰 26개는 **시연용 예시 리뷰**입니다 (화면에 ‘예시’ 표시).

## 조작법

| | 키보드 | 손 제스처 (카메라 · TouchDesigner) |
|---|---|---|
| 웹 ↔ 3D 지도 | `M` | ✌️ 브이 1초 유지 |
| 지도 디자인 필터 | `F` / `Shift+F` | 🖐 손바닥을 좌우로 휙 (스와이프) |
| 이동 | `←↑↓→` `WASD` | 🤏 핀치한 채로 끌기 |
| 회전 · 기울기 | `Q` `E` · `PgUp` `PgDn` | ✊ 주먹 쥐고 끌기 |
| 확대 · 축소 | `Z` `X` · 휠 | 🤏🤏 양손 핀치 벌리기/오므리기 |
| 선택 · 클릭 | `Tab` → `Enter` | ☝️ 검지로 가리키고 🤏 핀치 |
| 다음 공간 | `Tab` | 👍 1초 유지 |
| 자동 투어 · 처음 시점 | `Space` · `H` | |
| 카메라 제스처 켜기 | `C` | |
| TouchDesigner 연결 | `T` | |
| 검색 · 뽀모도로 · 도움말 | `/` · `P` · `?` | |

## 🚶 걷기 모드 — 캐릭터로 거리 돌아다니기

3D 지도에서 `G`(또는 🚶 버튼, 상세 화면의 **여기로 걸어가기**)를 누르면 「성신여대 픽셀 거리」 스타일의 블록 캐릭터가 성신여대입구역 1번 출구 앞에 나타납니다.

| | 키보드 · 마우스 | 손 제스처 (카메라 · TouchDesigner) |
|---|---|---|
| 걷기 · 달리기 | `WASD` / `↑↓` · `Shift` | ☝️ 검지로 가리킨 채 위(앞)·아래(뒤)·좌·우 → 조이스틱 |
| 둘러보기 | `←` `→` `Q` `E` · 드래그 (1인칭은 클릭 후 마우스) | ✊ 주먹 쥐고 좌우 · 🤏 핀치 끌기 |
| 1인칭 ↔ 3인칭 | `V` | 👍 1초 유지 |
| 점프 | `Space` | |
| 목적지 고르기 · 자동 걷기 | `Tab` · `N` | |
| 상세 보기 | `Enter` (도착하면 🎉 알림) | 🤏 핀치로 라벨 클릭 |
| 옷차림 바꾸기 (셔츠 · 니트 · 후디 · 카디건) | `O` | |
| 시간대 (지금 · 아침 · 낮 · 노을 · 밤) | `L` | |
| 사진 모드 · 저장 | `K` · `Enter` | |
| 가게 안으로 들어가기 · 나가기 (스타벅스 성신여대정문점) | 문 앞에 도착하면 자동으로 들어감 · 나갈 때는 입구 문으로 걸어 나오기 또는 `I` | |
| 매장 안: 의자에 앉아 공부하기 · 일어나기 | `F` (빈 의자 가까이) · 움직이면 일어남 — 앉으면 책 · 공책을 펼치고 가운데 위에 공부 시간 · 오늘 누적 표시 | |
| 매장 안: 잔잔한 피아노 배경 음악 끄고 켜기 | `B` | |
| 매장 안: 메뉴 · 리뷰 · 게시판 창 펼치기 · 접기 (메뉴 탭은 카페에만) | `R` · 왼쪽 「📋」 버튼 | |
| 매장 안: 게시판에 메모 남기기 · 지우기 | 게시판 앞에서 `P` · 창의 「📌 게시판」 탭 | |
| 메뉴 3D 보기 (다이얼 돌리기) | 메뉴 탭 「🎡 메뉴 3D로 보기」 · 다이얼 드래그 · 휠 · `←` `→` · `Esc` 닫기 | |
| 앉아서 주문하기 | 의자에 앉은 채 메뉴 3D 보기 → 「🛎️ 주문하기」 또는 `Enter` → 내 자리 테이블 위에 그 메뉴가 놓여요 (최대 2개) | |
| 길 안내 | 가고 싶은 곳을 고르면 바닥에 분홍 동그라미 점이 2.6m 간격으로 찍혀요 | |
| 거리 소리 (발소리 · 차 소리) | `B` | |
| 걷기 끝내기 | `G` / `Esc` | |

- 추천 공간마다 **빛기둥**이 서 있어 거리에서도 위치가 보여요
- 위쪽 **나침반**에 가까운 공간의 방향과 거리가, 왼쪽 아래 **미니맵**(Blender 탑뷰 렌더)에 내 위치와 공간들이 표시됩니다
- **목적지**를 고르면 길을 따라 발자국 점이 생기고(격자 A* 길찾기), `N` 으로 자동으로 걸어가요
- 건물 · 성북천은 통과할 수 없고, 다리는 건널 수 있어요. 가로등 · 전봇대 · 가로수 · 주차된 차 · 달리는 차에도 부딪혀요
- 보도(0.36m) · 차도(0.2m) 높이를 따라 연석을 오르내리고, 걸음마다 카메라가 살짝 흔들려요 (걷기 1.5m/s · 달리기 6.6m/s)
- 왼쪽 위 파란 **도로명 표지판**에 지금 걷는 길 이름이, 가게 앞을 지나면 실제 간판 이름이 떠요
- ☕ **실내**: 스타벅스 성신여대정문점 문 앞에 도착하면 자동으로 매장 안으로 들어가요 — 실제 매장 사진을 참고한 실내(나무 슬랫 카운터 · 흰 벽돌벽 · 상품 진열대 · 검은 노출 천장과 레일 조명 · 나무 패널 벽 그림 · 원목 테이블과 벤트우드 의자)를 걸어 다닐 수 있어요. 입구 문으로 걸어 나오거나 `I` 를 누르면 밖으로 (나온 뒤에는 조금 떨어졌다가 다시 와야 또 들어가요)
  - 정문 안쪽은 사진처럼 **오르막길** — 걸으면 실제로 올라가서 성신관 앞 높은 마당에 닿아요 (담쟁이 옹벽 · 초록 게시판 · 둥근 등 가로등 · 하얀 철쭉)
  - 매장 · 스터디 공간은 키를 누르지 않아도 문이나 건물 앞면에 다가가면 저절로 안으로 들어가요
  - 매장 **외관**도 실제 사진처럼: 통유리 1층과 유리문 · 초록 글자 간판 · 왼쪽이 둥근 2층 통유리 · 커피나무 부조 3층 (로고 그림은 넣지 않음). 유리문 앞 4.5m 안으로 오면 들어가요
  - 📚 **스터디위드미 라운지**도 들어갈 수 있어요: 크림색 3층 모퉁이 건물(1층 가게들 · 「성신파마」 간판 · 옥상 「Study with ME」) → 북쪽 면 건물 입구로 가면 3층 라운지로. 흰 긴 테이블 · 스탠드 · 종이 등 · 창가 바 테이블 · 나무 블라인드, 낮에는 창으로 햇빛 줄무늬가 들고 창밖은 실제 지도 풍경
  - 📚 **위드스터디 라운지**: 위층이 짙은 녹슨 철판 · 주황 녹슨 판 · 유리 계단실인 5층 건물, 1층 크림색 간판 띠 · 크롬 띠 · 실외기 → 1층 통유리 문으로 들어가면 원목 1인 칸 · 하얀 갓 펜던트 · LED 바가 있는 긴 공용 테이블 · 반짝이는 흰 타일 · 아래가 반투명한 큰 창
  - 📚 **마이스페이스**: 검은 단층 건물 위 한옥 기와지붕 · MY space · LOUNGE ZONE · 크림색 FOCUS ZONE 별관 → 들어가면 짙은 나무 서까래 천장 라운지와 흰 포커스 존
  - 매장 안 손님은 동물 · 음식 캐릭터예요: 곰 바리스타 · 노트북 하는 고양이 · 라떼 마시는 토끼 · 책 읽는 도넛 · 조는 강아지 · 주문 기다리는 커피컵 · 산책하는 펭귄 (가까이 가면 말풍선)
  - 빈 의자 앞에서 `F` 로 앉을 수 있고, 왼쪽 **리뷰 · 메뉴 창**에서 이 매장 리뷰와 메뉴(`data/menu.json`)를 볼 수 있어요
- 🏅 **스탬프**: 추천 공간 입구에 도착하면 도장 (12곳) · 🏪 **동네 가게 도감**: 지나친 가게 모으기
- 거리에는 걷는 행인 · 큰길을 달리는 차(사람이 앞에 있으면 멈춤) · 가로등 · 전선 · 간판 · 차양 · 지하철 출입구가 있어요
- ‘리얼 스트리트’ 필터는 **성신여대의 실제 해 위치**로 하늘과 그림자를 그리고, 밤에는 창문 · 상가 · 간판 · 가로등에 불이 켜집니다. 나뭇잎 색은 계절(봄 벚꽃 · 가을 은행)을 따라요

## 지도 디자인 필터

`js/filters.js` 한 곳에서 웹 화면 색(CSS 변수)과 3D 지도(재질 · 조명 · 안개 · 블룸 · 후처리 셰이더)를 함께 정의합니다. TouchDesigner 카메라 화면도 같은 순서의 필터(`touchdesigner/filters.glsl`)로 바뀝니다.

| 0 | 1 | 2 |
|---|---|---|
| 🏙️ 리얼 스트리트 (한낮) | 🌃 미드나잇 네온 (밤) | 🌇 골든아워 (노을) |

3D 맵 오른쪽 위 **🎨 테마** 메뉴에서 고릅니다. 리얼 스트리트는 사진 텍스처(`assets/tex/`)와 실사 캐릭터(`assets/people/`)를 씁니다.

## 폴더 구성

```
index.html              화면 (웹 목록 + 3D 지도 + 상세 시트 + 제스처 HUD)
css/style.css           디자인 (필터별 CSS 변수)
js/app.js               state → load() → render() · 검색/필터/정렬 · 상세 · 리뷰 · 로그인 · 입력 라우팅
js/map3d.js             three.js 3D 지도 — GLB 로드, 외벽·창문·보도블록 셰이더, 필터, 핀/라벨, 카메라 조작
js/sky.js · js/sun.js   실제 태양 위치 하늘 · 시간대 · 환경맵
js/city.js              거리 소품 · 간판 · 차 · 행인 · 밤 조명 · 부딪힘 (data/street.json · assets/map/props.glb)
js/person.js            블록 캐릭터 (내 캐릭터 · 행인)
js/sound.js             Web Audio 거리 소리
js/gestures.js          브라우저 손 제스처 (MediaPipe Hand Landmarker)
js/td-bridge.js         TouchDesigner WebSocket 연결 (ws://localhost:9980)
js/filters.js           지도 디자인 필터 8종
js/vendor/three/        three.js r165 (MIT) — 빌드 도구 없이 importmap 으로 사용
seed/                   시드 JSON 3개 + 검사기 (node seed/check_seed.js)
data/geo.json           공간 좌표 · 네이버지도 링크 (시드 필드 이름은 그대로 두기 위해 따로 둠)
assets/map/sungshin_map.glb   Blender 가 만든 3D 지도 (Draco 압축)
assets/map/props.glb          Blender 거리 소품 (가로등 · 전봇대 · 가로수 · 차 · 스쿠터 · 출입구)
js/walker.js            걷기 모드 — 이동 · 높이 · 충돌 · 1/3인칭 카메라 · 나침반 · 미니맵 · 길찾기 · 스탬프
js/interior.js          가게 실내 (스타벅스 성신여대정문점) — 코드로 그린 텍스처 · 가구 · 조명 · 부딪힘
js/storefront.js        가게 외관 — 스타벅스 성신여대정문점 · 스터디위드미 라운지 · 위드스터디 라운지 · 마이스페이스 건물을 실제 사진처럼 다시 만듦
js/studyroom.js         스터디위드미 라운지 실내 — 흰 긴 테이블 · LED 스탠드 · 종이 등 · 나무 블라인드 창 (창밖은 실제 3D 지도를 3층 높이에서 찍어 보여 줌)
js/withstudy.js         위드스터디 라운지 실내 — 1인 독서실 칸 · 펜던트 등 · LED 바 공용 테이블 · 흰 타일 · 반투명 시트지 창
js/ambience.js          실내 배경 음악 — 카페: 재즈풍 피아노 / 스터디: 느린 피아노 펼친 화음 · 오르골 (Web Audio 로 즉석 연주, 노이즈 없음)
js/myspace.js           마이스페이스 실내 — 한옥 서까래 라운지(짙은 원목 테이블 · 구슬 등) + 흰 포커스 존(둥근 칸막이 1인석)
js/campusroad.js        성신여대 정문 오르막길 — 실제로 올라가는 길 · 성신관 앞 마당 · 담쟁이 옹벽 · 초록 게시판 · 가로등 · 하얀 철쭉
js/menu3d.js            메뉴 3D 보기 — 조준경 모양 다이얼 + 코드로 만든 음료 · 디저트 3D 모형
js/cafenpc.js           매장 안 NPC (동물 · 음식 캐릭터) — 도형으로 만든 몸 · 동작 · 말풍선
data/memos.json         매장 · 스터디 공간 게시판 예시 메모 (내가 쓴 메모는 브라우저 localStorage 에 저장)
data/menu.json          매장 메뉴 (리뷰 · 메뉴 창) — 가격은 기사 기준 참고 가격, 모르는 가격은 null
images/places/          Blender 렌더 — 공간 카드 사진
tools/prepare_street.py 참고 자료(픽셀 거리) + OSM → blender/cache/street_src.json · data/street.json
blender/build_map.py    OSM → Blender 3D 지도 → GLB · 썸네일 렌더 스크립트
blender/build_props.py  거리 소품 GLB
blender/sungshin_map.blend
touchdesigner/          TouchDesigner 손 제스처 · 필터 네트워크
server/                 Express 서버 뼈대 (W6 과제용, 그대로 둠)
```

## 로컬에서 실행

```bash
node serve.js            # → http://localhost:8000
node seed/check_seed.js  # 시드 검사 (함정 3개 유지 확인)
```

## Blender 3D 지도 다시 만들기

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender/build_map.py
```

- 입력: `blender/cache/street_src.json`(실제 건물 윤곽 · 층수) · `blender/cache/osm.json` (Overpass API, © OpenStreetMap contributors, ODbL) · `data/street.json` · `data/geo.json`
- 건물 높이: 층수 × 3.2m (+ 옥상 난간 · 물탱크 · 실외기 · 계단실), 도로 옆 1층은 상가
- 도로: 차선 · 중앙선 · 횡단보도 · 보도(0.36m) · 연석, 소품은 `blender/build_props.py` → `assets/map/props.glb`
- 공간이 들어 있는 건물은 `Spot_<id>`, 핀은 `Pin_<id>`, 라벨 위치는 `Anchor_<id>` 로 이름을 붙여 웹에서 찾습니다

## TouchDesigner 연결

1. TouchDesigner(2023.11+)에서 `touchdesigner/gongbugak.tox` 를 네트워크로 끌어다 놓거나, Textport(`Alt+T`)에서
   `exec(open('<저장소 폴더>/touchdesigner/td_setup.py', encoding='utf-8').read())` 를 실행합니다
   (컴포넌트의 **프로젝트 폴더** 파라미터를 이 저장소 경로로 맞춰 주세요)
2. 손 추적용 MediaPipe 설치 (한 번만) — TD 파이썬(3.11)용 휠을 `touchdesigner/py_libs` 에 받습니다
   ```bash
   python3 -m pip install --target touchdesigner/py_libs --python-version 3.11 --only-binary=:all: --no-deps \
     --platform macosx_11_0_universal2 --platform macosx_11_0_arm64 \
     mediapipe==0.10.14 absl-py flatbuffers "protobuf>=4.25.3,<5" sounddevice cffi pycparser
   mkdir -p touchdesigner/models && curl -L -o touchdesigner/models/hand_landmarker.task \
     https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
   ```
   설치하지 않으면 프레임 차이로 좌우 손짓만 감지하는 **움직임 스와이프 모드**로 동작합니다
3. 카메라가 켜지고 `window` 컴포넌트로 필터 화면이 열립니다 — 손바닥을 좌우로 휙 넘기면 **TD 카메라 필터와 웹 지도 필터가 함께** 바뀝니다 (TD 창에서 `←` `→` 키도 가능)
4. 웹사이트 상단 **TD** 버튼(또는 `T`)을 누르면 `ws://localhost:9980` 으로 연결됩니다
   - Chrome 이 “로컬 네트워크 접근” 권한을 물으면 허용해 주세요
   - 다른 컴퓨터의 TD: `https://2023098-design.github.io/0925/?td=ws://<IP>:9980`
   - 연결 상태 확인: 브라우저에서 `http://localhost:9980` → `{"app":"gongbugak-td", …}`

| TD → 웹 메시지 | 동작 |
|---|---|
| `{"type":"cursor","x":0.4,"y":0.6}` | 손 커서 이동 |
| `{"type":"pinchstart"}` · `{"type":"pinchmove","dx":0.01,"dy":0}` · `{"type":"pinchend","moved":false}` | 클릭 · 끌기 |
| `{"type":"fist","dx":..,"dy":..}` · `{"type":"zoom","scale":1.05}` | 회전 · 줌 |
| `{"type":"filter","index":3,"dir":"right"}` | 지도 필터 변경 |
| `{"type":"hold","pose":"victory"}` · `{"type":"mode","mode":"map"}` · `{"type":"key","key":"Tab"}` | 모드 전환 · 키 입력 |
| `{"type":"joy","x":0,"y":1}` · `{"type":"turn","dx":-0.01}` | 🚶 캐릭터 이동 (조이스틱 −1~1) · 회전 |
| `{"type":"walk"}` · `{"type":"view"}` · `{"type":"jump"}` · `{"type":"target","dir":1}` · `{"type":"autowalk"}` | 걷기 켜기/끄기 · 1/3인칭 · 점프 · 목적지 · 자동 걷기 |
| `{"type":"time","key":"night"}` · `{"type":"outfit"}` · `{"type":"photo"}` | 시간대 (`live` `morning` `noon` `sunset` `night` `next`) · 옷 · 사진 모드 |

웹 → TD: `{"type":"filter","index":3}` (키보드·버튼으로 바꾼 필터를 TD 카메라 필터에 반영) · `{"type":"walkstate","on":true,"view":"third","nearest":"…","dist":35}` (TD 화면 아래에 표시)

**TouchDesigner 로 캐릭터 조종** — TD 카메라 앞에서 ☝️ 가리키면 화면 가운데에 조이스틱이 그려지고 캐릭터가 걸어요. TD 창을 선택한 상태에서는 키보드로도: `WASD` 걷기 · `Q` `E` 회전 · `Space` 점프 · `V` 시점 · `G` 걷기 켜기/끄기 · `Tab` 목적지 · `N` 자동 걷기 · `L` 시간대 · `O` 옷 · `K` 사진 · `M` 웹↔3D · `←` `→` 필터


## 프로젝트 규칙 (시드)

- 시드 JSON 필드 이름은 바꾸지 않습니다 (`placeId` · `photo` · `tags` · `hours` · `nickname` …)
- 함정 3개 유지: 리뷰 0개 공간 2곳 · `photo: null` 1곳 · 탈퇴한 사용자(`nickname: null`)와 그 리뷰
- 리뷰 0개 공간의 평균은 `null` → “아직 리뷰가 없어요”, 정렬 시 맨 뒤

---

지도 데이터 © OpenStreetMap contributors (ODbL) · 거리 참고: 「성신여대 픽셀 거리」 · three.js (MIT) · MediaPipe (Apache-2.0) · 글꼴 Pretendard (OFL)
